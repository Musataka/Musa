import { Router } from 'express'
import { many, one, query } from '../db.js'
import { audit, notify, requireAdmin } from '../auth.js'
import { badRequest, int, money, notFound, num, pageParams, slugify, wrap } from '../util.js'

const router = Router()
router.use(requireAdmin)

router.get('/stats', wrap(async (req, res) => {
  const stats = await one(`
    SELECT
      (SELECT coalesce(sum(total),0)::float FROM orders WHERE status = 'delivered') AS gross_revenue,
      (SELECT coalesce(sum(commission_amount),0)::float FROM orders WHERE status = 'delivered') AS commission_revenue,
      (SELECT coalesce(sum(delivery_fee),0)::float FROM orders WHERE status = 'delivered') AS delivery_revenue,
      (SELECT coalesce(sum(platform_share),0)::float FROM delivery_requests WHERE status = 'delivered') AS delivery_platform_share,
      (SELECT coalesce(sum(amount),0)::float FROM refunds WHERE status IN ('approved','paid')) AS refunds,
      (SELECT coalesce(sum(amount),0)::float FROM payouts WHERE status = 'paid') AS payouts_paid,
      (SELECT count(*)::int FROM users WHERE role = 'customer' AND status = 'active') AS customers,
      (SELECT count(*)::int FROM users WHERE role = 'seller' AND status = 'active') AS sellers,
      (SELECT count(*)::int FROM users WHERE role = 'delivery' AND status = 'active') AS partners,
      (SELECT count(*)::int FROM orders) AS orders_total,
      (SELECT count(*)::int FROM orders WHERE status = 'pending') AS orders_pending,
      (SELECT count(*)::int FROM orders WHERE status = 'disputed') AS orders_disputed,
      (SELECT count(*)::int FROM stores WHERE verification_status = 'pending' AND deleted_at IS NULL) AS stores_pending,
      (SELECT count(*)::int FROM delivery_partners WHERE verification_status = 'pending') AS partners_pending,
      (SELECT count(*)::int FROM products WHERE status = 'pending_review') AS products_pending,
      (SELECT count(*)::int FROM reports WHERE status = 'open') AS reports_open,
      (SELECT count(*)::int FROM jobs WHERE status = 'published' AND deleted_at IS NULL) AS jobs_published,
      (SELECT count(*)::int FROM (SELECT customer_id FROM orders GROUP BY customer_id HAVING count(*) > 1) t) AS repeat_customers,
      (SELECT count(*)::int FROM stores WHERE status = 'active' AND deleted_at IS NULL) AS active_stores
  `)
  stats.net_revenue = money(
    Number(stats.commission_revenue) + Number(stats.delivery_platform_share) - Number(stats.refunds)
  )
  res.json(stats)
}))

router.get('/analytics', wrap(async (req, res) => {
  const days = Math.min(120, Math.max(7, int(req.query.days, 30)))
  const [daily, byStatus, topCategories, activeCities, topStores] = await Promise.all([
    many(
      `SELECT to_char(d::date,'YYYY-MM-DD') AS day,
              coalesce(sum(o.total),0)::float AS revenue,
              count(o.id)::int AS orders
         FROM generate_series(now() - ($1 || ' days')::interval, now(), '1 day') d
         LEFT JOIN orders o ON o.created_at::date = d::date AND o.status = 'delivered'
        GROUP BY d ORDER BY d`,
      [days]
    ),
    many(`SELECT status, count(*)::int AS count FROM orders GROUP BY status ORDER BY count DESC`),
    many(
      `SELECT cat.name_ha, cat.name_fr, coalesce(sum(oi.subtotal),0)::float AS revenue, count(oi.id)::int AS sold
         FROM order_items oi JOIN products p ON p.id = oi.product_id LEFT JOIN categories cat ON cat.id = p.category_id
         JOIN orders o ON o.id = oi.order_id AND o.status = 'delivered'
        GROUP BY cat.name_ha, cat.name_fr ORDER BY revenue DESC LIMIT 6`
    ),
    many(
      `SELECT c.name, count(o.id)::int AS orders, coalesce(sum(o.total),0)::float AS revenue
         FROM orders o JOIN stores s ON s.id = o.store_id JOIN cities c ON c.id = s.city_id
        GROUP BY c.name ORDER BY orders DESC LIMIT 6`
    ),
    many(
      `SELECT s.name, s.slug, s.rating, count(o.id)::int AS orders, coalesce(sum(o.total),0)::float AS revenue
         FROM stores s LEFT JOIN orders o ON o.store_id = s.id AND o.status = 'delivered'
        GROUP BY s.id ORDER BY revenue DESC LIMIT 6`
    )
  ])
  res.json({ days, daily, by_status: byStatus, top_categories: topCategories, active_cities: activeCities, top_stores: topStores })
}))

/* ---------------- Users ---------------- */

router.get('/users', wrap(async (req, res) => {
  const { page, perPage, offset } = pageParams(req, 20, 100)
  const where = ['1=1']
  const params = []
  if (req.query.q) {
    params.push(`%${req.query.q}%`)
    where.push(`(u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR u.phone ILIKE $${params.length})`)
  }
  if (req.query.role) {
    params.push(String(req.query.role))
    where.push(`u.role = $${params.length}`)
  }
  if (req.query.status) {
    params.push(String(req.query.status))
    where.push(`u.status = $${params.length}`)
  }
  const [total, items] = await Promise.all([
    one(`SELECT count(*)::int AS n FROM users u WHERE ${where.join(' AND ')}`, params),
    many(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status, u.locale, u.created_at, u.last_login_at,
              c.name AS city_name
         FROM users u LEFT JOIN cities c ON c.id = u.city_id
        WHERE ${where.join(' AND ')} ORDER BY u.created_at DESC LIMIT ${perPage} OFFSET ${offset}`,
      params
    )
  ])
  res.json({ items, total: total.n, page, per_page: perPage })
}))

router.patch('/users/:id', wrap(async (req, res) => {
  const id = int(req.params.id)
  if (id === req.user.id && req.body?.status === 'suspended') return badRequest(res, 'cannot_suspend_self')
  const sets = []
  const values = []
  let i = 1
  for (const key of ['status', 'role']) {
    if (req.body?.[key] === undefined) continue
    sets.push(`${key} = $${i++}`)
    values.push(req.body[key])
  }
  if (!sets.length) return badRequest(res, 'nothing_to_update')
  values.push(id)
  const user = await one(`UPDATE users SET ${sets.join(', ')} WHERE id = $${i} RETURNING id, full_name, role, status`, values)
  if (!user) return notFound(res, 'user_not_found')
  if (req.body?.status === 'suspended') await query('DELETE FROM sessions WHERE user_id = $1', [id])
  await audit(req.user.id, 'admin.user_update', 'user', id, req.body)
  res.json({ user })
}))

router.get('/users/:id/detail', wrap(async (req, res) => {
  const id = int(req.params.id)
  const user = await one('SELECT id, full_name, email, phone, role, status, created_at FROM users WHERE id = $1', [id])
  if (!user) return notFound(res, 'user_not_found')
  const [orders, store, partner, reports] = await Promise.all([
    many('SELECT id, code, status, total, created_at FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 20', [id]),
    one('SELECT id, name, slug, verification_status, status FROM stores WHERE owner_id = $1', [id]),
    one('SELECT * FROM delivery_partners WHERE user_id = $1', [id]),
    many(`SELECT * FROM reports WHERE target_type = 'user' AND target_id = $1 ORDER BY created_at DESC LIMIT 10`, [id])
  ])
  res.json({ user, orders, store, partner, reports })
}))

/* ---------------- Stores & partners ---------------- */

router.get('/stores', wrap(async (req, res) => {
  const { page, perPage, offset } = pageParams(req, 20, 100)
  const where = ['s.deleted_at IS NULL']
  const params = []
  if (req.query.verification) {
    params.push(String(req.query.verification))
    where.push(`s.verification_status = $${params.length}`)
  }
  if (req.query.status) {
    params.push(String(req.query.status))
    where.push(`s.status = $${params.length}`)
  }
  if (req.query.city_id) {
    params.push(int(req.query.city_id))
    where.push(`s.city_id = $${params.length}`)
  }
  if (req.query.q) {
    params.push(`%${req.query.q}%`)
    where.push(`s.name ILIKE $${params.length}`)
  }
  const [total, items] = await Promise.all([
    one(`SELECT count(*)::int AS n FROM stores s WHERE ${where.join(' AND ')}`, params),
    many(
      `SELECT s.*, u.full_name AS owner_name, u.email AS owner_email, c.name AS city_name, cat.name_ha AS category_ha,
              (SELECT count(*)::int FROM products p WHERE p.store_id = s.id AND p.deleted_at IS NULL) AS product_count
         FROM stores s JOIN users u ON u.id = s.owner_id
         LEFT JOIN cities c ON c.id = s.city_id LEFT JOIN categories cat ON cat.id = s.category_id
        WHERE ${where.join(' AND ')} ORDER BY s.created_at DESC LIMIT ${perPage} OFFSET ${offset}`,
      params
    )
  ])
  res.json({ items, total: total.n, page, per_page: perPage })
}))

router.post('/stores/:id/verify', wrap(async (req, res) => {
  const decision = req.body?.decision === 'approved' ? 'verified' : 'rejected'
  const store = await one(
    `UPDATE stores SET verification_status = $1, verification_note = $2 WHERE id = $3 RETURNING *`,
    [decision, req.body?.note || null, int(req.params.id)]
  )
  if (!store) return notFound(res, 'store_not_found')
  await query(
    `UPDATE verification_documents SET status = $1, note = $2, reviewed_by = $3 WHERE store_id = $4 AND status = 'pending'`,
    [decision === 'verified' ? 'approved' : 'rejected', req.body?.note || null, req.user.id, store.id]
  )
  await notify(store.owner_id, 'store.verification', 'Tantance shago', decision === 'verified' ? 'An tabbatar da shagonka' : 'An ƙi tabbatarwa', `/seller/store`)
  await audit(req.user.id, 'admin.store_verify', 'store', store.id, { decision })
  res.json({ store })
}))

router.post('/stores/:id/status', wrap(async (req, res) => {
  const status = String(req.body?.status || '')
  if (!['active', 'suspended'].includes(status)) return badRequest(res, 'invalid_status')
  const store = await one('UPDATE stores SET status = $1 WHERE id = $2 RETURNING *', [status, int(req.params.id)])
  if (!store) return notFound(res, 'store_not_found')
  await audit(req.user.id, 'admin.store_status', 'store', store.id, { status })
  res.json({ store })
}))

router.post('/stores/:id/feature', wrap(async (req, res) => {
  const days = Math.min(90, Math.max(1, int(req.body?.days, 7)))
  const store = await one(
    `UPDATE stores SET featured_until = now() + ($1 || ' days')::interval WHERE id = $2 RETURNING *`,
    [days, int(req.params.id)]
  )
  if (!store) return notFound(res, 'store_not_found')
  await audit(req.user.id, 'admin.store_feature', 'store', store.id, { days })
  res.json({ store })
}))

router.get('/delivery-partners', wrap(async (req, res) => {
  const where = ['1=1']
  const params = []
  if (req.query.verification) {
    params.push(String(req.query.verification))
    where.push(`dp.verification_status = $${params.length}`)
  }
  if (req.query.city_id) {
    params.push(int(req.query.city_id))
    where.push(`dp.city_id = $${params.length}`)
  }
  const items = await many(
    `SELECT dp.*, u.full_name, u.email, u.phone, u.status AS user_status, c.name AS city_name,
            (SELECT count(*)::int FROM verification_documents v WHERE v.partner_id = dp.user_id) AS document_count
       FROM delivery_partners dp JOIN users u ON u.id = dp.user_id LEFT JOIN cities c ON c.id = dp.city_id
      WHERE ${where.join(' AND ')} ORDER BY dp.created_at DESC LIMIT 100`,
    params
  )
  res.json({ items })
}))

router.post('/delivery-partners/:userId/verify', wrap(async (req, res) => {
  const decision = req.body?.decision === 'approved' ? 'verified' : 'rejected'
  const partner = await one(
    `UPDATE delivery_partners SET verification_status = $1, verification_note = $2 WHERE user_id = $3 RETURNING *`,
    [decision, req.body?.note || null, int(req.params.userId)]
  )
  if (!partner) return notFound(res, 'partner_not_found')
  await query(
    `UPDATE verification_documents SET status = $1, reviewed_by = $2 WHERE partner_id = $3 AND status = 'pending'`,
    [decision === 'verified' ? 'approved' : 'rejected', req.user.id, int(req.params.userId)]
  )
  await notify(int(req.params.userId), 'partner.verification', 'Tantance mai kai kaya',
    decision === 'verified' ? 'An tabbatar da asusunka' : 'An ƙi tabbatarwa', '/delivery')
  await audit(req.user.id, 'admin.partner_verify', 'delivery_partner', int(req.params.userId), { decision })
  res.json({ partner })
}))

/* ---------------- Products ---------------- */

router.get('/products', wrap(async (req, res) => {
  const { page, perPage, offset } = pageParams(req, 20, 100)
  const where = ['p.deleted_at IS NULL']
  const params = []
  if (req.query.status) {
    params.push(String(req.query.status))
    where.push(`p.status = $${params.length}`)
  }
  if (req.query.q) {
    params.push(`%${req.query.q}%`)
    where.push(`p.name ILIKE $${params.length}`)
  }
  if (req.query.city_id) {
    params.push(int(req.query.city_id))
    where.push(`s.city_id = $${params.length}`)
  }
  const [total, items] = await Promise.all([
    one(`SELECT count(*)::int AS n FROM products p JOIN stores s ON s.id = p.store_id WHERE ${where.join(' AND ')}`, params),
    many(
      `SELECT p.id, p.name, p.price, p.currency, p.stock, p.status, p.condition, p.created_at, s.name AS store_name, s.slug AS store_slug,
              (SELECT url FROM product_media m WHERE m.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
         FROM products p JOIN stores s ON s.id = p.store_id
        WHERE ${where.join(' AND ')} ORDER BY p.created_at DESC LIMIT ${perPage} OFFSET ${offset}`,
      params
    )
  ])
  res.json({ items, total: total.n, page, per_page: perPage })
}))

router.post('/products/:id/moderate', wrap(async (req, res) => {
  const decision = req.body?.decision === 'approved' ? 'published' : 'rejected'
  const product = await one(
    `UPDATE products SET status = $1, moderation_note = $2 WHERE id = $3 RETURNING *`,
    [decision, req.body?.note || null, int(req.params.id)]
  )
  if (!product) return notFound(res, 'product_not_found')
  await audit(req.user.id, 'admin.product_moderate', 'product', product.id, { decision })
  res.json({ product })
}))

/* ---------------- Orders, payments, payouts ---------------- */

router.get('/orders', wrap(async (req, res) => {
  const { page, perPage, offset } = pageParams(req, 20, 100)
  const where = ['1=1']
  const params = []
  if (req.query.status) {
    params.push(String(req.query.status))
    where.push(`o.status = $${params.length}`)
  }
  if (req.query.city_id) {
    params.push(int(req.query.city_id))
    where.push(`s.city_id = $${params.length}`)
  }
  if (req.query.from) {
    params.push(String(req.query.from))
    where.push(`o.created_at >= $${params.length}::date`)
  }
  if (req.query.to) {
    params.push(String(req.query.to))
    where.push(`o.created_at < ($${params.length}::date + interval '1 day')`)
  }
  if (req.query.q) {
    params.push(`%${req.query.q}%`)
    where.push(`(o.code ILIKE $${params.length} OR u.full_name ILIKE $${params.length})`)
  }
  const [total, items] = await Promise.all([
    one(`SELECT count(*)::int AS n FROM orders o JOIN stores s ON s.id = o.store_id JOIN users u ON u.id = o.customer_id WHERE ${where.join(' AND ')}`, params),
    many(
      `SELECT o.id, o.code, o.status, o.payment_status, o.payment_method, o.total, o.currency, o.created_at,
              s.name AS store_name, u.full_name AS customer_name, c.name AS city_name
         FROM orders o JOIN stores s ON s.id = o.store_id JOIN users u ON u.id = o.customer_id
         LEFT JOIN cities c ON c.id = s.city_id
        WHERE ${where.join(' AND ')} ORDER BY o.created_at DESC LIMIT ${perPage} OFFSET ${offset}`,
      params
    )
  ])
  res.json({ items, total: total.n, page, per_page: perPage })
}))

router.get('/payments', wrap(async (req, res) => {
  const where = ['1=1']
  const params = []
  if (req.query.status) {
    params.push(String(req.query.status))
    where.push(`p.status = $${params.length}`)
  }
  const items = await many(
    `SELECT p.*, o.code AS order_code, o.status AS order_status, s.name AS store_name, u.full_name AS customer_name
       FROM payments p JOIN orders o ON o.id = p.order_id JOIN stores s ON s.id = o.store_id JOIN users u ON u.id = o.customer_id
      WHERE ${where.join(' AND ')} ORDER BY p.created_at DESC LIMIT 100`,
    params
  )
  const totals = await one(
    `SELECT coalesce(sum(amount) FILTER (WHERE status = 'paid'),0)::float AS collected,
            coalesce(sum(amount) FILTER (WHERE status = 'pending'),0)::float AS pending
       FROM payments`
  )
  res.json({ items, ...totals })
}))

router.get('/payouts', wrap(async (req, res) => {
  const items = await many(
    `SELECT p.*, s.name AS store_name, u.full_name AS partner_name FROM payouts p
       LEFT JOIN stores s ON s.id = p.store_id LEFT JOIN users u ON u.id = p.partner_id
      ORDER BY p.created_at DESC LIMIT 100`
  )
  res.json({ items })
}))

router.post('/payouts', wrap(async (req, res) => {
  const amount = num(req.body?.amount)
  if (!amount || amount <= 0) return badRequest(res, 'amount_required')
  const payout = await one(
    `INSERT INTO payouts (store_id, partner_id, amount, period_start, period_end, reference)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [int(req.body?.store_id), int(req.body?.partner_id), amount, req.body?.period_start || null,
      req.body?.period_end || null, req.body?.reference || null]
  )
  await audit(req.user.id, 'admin.payout_create', 'payout', payout.id, { amount })
  res.status(201).json({ payout })
}))

router.post('/payouts/:id/pay', wrap(async (req, res) => {
  const payout = await one(
    `UPDATE payouts SET status = 'paid', paid_at = now() WHERE id = $1 RETURNING *`,
    [int(req.params.id)]
  )
  if (!payout) return notFound(res, 'payout_not_found')
  await audit(req.user.id, 'admin.payout_pay', 'payout', payout.id)
  res.json({ payout })
}))

/* ---------------- Disputes & reports ---------------- */

router.get('/disputes', wrap(async (req, res) => {
  const [orders, reports] = await Promise.all([
    many(
      `SELECT o.id, o.code, o.status, o.total, o.created_at, s.name AS store_name, u.full_name AS customer_name,
              (SELECT reason FROM reports r WHERE r.target_type = 'order' AND r.target_id = o.id ORDER BY r.created_at DESC LIMIT 1) AS reason
         FROM orders o JOIN stores s ON s.id = o.store_id JOIN users u ON u.id = o.customer_id
        WHERE o.status = 'disputed' ORDER BY o.created_at DESC LIMIT 50`
    ),
    many(
      `SELECT r.*, u.full_name AS reporter_name FROM reports r LEFT JOIN users u ON u.id = r.reporter_id
        WHERE r.status IN ('open','reviewing') ORDER BY r.created_at DESC LIMIT 100`
    )
  ])
  res.json({ orders, reports })
}))

router.post('/reports/:id/resolve', wrap(async (req, res) => {
  const status = ['resolved', 'dismissed', 'reviewing'].includes(req.body?.status) ? req.body.status : 'resolved'
  const report = await one(
    `UPDATE reports SET status = $1, resolution_note = $2 WHERE id = $3 RETURNING *`,
    [status, req.body?.note || null, int(req.params.id)]
  )
  if (!report) return notFound(res, 'report_not_found')
  await audit(req.user.id, 'admin.report_resolve', 'report', report.id, { status })
  res.json({ report })
}))

router.post('/orders/:id/resolve-dispute', wrap(async (req, res) => {
  const outcome = req.body?.outcome === 'refund' ? 'refunded' : 'delivered'
  const order = await one(`UPDATE orders SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`, [outcome, int(req.params.id)])
  if (!order) return notFound(res, 'order_not_found')
  await query(`UPDATE reports SET status = 'resolved', resolution_note = $1 WHERE target_type = 'order' AND target_id = $2`,
    [req.body?.note || outcome, order.id])
  await notify(order.customer_id, 'dispute.resolved', 'An warware ƙara', order.code, `/orders/${order.id}`)
  await audit(req.user.id, 'admin.dispute_resolve', 'order', order.id, { outcome })
  res.json({ order })
}))

/* ---------------- Jobs, categories, banners, settings ---------------- */

router.get('/jobs', wrap(async (req, res) => {
  const items = await many(
    `SELECT j.*, c.name AS city_name, u.full_name AS poster_name,
            (SELECT count(*)::int FROM job_applications a WHERE a.job_id = j.id) AS applications
       FROM jobs j LEFT JOIN cities c ON c.id = j.city_id LEFT JOIN users u ON u.id = j.posted_by
      WHERE j.deleted_at IS NULL ORDER BY j.created_at DESC LIMIT 100`
  )
  res.json({ items })
}))

router.post('/jobs/:id/status', wrap(async (req, res) => {
  const status = ['published', 'closed', 'removed'].includes(req.body?.status) ? req.body.status : 'published'
  const job = await one('UPDATE jobs SET status = $1 WHERE id = $2 RETURNING *', [status, int(req.params.id)])
  if (!job) return notFound(res, 'job_not_found')
  await audit(req.user.id, 'admin.job_status', 'job', job.id, { status })
  res.json({ job })
}))

router.post('/jobs/:id/verify', wrap(async (req, res) => {
  const job = await one(`UPDATE jobs SET verification_status = 'verified' WHERE id = $1 RETURNING *`, [int(req.params.id)])
  if (!job) return notFound(res, 'job_not_found')
  res.json({ job })
}))

router.get('/categories', wrap(async (req, res) => {
  const items = await many(
    `SELECT c.*, (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.deleted_at IS NULL) AS product_count
       FROM categories c ORDER BY c.sort, c.id`
  )
  res.json({ items })
}))

router.post('/categories', wrap(async (req, res) => {
  const b = req.body || {}
  if (!b.name_ha || !b.name_fr) return badRequest(res, 'names_required')
  const category = await one(
    `INSERT INTO categories (slug, name_ha, name_fr, icon, kind, sort) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [slugify(b.name_ha) || `cat-${Date.now()}`, b.name_ha, b.name_fr, b.icon || 'shop', b.kind || 'product', int(b.sort, 99)]
  )
  res.status(201).json({ category })
}))

router.patch('/categories/:id', wrap(async (req, res) => {
  const category = await one(
    `UPDATE categories SET name_ha = coalesce($1, name_ha), name_fr = coalesce($2, name_fr),
            is_active = coalesce($3, is_active), sort = coalesce($4, sort), icon = coalesce($5, icon)
      WHERE id = $6 RETURNING *`,
    [req.body?.name_ha ?? null, req.body?.name_fr ?? null, req.body?.is_active ?? null, req.body?.sort ?? null,
      req.body?.icon ?? null, int(req.params.id)]
  )
  if (!category) return notFound(res, 'category_not_found')
  res.json({ category })
}))

router.get('/banners', wrap(async (req, res) => {
  res.json({ items: await many('SELECT * FROM banners ORDER BY sort, id') })
}))

router.post('/banners', wrap(async (req, res) => {
  const b = req.body || {}
  if (!b.title) return badRequest(res, 'title_required')
  const banner = await one(
    `INSERT INTO banners (title, subtitle, image_url, link, placement, is_active, sort)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [b.title, b.subtitle || null, b.image_url || null, b.link || null, b.placement || 'home', b.is_active !== false, int(b.sort, 99)]
  )
  res.status(201).json({ banner })
}))

router.patch('/banners/:id', wrap(async (req, res) => {
  const banner = await one(
    `UPDATE banners SET is_active = coalesce($1, is_active), title = coalesce($2, title), subtitle = coalesce($3, subtitle)
      WHERE id = $4 RETURNING *`,
    [req.body?.is_active ?? null, req.body?.title ?? null, req.body?.subtitle ?? null, int(req.params.id)]
  )
  if (!banner) return notFound(res, 'banner_not_found')
  res.json({ banner })
}))

router.delete('/banners/:id', wrap(async (req, res) => {
  await query('DELETE FROM banners WHERE id = $1', [int(req.params.id)])
  res.json({ ok: true })
}))

router.get('/settings', wrap(async (req, res) => {
  const rows = await many('SELECT key, value, updated_at FROM platform_settings ORDER BY key')
  res.json({ items: rows })
}))

router.put('/settings', wrap(async (req, res) => {
  const entries = Object.entries(req.body || {})
  if (!entries.length) return badRequest(res, 'nothing_to_update')
  for (const [key, value] of entries) {
    await query(
      `INSERT INTO platform_settings (key, value, updated_at) VALUES ($1,$2,now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [key, JSON.stringify(value)]
    )
  }
  await audit(req.user.id, 'admin.settings_update', 'platform_settings', null, req.body)
  res.json({ ok: true })
}))

router.get('/audit', wrap(async (req, res) => {
  const items = await many(
    `SELECT a.*, u.full_name AS actor_name FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
      ORDER BY a.created_at DESC LIMIT 100`
  )
  res.json({ items })
}))

router.get('/reports/export', wrap(async (req, res) => {
  const rows = await many(
    `SELECT o.code, o.created_at::date AS date, o.status, o.payment_method, o.payment_status, o.total, o.currency,
            s.name AS store_name, u.full_name AS customer_name, c.name AS city
       FROM orders o JOIN stores s ON s.id = o.store_id JOIN users u ON u.id = o.customer_id
       LEFT JOIN cities c ON c.id = s.city_id ORDER BY o.created_at DESC LIMIT 1000`
  )
  const header = 'code,date,status,payment_method,payment_status,total,currency,store,customer,city'
  const lines = rows.map((r) => [r.code, r.date?.toISOString?.().slice(0, 10) ?? r.date, r.status, r.payment_method,
    r.payment_status, r.total, r.currency, r.store_name, r.customer_name, r.city]
    .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
  res.set('Content-Type', 'text/csv; charset=utf-8')
  res.set('Content-Disposition', 'attachment; filename="nomalink-orders.csv"')
  res.send([header, ...lines].join('\n'))
}))

export default router
