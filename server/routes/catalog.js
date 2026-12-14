import { Router } from 'express'
import { many, one, query } from '../db.js'
import { int, num, pageParams, wrap } from '../util.js'

const router = Router()

const OPEN_NOW = `EXISTS (
  SELECT 1 FROM jsonb_array_elements(s.opening_hours) h
   WHERE (h->>'day')::int = EXTRACT(DOW FROM now())::int
     AND to_timestamp(h->>'open','HH24:MI')::time <= now()::time
     AND to_timestamp(h->>'close','HH24:MI')::time >= now()::time
)`

const PRODUCT_COLUMNS = `
  p.id, p.name, p.description, p.description_fr, p.price, p.compare_at_price, p.currency, p.stock,
  p.condition, p.kind, p.variant_size, p.variant_color, p.rating, p.rating_count, p.status, p.created_at,
  p.pickup_available, p.delivery_available, p.store_id, p.category_id,
  s.name AS store_name, s.slug AS store_slug, s.verification_status AS store_verification,
  s.delivery_available AS store_delivery, s.pickup_available AS store_pickup,
  ci.name AS city_name, ci.id AS city_id, nb.name AS area_name,
  cat.name_ha AS category_ha, cat.name_fr AS category_fr, cat.slug AS category_slug,
  (SELECT url FROM product_media m WHERE m.product_id = p.id AND m.media_type = 'image' ORDER BY m.sort, m.id LIMIT 1) AS image,
  (SELECT count(*)::int FROM product_media m WHERE m.product_id = p.id AND m.media_type = 'video') AS video_count`

function productFilters(req) {
  const where = [`p.status = 'published'`, 'p.deleted_at IS NULL', `s.status = 'active'`, 's.deleted_at IS NULL']
  const params = []
  const push = (sql, value) => {
    params.push(value)
    where.push(sql.replace('?', `$${params.length}`))
  }

  const q = (req.query.q || '').toString().trim()
  if (q) {
    params.push(`%${q}%`)
    const n = params.length
    where.push(`(p.name ILIKE $${n} OR p.description ILIKE $${n} OR p.description_fr ILIKE $${n}
                 OR s.name ILIKE $${n} OR cat.name_ha ILIKE $${n} OR cat.name_fr ILIKE $${n})`)
  }
  if (req.query.category_id) push('p.category_id = ?::int', int(req.query.category_id))
  else if (req.query.category) push('cat.slug = ?', String(req.query.category))
  if (req.query.city_id) push('ci.id = ?::int', int(req.query.city_id))
  if (req.query.neighborhood_id) push('nb.id = ?::int', int(req.query.neighborhood_id))
  if (req.query.min_price) push('p.price >= ?::numeric', num(req.query.min_price))
  if (req.query.max_price) push('p.price <= ?::numeric', num(req.query.max_price))
  if (req.query.rating) push('p.rating >= ?::numeric', num(req.query.rating))
  if (req.query.condition) push('p.condition = ?', String(req.query.condition))
  if (req.query.kind) push('p.kind = ?', String(req.query.kind))
  if (req.query.delivery === '1') where.push('p.delivery_available = true AND s.delivery_available = true')
  if (req.query.pickup === '1') where.push('p.pickup_available = true')
  if (req.query.verified === '1') where.push(`s.verification_status = 'verified'`)
  if (req.query.open_now === '1') where.push(OPEN_NOW)
  if (req.query.store) push('s.slug = ?', String(req.query.store))
  return { where: where.join(' AND '), params }
}

const SORTS = {
  newest: 'p.created_at DESC',
  price_asc: 'p.price ASC',
  price_desc: 'p.price DESC',
  rating: 'p.rating DESC, p.rating_count DESC',
  popular: 'p.views DESC, p.rating DESC'
}

router.get('/products', wrap(async (req, res) => {
  const { page, perPage, offset } = pageParams(req, 12)
  const { where, params } = productFilters(req)
  const order = SORTS[req.query.sort] || SORTS.newest
  const totalRow = await one(
    `SELECT count(*)::int AS n FROM products p JOIN stores s ON s.id = p.store_id
       LEFT JOIN categories cat ON cat.id = p.category_id
       LEFT JOIN cities ci ON ci.id = s.city_id
       LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
      WHERE ${where}`,
    params
  )
  const items = await many(
    `SELECT ${PRODUCT_COLUMNS}
       FROM products p JOIN stores s ON s.id = p.store_id
       LEFT JOIN categories cat ON cat.id = p.category_id
       LEFT JOIN cities ci ON ci.id = s.city_id
       LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
      WHERE ${where} ORDER BY ${order} LIMIT ${perPage} OFFSET ${offset}`,
    params
  )
  res.json({ items, total: totalRow.n, page, per_page: perPage })
}))

router.get('/products/:id', wrap(async (req, res) => {
  const id = int(req.params.id)
  const product = await one(
    `SELECT ${PRODUCT_COLUMNS}, p.return_policy, s.phone AS store_phone, s.whatsapp AS store_whatsapp,
            s.rating AS store_rating, s.rating_count AS store_rating_count, s.logo_url AS store_logo,
            s.opening_hours, ${OPEN_NOW} AS store_open
       FROM products p JOIN stores s ON s.id = p.store_id
       LEFT JOIN categories cat ON cat.id = p.category_id
       LEFT JOIN cities ci ON ci.id = s.city_id
       LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
      WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [id]
  )
  if (!product) return res.status(404).json({ error: 'product_not_found' })
  const [media, reviews, related] = await Promise.all([
    many('SELECT id, url, media_type, sort FROM product_media WHERE product_id = $1 ORDER BY sort, id', [id]),
    many(
      `SELECT r.id, r.rating, r.comment, r.created_at, u.full_name AS author
         FROM reviews r JOIN users u ON u.id = r.author_id
        WHERE r.status = 'published' AND (r.product_id = $1 OR (r.store_id = $2 AND r.product_id IS NULL))
        ORDER BY r.created_at DESC LIMIT 8`,
      [id, product.store_id]
    ),
    many(
      `SELECT ${PRODUCT_COLUMNS} FROM products p JOIN stores s ON s.id = p.store_id
         LEFT JOIN categories cat ON cat.id = p.category_id
         LEFT JOIN cities ci ON ci.id = s.city_id
         LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
        WHERE p.status = 'published' AND p.deleted_at IS NULL AND p.id <> $1
          AND (p.category_id = $2 OR p.store_id = $3) LIMIT 6`,
      [id, product.category_id, product.store_id]
    )
  ])
  query('UPDATE products SET views = views + 1 WHERE id = $1', [id]).catch(() => {})
  res.json({ ...product, media, reviews, related })
}))

router.get('/stores', wrap(async (req, res) => {
  const { page, perPage, offset } = pageParams(req, 12)
  const where = [`s.status = 'active'`, 's.deleted_at IS NULL']
  const params = []
  const push = (sql, value) => {
    params.push(value)
    where.push(sql.replace('?', `$${params.length}`))
  }
  const q = (req.query.q || '').toString().trim()
  if (q) {
    params.push(`%${q}%`)
    const n = params.length
    where.push(`(s.name ILIKE $${n} OR s.description ILIKE $${n} OR cat.name_ha ILIKE $${n} OR cat.name_fr ILIKE $${n})`)
  }
  if (req.query.category_id) push('s.category_id = ?::int', int(req.query.category_id))
  else if (req.query.category) push('cat.slug = ?', String(req.query.category))
  if (req.query.city_id) push('ci.id = ?::int', int(req.query.city_id))
  if (req.query.neighborhood_id) push('nb.id = ?::int', int(req.query.neighborhood_id))
  if (req.query.verified === '1') where.push(`s.verification_status = 'verified'`)
  if (req.query.delivery === '1') where.push('s.delivery_available = true')
  if (req.query.open_now === '1') where.push(OPEN_NOW)
  if (req.query.rating) push('s.rating >= ?::numeric', num(req.query.rating))

  const sort = req.query.sort === 'rating' ? 's.rating DESC, s.rating_count DESC'
    : req.query.sort === 'newest' ? 's.created_at DESC'
    : 's.featured_until DESC NULLS LAST, s.rating DESC'

  const total = await one(
    `SELECT count(*)::int AS n FROM stores s
       LEFT JOIN categories cat ON cat.id = s.category_id
       LEFT JOIN cities ci ON ci.id = s.city_id
       LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
      WHERE ${where.join(' AND ')}`,
    params
  )
  const items = await many(
    `SELECT s.id, s.name, s.slug, s.description, s.description_fr, s.logo_url, s.cover_url, s.rating, s.rating_count,
            s.verification_status, s.delivery_available, s.pickup_available, s.city_id, s.neighborhood_id, s.opening_hours,
            ci.name AS city_name, nb.name AS area_name, cat.name_ha AS category_ha, cat.name_fr AS category_fr,
            cat.slug AS category_slug, ${OPEN_NOW} AS is_open,
            (SELECT count(*)::int FROM products p WHERE p.store_id = s.id AND p.status = 'published' AND p.deleted_at IS NULL) AS product_count
       FROM stores s
       LEFT JOIN categories cat ON cat.id = s.category_id
       LEFT JOIN cities ci ON ci.id = s.city_id
       LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
      WHERE ${where.join(' AND ')} ORDER BY ${sort} LIMIT ${perPage} OFFSET ${offset}`,
    params
  )
  res.json({ items, total: total.n, page, per_page: perPage })
}))

router.get('/stores/:slug', wrap(async (req, res) => {
  const store = await one(
    `SELECT s.*, ci.name AS city_name, nb.name AS area_name, cat.name_ha AS category_ha, cat.name_fr AS category_fr,
            cat.slug AS category_slug, ${OPEN_NOW} AS is_open, u.full_name AS owner_name
       FROM stores s
       LEFT JOIN cities ci ON ci.id = s.city_id
       LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
       LEFT JOIN categories cat ON cat.id = s.category_id
       JOIN users u ON u.id = s.owner_id
      WHERE s.slug = $1 AND s.status = 'active' AND s.deleted_at IS NULL`,
    [req.params.slug]
  )
  if (!store) return res.status(404).json({ error: 'store_not_found' })

  const [products, services, reviews] = await Promise.all([
    many(
      `SELECT ${PRODUCT_COLUMNS} FROM products p JOIN stores s ON s.id = p.store_id
         LEFT JOIN categories cat ON cat.id = p.category_id
         LEFT JOIN cities ci ON ci.id = s.city_id
         LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
        WHERE p.store_id = $1 AND p.status = 'published' AND p.deleted_at IS NULL
        ORDER BY p.created_at DESC LIMIT 60`,
      [store.id]
    ),
    many('SELECT * FROM services WHERE store_id = $1 AND is_active = true ORDER BY created_at DESC', [store.id]),
    many(
      `SELECT r.id, r.rating, r.comment, r.created_at, u.full_name AS author
         FROM reviews r JOIN users u ON u.id = r.author_id
        WHERE r.store_id = $1 AND r.status = 'published' ORDER BY r.created_at DESC LIMIT 20`,
      [store.id]
    )
  ])
  res.json({ ...store, products, services, reviews })
}))

router.get('/services', wrap(async (req, res) => {
  const { page, perPage, offset } = pageParams(req, 12)
  const where = [`sv.is_active = true`, `s.status = 'active'`, 's.deleted_at IS NULL']
  const params = []
  if (req.query.q) {
    params.push(`%${req.query.q}%`)
    where.push(`(sv.name ILIKE $${params.length} OR sv.description ILIKE $${params.length})`)
  }
  if (req.query.city_id) {
    params.push(int(req.query.city_id))
    where.push(`s.city_id = $${params.length}`)
  }
  if (req.query.category) {
    params.push(String(req.query.category))
    where.push(`cat.slug = $${params.length}`)
  }
  const sql = `FROM services sv JOIN stores s ON s.id = sv.store_id
               LEFT JOIN categories cat ON cat.id = sv.category_id
               LEFT JOIN cities ci ON ci.id = s.city_id
               WHERE ${where.join(' AND ')}`
  const [total, items] = await Promise.all([
    one(`SELECT count(*)::int AS n ${sql}`, params),
    many(
      `SELECT sv.*, s.name AS store_name, s.slug AS store_slug, s.logo_url, s.rating AS store_rating,
              s.verification_status, s.city_id, ci.name AS city_name, cat.name_ha AS category_ha, cat.name_fr AS category_fr
       ${sql} ORDER BY s.rating DESC, sv.created_at DESC LIMIT ${perPage} OFFSET ${offset}`,
      params
    )
  ])
  res.json({ items, total: total.n, page, per_page: perPage })
}))

router.get('/home', wrap(async (req, res) => {
  const cityId = int(req.query.city_id)
  const city = cityId ? 'AND s.city_id = $1' : ''
  const args = cityId ? [cityId] : []

  const [banners, categories, stores, newProducts, services, verifiedStores, jobs, stats] = await Promise.all([
    many(`SELECT id, title, subtitle, image_url, link FROM banners
           WHERE is_active = true AND (starts_at IS NULL OR starts_at < now()) AND (ends_at IS NULL OR ends_at > now())
           ORDER BY sort LIMIT 3`),
    many(`SELECT c.*, (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.status = 'published') AS product_count
            FROM categories c WHERE c.is_active = true ORDER BY c.sort, c.id LIMIT 10`),
    many(
      `SELECT s.id, s.name, s.slug, s.logo_url, s.cover_url, s.rating, s.rating_count, s.verification_status,
              s.delivery_available, ci.name AS city_name, nb.name AS area_name, cat.name_ha AS category_ha, cat.name_fr AS category_fr,
              ${OPEN_NOW} AS is_open
         FROM stores s LEFT JOIN cities ci ON ci.id = s.city_id
         LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
         LEFT JOIN categories cat ON cat.id = s.category_id
        WHERE s.status = 'active' AND s.deleted_at IS NULL ${city}
        ORDER BY s.featured_until DESC NULLS LAST, s.rating DESC LIMIT 8`,
      args
    ),
    many(
      `SELECT ${PRODUCT_COLUMNS} FROM products p JOIN stores s ON s.id = p.store_id
         LEFT JOIN categories cat ON cat.id = p.category_id
         LEFT JOIN cities ci ON ci.id = s.city_id
         LEFT JOIN neighborhoods nb ON nb.id = s.neighborhood_id
        WHERE p.status = 'published' AND p.deleted_at IS NULL AND s.status = 'active' ${city}
        ORDER BY p.created_at DESC LIMIT 8`,
      args
    ),
    many(
      `SELECT sv.*, s.name AS store_name, s.slug AS store_slug, s.logo_url, s.rating AS store_rating,
              s.verification_status, ci.name AS city_name, cat.name_ha AS category_ha, cat.name_fr AS category_fr
         FROM services sv JOIN stores s ON s.id = sv.store_id
         LEFT JOIN cities ci ON ci.id = s.city_id
         LEFT JOIN categories cat ON cat.id = sv.category_id
        WHERE sv.is_active = true AND s.status = 'active' ${city}
        ORDER BY s.rating DESC LIMIT 6`,
      args
    ),
    many(
      `SELECT s.id, s.name, s.slug, s.logo_url, s.rating, s.rating_count, s.verification_status,
              ci.name AS city_name, cat.name_ha AS category_ha, cat.name_fr AS category_fr
         FROM stores s LEFT JOIN cities ci ON ci.id = s.city_id LEFT JOIN categories cat ON cat.id = s.category_id
        WHERE s.status = 'active' AND s.deleted_at IS NULL AND s.verification_status = 'verified' ${city}
        ORDER BY s.rating DESC LIMIT 6`,
      args
    ),
    many(
      `SELECT j.id, j.title, j.title_fr, j.pay_min, j.pay_max, j.pay_period, j.employment_type, j.created_at,
              ci.name AS city_name, cat.name_ha AS category_ha, cat.name_fr AS category_fr
         FROM jobs j LEFT JOIN cities ci ON ci.id = j.city_id LEFT JOIN categories cat ON cat.id = j.category_id
        WHERE j.status = 'published' AND j.deleted_at IS NULL AND (j.deadline IS NULL OR j.deadline > now())
        ORDER BY j.created_at DESC LIMIT 4`
    ),
    one(`SELECT
           (SELECT count(*)::int FROM stores WHERE status = 'active' AND deleted_at IS NULL) AS stores,
           (SELECT count(*)::int FROM products WHERE status = 'published' AND deleted_at IS NULL) AS products,
           (SELECT count(*)::int FROM jobs WHERE status = 'published' AND deleted_at IS NULL) AS jobs,
           (SELECT count(*)::int FROM cities WHERE is_active = true) AS cities`)
  ])

  res.json({ banners, categories, stores, new_products: newProducts, services, verified_stores: verifiedStores, jobs, stats })
}))

export default router
