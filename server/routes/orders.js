import crypto from 'node:crypto'
import { Router } from 'express'
import { many, one, query } from '../db.js'
import { audit, notify, requireAuth } from '../auth.js'
import { badRequest, forbidden, int, money, notFound, num, wrap } from '../util.js'

const router = Router()

const CART_SELECT = `
  SELECT ci.id, ci.product_id, ci.quantity, ci.variant, p.name, p.price, p.currency, p.stock, p.status,
         p.delivery_available, p.pickup_available, s.id AS store_id, s.name AS store_name, s.slug AS store_slug,
         s.delivery_fee, s.delivery_available AS store_delivery, s.city_id,
         (SELECT url FROM product_media m WHERE m.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
    FROM cart_items ci
    JOIN products p ON p.id = ci.product_id
    JOIN stores s ON s.id = p.store_id`

async function ensureCart(userId) {
  const cart = await one(
    `INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET updated_at = now() RETURNING *`,
    [userId]
  )
  return cart
}

async function cartPayload(userId) {
  const cart = await ensureCart(userId)
  const items = await many(`${CART_SELECT} WHERE ci.cart_id = $1 ORDER BY ci.id`, [cart.id])
  const subtotal = items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0)
  return { cart_id: cart.id, items, subtotal: money(subtotal), currency: items[0]?.currency || 'XOF' }
}

router.get('/cart', requireAuth, wrap(async (req, res) => {
  res.json(await cartPayload(req.user.id))
}))

router.post('/cart/items', requireAuth, wrap(async (req, res) => {
  const productId = int(req.body?.product_id)
  const quantity = Math.max(1, Math.min(99, int(req.body?.quantity, 1)))
  if (!productId) return badRequest(res, 'product_required')
  const product = await one(
    `SELECT p.*, s.status AS store_status FROM products p JOIN stores s ON s.id = p.store_id
      WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [productId]
  )
  if (!product || product.status !== 'published' || product.store_status !== 'active') {
    return badRequest(res, 'product_unavailable')
  }
  const cart = await ensureCart(req.user.id)
  const variant = req.body?.variant ? String(req.body.variant).slice(0, 80) : product.variant_size
  await query(
    `INSERT INTO cart_items (cart_id, product_id, quantity, variant) VALUES ($1,$2,$3,$4)
     ON CONFLICT (cart_id, product_id, variant)
     DO UPDATE SET quantity = least(99, cart_items.quantity + EXCLUDED.quantity)`,
    [cart.id, productId, quantity, variant]
  )
  res.status(201).json(await cartPayload(req.user.id))
}))

router.patch('/cart/items/:id', requireAuth, wrap(async (req, res) => {
  const quantity = int(req.body?.quantity, 1)
  const cart = await ensureCart(req.user.id)
  if (quantity <= 0) {
    await query('DELETE FROM cart_items WHERE id = $1 AND cart_id = $2', [int(req.params.id), cart.id])
  } else {
    await query('UPDATE cart_items SET quantity = $1 WHERE id = $2 AND cart_id = $3', [Math.min(99, quantity), int(req.params.id), cart.id])
  }
  res.json(await cartPayload(req.user.id))
}))

router.delete('/cart/items/:id', requireAuth, wrap(async (req, res) => {
  const cart = await ensureCart(req.user.id)
  await query('DELETE FROM cart_items WHERE id = $1 AND cart_id = $2', [int(req.params.id), cart.id])
  res.json(await cartPayload(req.user.id))
}))

router.delete('/cart', requireAuth, wrap(async (req, res) => {
  const cart = await ensureCart(req.user.id)
  await query('DELETE FROM cart_items WHERE cart_id = $1', [cart.id])
  res.json(await cartPayload(req.user.id))
}))

/* ---------------- Orders ---------------- */

router.post('/orders', requireAuth, wrap(async (req, res) => {
  const { fulfillment = 'delivery', payment_method = 'cash', notes, address_id } = req.body || {}
  if (!['pickup', 'delivery'].includes(fulfillment)) return badRequest(res, 'invalid_fulfillment')
  if (!['cash', 'bank_transfer', 'mobile_money', 'card'].includes(payment_method)) return badRequest(res, 'invalid_payment_method')

  const cart = await cartPayload(req.user.id)
  if (!cart.items.length) return badRequest(res, 'cart_empty')
  for (const item of cart.items) {
    if (item.status !== 'published') return badRequest(res, 'product_unavailable', { product: item.name })
    if (item.quantity > item.stock) return badRequest(res, 'insufficient_stock', { product: item.name })
  }
  if (fulfillment === 'delivery' && cart.items.some((i) => !i.delivery_available || !i.store_delivery)) {
    return badRequest(res, 'delivery_not_available')
  }

  let address = null
  if (fulfillment === 'delivery') {
    if (address_id) {
      address = await one('SELECT * FROM addresses WHERE id = $1 AND user_id = $2', [int(address_id), req.user.id])
    }
    if (!address && req.body?.address) {
      const a = req.body.address
      if (!a.line1) return badRequest(res, 'address_required')
      address = await one(
        `INSERT INTO addresses (user_id, label, recipient, phone, line1, city_id, neighborhood_id, details)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [req.user.id, a.label || 'Gida', a.recipient || req.user.full_name, a.phone || req.user.phone,
          String(a.line1).slice(0, 200), int(a.city_id), int(a.neighborhood_id), a.details || null]
      )
    }
    if (!address) return badRequest(res, 'address_required')
  }

  const settingsRows = await many('SELECT key, value FROM platform_settings')
  const settings = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]))
  const commissionRate = Number(settings.commission_rate ?? 7)

  const groups = new Map()
  for (const item of cart.items) {
    if (!groups.has(item.store_id)) groups.set(item.store_id, [])
    groups.get(item.store_id).push(item)
  }

  const created = []
  for (const [storeId, items] of groups) {
    const subtotal = money(items.reduce((s, i) => s + Number(i.price) * i.quantity, 0))
    let deliveryFee = 0
    let zone = null
    if (fulfillment === 'delivery') {
      const cityId = items[0].city_id
      zone = await one(
        `SELECT * FROM delivery_zones WHERE city_id = $1 AND is_active = true ORDER BY base_fee LIMIT 1`,
        [cityId]
      )
      deliveryFee = zone ? Number(zone.base_fee) : Number(settings.delivery_base_fee ?? 500)
    }
    const commission = money((subtotal * commissionRate) / 100)
    const total = money(subtotal + deliveryFee)

    const order = await one(
      `INSERT INTO orders (code, customer_id, store_id, fulfillment, status, subtotal, delivery_fee, commission_amount,
                           total, currency, payment_method, payment_status, address_id, address_snapshot, notes)
       VALUES ($1,$2,$3,$4,'pending',$5,$6,$7,$8,$9,$10,'pending',$11,$12,$13) RETURNING *`,
      [crypto.randomUUID().slice(0, 18), req.user.id, storeId, fulfillment, subtotal, deliveryFee, commission, total,
        items[0].currency, payment_method, address?.id ?? null,
        address ? JSON.stringify({ line1: address.line1, details: address.details, recipient: address.recipient, phone: address.phone }) : null,
        notes || null]
    )
    const code = 'NL-' + (10000 + order.id)
    await query('UPDATE orders SET code = $1 WHERE id = $2', [code, order.id])

    for (const item of items) {
      await query(
        `INSERT INTO order_items (order_id, product_id, name_snapshot, price, quantity, variant, subtotal)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, item.product_id, item.name, item.price, item.quantity, item.variant, money(Number(item.price) * item.quantity)]
      )
      await query('UPDATE products SET stock = greatest(0, stock - $1) WHERE id = $2', [item.quantity, item.product_id])
      await query('INSERT INTO inventory (product_id, delta, reason, actor_id) VALUES ($1,$2,$3,$4)',
        [item.product_id, -item.quantity, 'order_' + order.id, req.user.id])
    }

    await query(
      `INSERT INTO payments (order_id, method, provider, status, amount, currency, idempotency_key, is_demo)
       VALUES ($1,$2,'dev','pending',$3,$4,$5,true)`,
      [order.id, payment_method, total, items[0].currency, `order-${order.id}-${crypto.randomBytes(4).toString('hex')}`]
    )
    await query('INSERT INTO invoices (order_id, number, amount, currency) VALUES ($1,$2,$3,$4)',
      [order.id, 'INV-' + code, total, items[0].currency])

    if (fulfillment === 'delivery') {
      const share = money((deliveryFee * Number(zone?.partner_share_pct ?? settings.partner_share_pct ?? 80)) / 100)
      await query(
        `INSERT INTO delivery_requests (order_id, zone_id, city_id, distance_km, estimated_fee, partner_share, platform_share, status)
         VALUES ($1,$2,$3,0,$4,$5,$6,'open')`,
        [order.id, zone?.id ?? null, items[0].city_id, deliveryFee, share, money(deliveryFee - share)]
      )
    }

    const owner = await one('SELECT owner_id FROM stores WHERE id = $1', [storeId])
    if (owner) {
      await notify(owner.owner_id, 'order.new', 'Sabon oda', `${code} — ${items.length} kaya`, `/seller/orders`)
    }
    created.push({ ...order, code })
  }

  const clearedCart = await ensureCart(req.user.id)
  await query('DELETE FROM cart_items WHERE cart_id = $1', [clearedCart.id])
  await audit(req.user.id, 'order.create', 'order', created[0]?.id, { count: created.length })
  res.status(201).json({ orders: created })
}))

async function loadOrder(id) {
  return one(
    `SELECT o.*, s.name AS store_name, s.slug AS store_slug, s.logo_url AS store_logo, s.owner_id AS store_owner_id,
            s.phone AS store_phone, u.full_name AS customer_name, u.phone AS customer_phone,
            dp.full_name AS partner_name, dp.phone AS partner_phone,
            (SELECT json_agg(json_build_object('id', oi.id, 'name', oi.name_snapshot, 'price', oi.price,
                     'quantity', oi.quantity, 'variant', oi.variant, 'subtotal', oi.subtotal, 'product_id', oi.product_id))
               FROM order_items oi WHERE oi.order_id = o.id) AS items
       FROM orders o
       JOIN stores s ON s.id = o.store_id
       JOIN users u ON u.id = o.customer_id
       LEFT JOIN users dp ON dp.id = o.delivery_partner_id
      WHERE o.id = $1`,
    [id]
  )
}

router.get('/orders', requireAuth, wrap(async (req, res) => {
  const status = req.query.status ? String(req.query.status) : null
  const rows = await many(
    `SELECT o.*, s.name AS store_name, s.slug AS store_slug, s.logo_url AS store_logo,
            (SELECT json_agg(json_build_object('name', oi.name_snapshot, 'quantity', oi.quantity, 'price', oi.price))
               FROM order_items oi WHERE oi.order_id = o.id) AS items
       FROM orders o JOIN stores s ON s.id = o.store_id
      WHERE o.customer_id = $1 AND ($2::text IS NULL OR o.status = $2)
      ORDER BY o.created_at DESC LIMIT 100`,
    [req.user.id, status]
  )
  res.json({ items: rows })
}))

router.get('/orders/:id', requireAuth, wrap(async (req, res) => {
  const order = await loadOrder(int(req.params.id))
  if (!order) return notFound(res, 'order_not_found')
  const isOwner = order.customer_id === req.user.id
  const isStore = order.store_owner_id === req.user.id
  const isPartner = order.delivery_partner_id === req.user.id
  const isAdmin = ['admin', 'support'].includes(req.user.role)
  if (!isOwner && !isStore && !isPartner && !isAdmin) return forbidden(res)

  const [payment, delivery, invoice] = await Promise.all([
    one('SELECT * FROM payments WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id]),
    one('SELECT * FROM delivery_requests WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id]),
    one('SELECT * FROM invoices WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id])
  ])
  const [storeAccount, platformAccount] = await Promise.all([
    one('SELECT bank_name, account_number, account_name FROM stores WHERE id = $1', [order.store_id]),
    one(`SELECT value FROM platform_settings WHERE key = 'transfer_account'`)
  ])
  const transfer_account = storeAccount?.account_number
    ? { ...storeAccount, scope: 'store' }
    : (platformAccount?.value?.account_number ? { ...platformAccount.value, scope: 'platform' } : null)

  const canContact = isOwner || isStore || isPartner
  res.json({
    ...order,
    payment,
    transfer_account,
    delivery_request: delivery,
    invoice,
    store_contact: canContact ? { phone: order.store_phone } : null,
    customer_contact: isStore || isPartner || isAdmin ? { phone: order.customer_phone } : null
  })
}))

const SELLER_FLOW = {
  pending: ['accepted', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['delivered', 'cancelled']
}

router.post('/orders/:id/status', requireAuth, wrap(async (req, res) => {
  const order = await loadOrder(int(req.params.id))
  if (!order) return notFound(res, 'order_not_found')
  const next = String(req.body?.status || '')
  const isStore = order.store_owner_id === req.user.id
  const isAdmin = ['admin', 'support'].includes(req.user.role)
  const isCustomer = order.customer_id === req.user.id

  let allowed = false
  if (isAdmin) allowed = true
  else if (isStore) allowed = (SELLER_FLOW[order.status] || []).includes(next)
  else if (isCustomer) allowed = ['cancelled'].includes(next) && ['pending', 'accepted'].includes(order.status)

  if (!allowed) return forbidden(res, 'transition_not_allowed')

  const sets = ['status = $1', 'updated_at = now()']
  const values = [next]
  if (next === 'accepted') sets.push('accepted_at = now()')
  if (next === 'cancelled') {
    values.push(String(req.body?.reason || '').slice(0, 200))
    sets.push('cancelled_at = now()', `cancel_reason = $${values.length}`)
    for (const item of order.items || []) {
      if (item.product_id) {
        await query('UPDATE products SET stock = stock + $1 WHERE id = $2', [item.quantity, item.product_id])
      }
    }
  }
  if (next === 'delivered') {
    sets.push('delivered_at = now()')
    if (order.payment_method === 'cash') {
      sets.push(`payment_status = 'paid'`)
      await query(`UPDATE payments SET status = 'paid', confirmed_at = now() WHERE order_id = $1 AND status = 'pending'`, [order.id])
    }
  }
  values.push(order.id)
  await query(`UPDATE orders SET ${sets.join(', ')} WHERE id = $${values.length}`, values)

  if (next === 'accepted') {
    await query(
      `INSERT INTO commissions (order_id, store_id, rate, amount)
       SELECT $1, $2, 7, $3 WHERE NOT EXISTS (SELECT 1 FROM commissions WHERE order_id = $1)`,
      [order.id, order.store_id, order.commission_amount]
    )
    await notify(order.customer_id, 'order.accepted', 'An karɓi odarka', order.code, `/orders/${order.id}`)
  }
  if (next === 'cancelled') {
    await notify(order.customer_id, 'order.cancelled', 'An soke oda', order.code, `/orders/${order.id}`)
  }
  if (next === 'delivered') {
    await notify(order.customer_id, 'order.delivered', 'An isar da odarka', order.code, `/orders/${order.id}`)
  }
  await audit(req.user.id, 'order.status', 'order', order.id, { from: order.status, to: next })
  res.json({ order: await loadOrder(order.id) })
}))

router.post('/orders/:id/review', requireAuth, wrap(async (req, res) => {
  const order = await loadOrder(int(req.params.id))
  if (!order) return notFound(res, 'order_not_found')
  if (order.customer_id !== req.user.id) return forbidden(res)
  if (order.status !== 'delivered') return badRequest(res, 'order_not_delivered')
  const rating = Math.max(1, Math.min(5, int(req.body?.rating, 5)))
  const comment = String(req.body?.comment || '').slice(0, 1000) || null

  const existing = await one('SELECT id FROM reviews WHERE order_id = $1 AND author_id = $2', [order.id, req.user.id])
  if (existing) return badRequest(res, 'already_reviewed')

  const review = await one(
    `INSERT INTO reviews (order_id, product_id, store_id, author_id, rating, comment)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [order.id, order.items?.[0]?.product_id ?? null, order.store_id, req.user.id, rating, comment]
  )
  await query(
    `UPDATE stores SET rating = (SELECT round(avg(rating)::numeric,1) FROM reviews WHERE store_id = $1 AND status = 'published'),
            rating_count = (SELECT count(*) FROM reviews WHERE store_id = $1 AND status = 'published')
      WHERE id = $1`,
    [order.store_id]
  )
  if (order.items?.[0]?.product_id) {
    await query(
      `UPDATE products SET rating = (SELECT round(avg(rating)::numeric,1) FROM reviews WHERE product_id = $1 AND status = 'published'),
              rating_count = (SELECT count(*) FROM reviews WHERE product_id = $1 AND status = 'published')
        WHERE id = $1`,
      [order.items[0].product_id]
    )
  }
  res.status(201).json({ review })
}))

router.post('/orders/:id/dispute', requireAuth, wrap(async (req, res) => {
  const order = await loadOrder(int(req.params.id))
  if (!order) return notFound(res, 'order_not_found')
  if (order.customer_id !== req.user.id) return forbidden(res)
  const reason = String(req.body?.reason || '').trim()
  if (!reason) return badRequest(res, 'reason_required')
  await query(`UPDATE orders SET status = 'disputed', updated_at = now() WHERE id = $1`, [order.id])
  const report = await one(
    `INSERT INTO reports (reporter_id, target_type, target_id, reason, details) VALUES ($1,'order',$2,$3,$4) RETURNING *`,
    [req.user.id, order.id, reason.slice(0, 120), String(req.body?.details || '').slice(0, 2000)]
  )
  await notify(order.store_owner_id, 'order.disputed', 'An buɗe ƙara', order.code, `/seller/orders`)
  res.status(201).json({ report })
}))

router.get('/orders/:id/receipt', requireAuth, wrap(async (req, res) => {
  const order = await loadOrder(int(req.params.id))
  if (!order) return notFound(res, 'order_not_found')
  if (order.customer_id !== req.user.id && order.store_owner_id !== req.user.id && !['admin', 'support'].includes(req.user.role)) {
    return forbidden(res)
  }
  const [invoice, payment] = await Promise.all([
    one('SELECT * FROM invoices WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id]),
    one('SELECT * FROM payments WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id])
  ])
  res.json({ order, invoice, payment })
}))

/* ---------------- Favorites ---------------- */

router.get('/favorites', requireAuth, wrap(async (req, res) => {
  const items = await many(
    `SELECT p.id, p.name, p.price, p.currency, p.rating, p.rating_count, s.name AS store_name, s.slug AS store_slug,
            (SELECT url FROM product_media m WHERE m.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
       FROM favorites f JOIN products p ON p.id = f.product_id JOIN stores s ON s.id = p.store_id
      WHERE f.user_id = $1 AND p.deleted_at IS NULL ORDER BY f.created_at DESC`,
    [req.user.id]
  )
  res.json({ items })
}))

router.post('/favorites/:productId', requireAuth, wrap(async (req, res) => {
  const productId = int(req.params.productId)
  const existing = await one('SELECT 1 FROM favorites WHERE user_id = $1 AND product_id = $2', [req.user.id, productId])
  if (existing) {
    await query('DELETE FROM favorites WHERE user_id = $1 AND product_id = $2', [req.user.id, productId])
    return res.json({ favorite: false })
  }
  await query('INSERT INTO favorites (user_id, product_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, productId])
  res.json({ favorite: true })
}))

/* ---------------- Messages (customer side) ---------------- */

router.get('/messages', requireAuth, wrap(async (req, res) => {
  const items = await many(
    `SELECT m.store_id, s.name AS store_name, s.slug AS store_slug, s.logo_url,
            max(m.created_at) AS last_at,
            (array_agg(m.body ORDER BY m.created_at DESC))[1] AS last_body,
            count(*) FILTER (WHERE m.sender_id <> $1 AND m.read_at IS NULL)::int AS unread
       FROM messages m JOIN stores s ON s.id = m.store_id
      WHERE m.customer_id = $1 GROUP BY m.store_id, s.name, s.slug, s.logo_url
      ORDER BY last_at DESC`,
    [req.user.id]
  )
  res.json({ items })
}))

router.get('/messages/:storeId', requireAuth, wrap(async (req, res) => {
  const storeId = int(req.params.storeId)
  const items = await many(
    'SELECT * FROM messages WHERE store_id = $1 AND customer_id = $2 ORDER BY created_at ASC LIMIT 200',
    [storeId, req.user.id]
  )
  await query('UPDATE messages SET read_at = now() WHERE store_id = $1 AND customer_id = $2 AND sender_id <> $2 AND read_at IS NULL',
    [storeId, req.user.id])
  res.json({ items })
}))

router.post('/messages/:storeId', requireAuth, wrap(async (req, res) => {
  const storeId = int(req.params.storeId)
  const body = String(req.body?.body || '').trim()
  if (!body) return badRequest(res, 'message_required')
  const store = await one(`SELECT id, owner_id, name FROM stores WHERE id = $1 AND status = 'active'`, [storeId])
  if (!store) return notFound(res, 'store_not_found')
  const msg = await one(
    'INSERT INTO messages (store_id, customer_id, sender_id, body) VALUES ($1,$2,$3,$4) RETURNING *',
    [storeId, req.user.id, req.user.id, body.slice(0, 2000)]
  )
  await notify(store.owner_id, 'message.new', 'Sabon saƙo', body.slice(0, 120), '/seller/messages')
  res.status(201).json({ message: msg })
}))

/* ---------------- Reports ---------------- */

router.post('/reports', requireAuth, wrap(async (req, res) => {
  const { target_type, target_id, reason, details } = req.body || {}
  if (!['user', 'store', 'product', 'job', 'order', 'message'].includes(target_type)) return badRequest(res, 'invalid_target')
  if (!reason) return badRequest(res, 'reason_required')
  const report = await one(
    'INSERT INTO reports (reporter_id, target_type, target_id, reason, details) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [req.user.id, target_type, int(target_id), String(reason).slice(0, 120), String(details || '').slice(0, 2000)]
  )
  await audit(req.user.id, 'report.create', target_type, int(target_id), { reason })
  res.status(201).json({ report })
}))

export default router
