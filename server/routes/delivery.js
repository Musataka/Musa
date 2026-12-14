import { Router } from 'express'
import { many, one, query } from '../db.js'
import { audit, notify, requireAuth, requireRole } from '../auth.js'
import { badRequest, forbidden, int, money, notFound, wrap } from '../util.js'
import { publicUrl, uploadOne } from '../upload.js'

const router = Router()

/** A customer can become a courier; the account then needs admin verification. */
router.post('/join', requireAuth, wrap(async (req, res) => {
  const existing = await one('SELECT * FROM delivery_partners WHERE user_id = $1', [req.user.id])
  if (existing) return res.json({ partner: existing })
  if (req.user.role !== 'customer') return forbidden(res, 'role_not_allowed')
  const partner = await one(
    `INSERT INTO delivery_partners (user_id, city_id, vehicle_type, is_available)
     VALUES ($1,$2,$3,false) RETURNING *`,
    [req.user.id, int(req.body?.city_id), String(req.body?.vehicle_type || 'motorcycle')]
  )
  await query(`UPDATE users SET role = 'delivery' WHERE id = $1`, [req.user.id])
  await audit(req.user.id, 'delivery.join', 'delivery_partner', partner.id)
  res.status(201).json({ partner })
}))

router.use(requireRole('delivery', 'admin'))

async function myPartner(userId) {
  return one(
    `SELECT dp.*, u.full_name, u.phone, u.email, c.name AS city_name
       FROM delivery_partners dp JOIN users u ON u.id = dp.user_id
       LEFT JOIN cities c ON c.id = dp.city_id
      WHERE dp.user_id = $1`,
    [userId]
  )
}

router.get('/me', wrap(async (req, res) => {
  const partner = await myPartner(req.user.id)
  if (!partner) return notFound(res, 'partner_not_found')
  const [stats, history] = await Promise.all([
    one(
      `SELECT count(*) FILTER (WHERE dr.status = 'delivered')::int AS completed,
              coalesce(sum(dr.partner_share) FILTER (WHERE dr.status = 'delivered'), 0)::float AS earnings,
              count(*) FILTER (WHERE dr.status IN ('accepted','picked_up'))::int AS active
         FROM delivery_requests dr WHERE dr.partner_id = $1`,
      [req.user.id]
    ),
    many(
      `SELECT dr.*, o.code, o.total, s.name AS store_name
         FROM delivery_requests dr JOIN orders o ON o.id = dr.order_id JOIN stores s ON s.id = o.store_id
        WHERE dr.partner_id = $1 ORDER BY dr.created_at DESC LIMIT 30`,
      [req.user.id]
    )
  ])
  res.json({ partner, ...stats, history })
}))

router.patch('/me', wrap(async (req, res) => {
  const partner = await myPartner(req.user.id)
  if (!partner) return notFound(res, 'partner_not_found')
  const fields = ['vehicle_type', 'vehicle_model', 'vehicle_plate', 'city_id', 'zone', 'is_available']
  const sets = []
  const values = []
  let i = 1
  for (const key of fields) {
    if (req.body?.[key] === undefined) continue
    sets.push(`${key} = $${i++}`)
    values.push(req.body[key])
  }
  if (!sets.length) return badRequest(res, 'nothing_to_update')
  values.push(req.user.id)
  const updated = await one(`UPDATE delivery_partners SET ${sets.join(', ')} WHERE user_id = $${i} RETURNING *`, values)
  res.json({ partner: updated })
}))

router.post('/documents', uploadOne, wrap(async (req, res) => {
  if (!req.file) return badRequest(res, 'file_required')
  const doc = await one(
    `INSERT INTO verification_documents (user_id, partner_id, doc_type, file_url, status)
     VALUES ($1,$1,$2,$3,'pending') RETURNING *`,
    [req.user.id, String(req.body?.doc_type || 'vehicle_id').slice(0, 60), publicUrl(req.file)]
  )
  await query(`UPDATE delivery_partners SET verification_status = 'pending' WHERE user_id = $1 AND verification_status = 'rejected'`, [req.user.id])
  res.status(201).json({ document: doc })
}))

router.get('/requests', wrap(async (req, res) => {
  const partner = await myPartner(req.user.id)
  if (!partner) return notFound(res, 'partner_not_found')
  const scope = req.query.scope === 'mine' ? 'mine' : 'open'

  const sql = scope === 'open'
    ? `SELECT dr.*, o.code, o.total, o.fulfillment, o.status AS order_status, o.address_snapshot, o.notes,
              s.name AS store_name, s.address AS store_address, c.name AS city_name, z.name AS zone_name
         FROM delivery_requests dr
         JOIN orders o ON o.id = dr.order_id
         JOIN stores s ON s.id = o.store_id
         LEFT JOIN cities c ON c.id = dr.city_id
         LEFT JOIN delivery_zones z ON z.id = dr.zone_id
        WHERE dr.status = 'open' AND dr.partner_id IS NULL
          AND ($1::int IS NULL OR dr.city_id = $1)
          AND o.status IN ('accepted','preparing')
        ORDER BY dr.created_at DESC LIMIT 40`
    : `SELECT dr.*, o.code, o.total, o.fulfillment, o.status AS order_status, o.address_snapshot, o.notes,
              s.name AS store_name, s.address AS store_address, c.name AS city_name, z.name AS zone_name
         FROM delivery_requests dr
         JOIN orders o ON o.id = dr.order_id
         JOIN stores s ON s.id = o.store_id
         LEFT JOIN cities c ON c.id = dr.city_id
         LEFT JOIN delivery_zones z ON z.id = dr.zone_id
        WHERE dr.partner_id = $1
        ORDER BY dr.created_at DESC LIMIT 40`

  const items = await many(sql, [scope === 'open' ? partner.city_id : req.user.id])
  res.json({ items, available: partner.is_available, verification_status: partner.verification_status })
}))

router.post('/requests/:id/accept', wrap(async (req, res) => {
  const partner = await myPartner(req.user.id)
  if (!partner) return notFound(res, 'partner_not_found')
  if (partner.verification_status !== 'verified') return forbidden(res, 'verification_required')
  const request = await one('SELECT * FROM delivery_requests WHERE id = $1', [int(req.params.id)])
  if (!request || request.status !== 'open') return badRequest(res, 'request_unavailable')

  const updated = await one(
    `UPDATE delivery_requests SET partner_id = $1, status = 'accepted', accepted_at = now()
      WHERE id = $2 AND status = 'open' RETURNING *`,
    [req.user.id, request.id]
  )
  if (!updated) return badRequest(res, 'request_unavailable')
  await query('UPDATE orders SET delivery_partner_id = $1, updated_at = now() WHERE id = $2', [req.user.id, request.order_id])
  const order = await one('SELECT code, customer_id FROM orders WHERE id = $1', [request.order_id])
  await notify(order.customer_id, 'delivery.assigned', 'An sami mai kai kaya', order.code, `/orders/${request.order_id}`)
  await audit(req.user.id, 'delivery.accept', 'delivery_request', request.id)
  res.json({ request: updated })
}))

router.post('/requests/:id/decline', wrap(async (req, res) => {
  const request = await one('SELECT * FROM delivery_requests WHERE id = $1', [int(req.params.id)])
  if (!request || request.status !== 'open') return badRequest(res, 'request_unavailable')
  await query(`UPDATE delivery_requests SET status = 'declined' WHERE id = $1`, [request.id])
  res.json({ ok: true })
}))

router.post('/requests/:id/status', uploadOne, wrap(async (req, res) => {
  const request = await one('SELECT * FROM delivery_requests WHERE id = $1 AND partner_id = $2', [int(req.params.id), req.user.id])
  if (!request) return notFound(res, 'request_not_found')
  const status = String(req.body?.status || '')
  if (!['picked_up', 'delivered'].includes(status)) return badRequest(res, 'invalid_status')
  if (status === 'delivered' && request.status !== 'picked_up') return badRequest(res, 'must_pick_up_first')

  const proofUrl = req.file ? publicUrl(req.file) : null
  await query(
    `UPDATE delivery_requests SET status = $1, proof_url = coalesce($2, proof_url), proof_note = coalesce($3, proof_note),
            delivered_at = CASE WHEN $1 = 'delivered' THEN now() ELSE delivered_at END
      WHERE id = $4`,
    [status, proofUrl, req.body?.proof_note || null, request.id]
  )

  const order = await one('SELECT * FROM orders WHERE id = $1', [request.order_id])
  if (status === 'picked_up') {
    await query(`UPDATE orders SET status = 'in_transit', updated_at = now() WHERE id = $1 AND status IN ('accepted','preparing')`, [order.id])
    await notify(order.customer_id, 'order.in_transit', 'Kayanka suna hanya', order.code, `/orders/${order.id}`)
  } else {
    const sets = [`status = 'delivered'`, 'delivered_at = now()', 'updated_at = now()']
    if (order.payment_method === 'cash') {
      sets.push(`payment_status = 'paid'`)
      await query(`UPDATE payments SET status = 'paid', confirmed_at = now() WHERE order_id = $1 AND status = 'pending'`, [order.id])
    }
    await query(`UPDATE orders SET ${sets.join(', ')} WHERE id = $1`, [order.id])
    await query(
      `UPDATE delivery_partners SET total_deliveries = total_deliveries + 1,
              earnings_total = earnings_total + $1 WHERE user_id = $2`,
      [request.partner_share, req.user.id]
    )
    await notify(order.customer_id, 'order.delivered', 'An isar da odarka', order.code, `/orders/${order.id}`)
  }
  await audit(req.user.id, 'delivery.status', 'delivery_request', request.id, { status })
  res.json({ ok: true, status })
}))

router.get('/earnings', wrap(async (req, res) => {
  const items = await many(
    `SELECT dr.id, dr.partner_share, dr.status, dr.delivered_at, o.code, o.total, s.name AS store_name
       FROM delivery_requests dr JOIN orders o ON o.id = dr.order_id JOIN stores s ON s.id = o.store_id
      WHERE dr.partner_id = $1 AND dr.status = 'delivered' ORDER BY dr.delivered_at DESC LIMIT 100`,
    [req.user.id]
  )
  const total = items.reduce((sum, i) => sum + Number(i.partner_share), 0)
  res.json({ items, total: money(total) })
}))

export default router
