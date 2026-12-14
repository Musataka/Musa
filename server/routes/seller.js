import { Router } from 'express'
import { many, one, query } from '../db.js'
import { requireRole, audit } from '../auth.js'
import { badRequest, int, notFound, num, slugify, wrap } from '../util.js'
import { mediaType, publicUrl, uploadMedia, uploadOne } from '../upload.js'

const router = Router()
router.use(requireRole('seller', 'admin'))

async function myStore(userId) {
  return one('SELECT * FROM stores WHERE owner_id = $1 AND deleted_at IS NULL ORDER BY id LIMIT 1', [userId])
}

async function storeProduct(storeId, productId) {
  return one('SELECT * FROM products WHERE id = $1 AND store_id = $2 AND deleted_at IS NULL', [productId, storeId])
}

router.get('/store', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return res.json({ store: null })
  const [products, services, counts] = await Promise.all([
    many(
      `SELECT p.*, (SELECT url FROM product_media m WHERE m.product_id = p.id ORDER BY sort, id LIMIT 1) AS image,
              (SELECT count(*)::int FROM product_media m WHERE m.product_id = p.id) AS media_count
         FROM products p WHERE p.store_id = $1 AND p.deleted_at IS NULL ORDER BY p.created_at DESC`,
      [store.id]
    ),
    many('SELECT * FROM services WHERE store_id = $1 ORDER BY created_at DESC', [store.id]),
    one(
      `SELECT
         (SELECT count(*)::int FROM orders WHERE store_id = $1 AND status = 'pending') AS pending_orders,
         (SELECT count(*)::int FROM orders WHERE store_id = $1 AND status = 'delivered') AS delivered_orders,
         (SELECT coalesce(sum(total),0)::float FROM orders WHERE store_id = $1 AND status = 'delivered') AS revenue,
         (SELECT count(*)::int FROM products WHERE store_id = $1 AND deleted_at IS NULL AND stock <= 3) AS low_stock`,
      [store.id]
    )
  ])
  res.json({ store, products, services, ...counts })
}))

router.post('/store', wrap(async (req, res) => {
  const existing = await myStore(req.user.id)
  if (existing) return badRequest(res, 'store_exists')
  const { name, description, description_fr, category_id, city_id, neighborhood_id, address, phone, whatsapp, opening_hours, delivery_fee,
    bank_name, account_number, account_name } = req.body || {}
  if (!name || String(name).trim().length < 2) return badRequest(res, 'store_name_required')
  if (!category_id) return badRequest(res, 'category_required')
  if (!city_id) return badRequest(res, 'city_required')

  let slug = slugify(name)
  const taken = await one('SELECT id FROM stores WHERE slug = $1', [slug])
  if (taken) slug = `${slug}-${Math.floor(Math.random() * 900 + 100)}`

  const store = await one(
    `INSERT INTO stores (owner_id, name, slug, description, description_fr, category_id, city_id, neighborhood_id, address,
                         phone, whatsapp, opening_hours, delivery_fee, bank_name, account_number, account_name)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
    [req.user.id, String(name).trim(), slug, description || null, description_fr || null, int(category_id), int(city_id),
      int(neighborhood_id), address || null, phone || null, whatsapp || null,
      JSON.stringify(opening_hours || []), num(delivery_fee) || 0,
      bank_name || null, account_number || null, account_name || null]
  )

  await query('INSERT INTO store_members (store_id, user_id, member_role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [store.id, req.user.id, 'owner'])
  await audit(req.user.id, 'store.create', 'store', store.id, { name: store.name })
  res.status(201).json({ store })
}))

router.patch('/store', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const fields = ['name', 'description', 'description_fr', 'category_id', 'city_id', 'neighborhood_id', 'address',
    'phone', 'whatsapp', 'opening_hours', 'pickup_available', 'delivery_available', 'delivery_fee',
    'bank_name', 'account_number', 'account_name']
  const sets = []
  const values = []
  let i = 1
  for (const key of fields) {
    if (req.body?.[key] === undefined) continue
    sets.push(`${key} = $${i++}`)
    values.push(key === 'opening_hours' ? JSON.stringify(req.body[key]) : req.body[key])
  }
  if (!sets.length) return badRequest(res, 'nothing_to_update')
  values.push(store.id)
  const updated = await one(`UPDATE stores SET ${sets.join(', ')} WHERE id = $${i} RETURNING *`, values)
  res.json({ store: updated })
}))

router.post('/store/media', uploadOne, wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  if (!req.file) return badRequest(res, 'file_required')
  const field = req.body?.kind === 'logo' ? 'logo_url' : 'cover_url'
  const updated = await one(`UPDATE stores SET ${field} = $1 WHERE id = $2 RETURNING *`, [publicUrl(req.file), store.id])
  res.json({ store: updated })
}))

router.post('/store/verify', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  await query(`UPDATE stores SET verification_status = 'pending', verification_note = NULL WHERE id = $1`, [store.id])
  await query(
    `INSERT INTO verification_documents (user_id, store_id, doc_type, status, note) VALUES ($1,$2,'store_verification','pending',$3)`,
    [req.user.id, store.id, req.body?.note || null]
  )
  await audit(req.user.id, 'store.verify_request', 'store', store.id)
  res.json({ ok: true })
}))

/* ---------------- Products ---------------- */

router.post('/products', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const b = req.body || {}
  if (!b.name || String(b.name).trim().length < 2) return badRequest(res, 'product_name_required')
  if (!b.price || Number(b.price) <= 0) return badRequest(res, 'price_required')
  if (!b.category_id) return badRequest(res, 'category_required')

  const settings = await one(`SELECT value FROM platform_settings WHERE key = 'product_moderation'`)
  const moderation = settings?.value === true || settings?.value === 'true'
  const publish = b.status === 'published'
  const status = publish ? (moderation ? 'pending_review' : 'published') : 'draft'

  const country = await one('SELECT currency_code FROM countries WHERE id = (SELECT country_id FROM cities WHERE id = $1)', [store.city_id])
  const product = await one(
    `INSERT INTO products (store_id, category_id, name, description, description_fr, kind, price, currency, compare_at_price,
                           stock, sku, condition, variant_size, variant_color, variant_label, pickup_available,
                           delivery_available, return_policy, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
    [store.id, int(b.category_id), String(b.name).trim(), b.description || null, b.description_fr || null,
      b.kind === 'service' ? 'service' : 'product', num(b.price), country?.currency_code || 'XOF',
      b.compare_at_price ? num(b.compare_at_price) : null, int(b.stock, 0), b.sku || null,
      b.condition === 'used' ? 'used' : 'new', b.variant_size || null, b.variant_color || null, b.variant_label || null,
      b.pickup_available !== false, b.delivery_available !== false, b.return_policy || null, status]
  )
  await query('INSERT INTO inventory (product_id, delta, reason, actor_id) VALUES ($1,$2,$3,$4)',
    [product.id, int(b.stock, 0), 'initial_stock', req.user.id])
  await audit(req.user.id, 'product.create', 'product', product.id, { status })
  res.status(201).json({ product })
}))

router.get('/products/:id', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const product = await storeProduct(store.id, int(req.params.id))
  if (!product) return notFound(res, 'product_not_found')
  const media = await many('SELECT id, url, media_type, size_bytes FROM product_media WHERE product_id = $1 ORDER BY sort, id', [product.id])
  res.json({ product, media, store })
}))

router.patch('/products/:id', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const product = await storeProduct(store.id, int(req.params.id))
  if (!product) return notFound(res, 'product_not_found')

  const fields = ['name', 'description', 'description_fr', 'category_id', 'price', 'compare_at_price', 'stock', 'sku',
    'condition', 'variant_size', 'variant_color', 'variant_label', 'pickup_available', 'delivery_available', 'return_policy', 'status']
  const sets = []
  const values = []
  let i = 1
  for (const key of fields) {
    if (req.body?.[key] === undefined) continue
    sets.push(`${key} = $${i++}`)
    values.push(req.body[key])
  }
  if (req.body?.stock !== undefined) {
    await query('INSERT INTO inventory (product_id, delta, reason, actor_id) VALUES ($1,$2,$3,$4)',
      [product.id, int(req.body.stock, 0) - product.stock, 'manual_update', req.user.id])
  }
  if (!sets.length) return badRequest(res, 'nothing_to_update')
  values.push(product.id)
  const updated = await one(`UPDATE products SET ${sets.join(', ')}, updated_at = now() WHERE id = $${i} RETURNING *`, values)
  await audit(req.user.id, 'product.update', 'product', product.id)
  res.json({ product: updated })
}))

router.delete('/products/:id', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const product = await storeProduct(store.id, int(req.params.id))
  if (!product) return notFound(res, 'product_not_found')
  await query(`UPDATE products SET deleted_at = now(), status = 'archived' WHERE id = $1`, [product.id])
  await audit(req.user.id, 'product.delete', 'product', product.id)
  res.json({ ok: true })
}))

router.post('/products/:id/media', uploadMedia, wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const product = await storeProduct(store.id, int(req.params.id))
  if (!product) return notFound(res, 'product_not_found')
  if (!req.files?.length) return badRequest(res, 'file_required')

  const inserted = []
  for (const file of req.files) {
    const row = await one(
      `INSERT INTO product_media (product_id, url, media_type, size_bytes, sort)
       VALUES ($1,$2,$3,$4,(SELECT coalesce(max(sort),0)+1 FROM product_media WHERE product_id = $1)) RETURNING *`,
      [product.id, publicUrl(file), mediaType(file.mimetype), file.size]
    )
    inserted.push(row)
  }
  res.status(201).json({ media: inserted })
}))

router.delete('/media/:id', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const row = await one(
    `DELETE FROM product_media m USING products p
      WHERE m.id = $1 AND p.id = m.product_id AND p.store_id = $2 RETURNING m.id`,
    [int(req.params.id), store.id]
  )
  if (!row) return notFound(res, 'media_not_found')
  res.json({ ok: true })
}))

/* ---------------- Services ---------------- */

router.post('/services', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const { name, description, price, price_note, duration_min, category_id } = req.body || {}
  if (!name) return badRequest(res, 'service_name_required')
  const service = await one(
    `INSERT INTO services (store_id, category_id, name, description, price, price_note, duration_min, city_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [store.id, int(category_id) || store.category_id, String(name).trim(), description || null,
      price ? num(price) : null, price_note || null, int(duration_min), store.city_id]
  )
  res.status(201).json({ service })
}))

router.delete('/services/:id', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  await query('UPDATE services SET is_active = false WHERE id = $1 AND store_id = $2', [int(req.params.id), store.id])
  res.json({ ok: true })
}))

/* ---------------- Orders & messages ---------------- */

router.get('/orders', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return res.json({ items: [] })
  const status = req.query.status ? String(req.query.status) : null
  const items = await many(
    `SELECT o.*, u.full_name AS customer_name, u.phone AS customer_phone, dp.full_name AS partner_name,
            (SELECT json_agg(json_build_object('name', oi.name_snapshot, 'quantity', oi.quantity, 'price', oi.price, 'variant', oi.variant))
               FROM order_items oi WHERE oi.order_id = o.id) AS items
       FROM orders o JOIN users u ON u.id = o.customer_id
       LEFT JOIN users dp ON dp.id = o.delivery_partner_id
      WHERE o.store_id = $1 AND ($2::text IS NULL OR o.status = $2)
      ORDER BY o.created_at DESC LIMIT 60`,
    [store.id, status]
  )
  res.json({ items })
}))

router.get('/messages', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return res.json({ items: [] })
  const items = await many(
    `SELECT m.customer_id, u.full_name AS customer_name,
            max(m.created_at) AS last_at,
            (array_agg(m.body ORDER BY m.created_at DESC))[1] AS last_body,
            count(*)::int AS total,
            count(*) FILTER (WHERE m.sender_id = m.customer_id AND m.read_at IS NULL)::int AS unread
       FROM messages m JOIN users u ON u.id = m.customer_id
      WHERE m.store_id = $1 GROUP BY m.customer_id, u.full_name ORDER BY last_at DESC`,
    [store.id]
  )
  res.json({ items })
}))

router.get('/messages/:customerId', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const customerId = int(req.params.customerId)
  const items = await many(
    'SELECT * FROM messages WHERE store_id = $1 AND customer_id = $2 ORDER BY created_at ASC LIMIT 200',
    [store.id, customerId]
  )
  await query('UPDATE messages SET read_at = now() WHERE store_id = $1 AND customer_id = $2 AND sender_id = $2 AND read_at IS NULL', [store.id, customerId])
  res.json({ items })
}))

router.post('/messages/:customerId', wrap(async (req, res) => {
  const store = await myStore(req.user.id)
  if (!store) return notFound(res, 'store_not_found')
  const body = String(req.body?.body || '').trim()
  if (!body) return badRequest(res, 'message_required')
  const customerId = int(req.params.customerId)
  const msg = await one(
    `INSERT INTO messages (store_id, customer_id, sender_id, body) VALUES ($1,$2,$3,$4) RETURNING *`,
    [store.id, customerId, req.user.id, body.slice(0, 2000)]
  )
  res.status(201).json({ message: msg })
}))

export default router
