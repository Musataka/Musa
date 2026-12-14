import crypto from 'node:crypto'
import { Router } from 'express'
import { many, one, query } from '../db.js'
import { audit, notify, requireAuth } from '../auth.js'
import { badRequest, forbidden, int, money, notFound, wrap } from '../util.js'
import { getAdapter, listAdapters } from '../payments/adapters.js'

const router = Router()
const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || 'nomalink-dev-webhook'

router.get('/payments/methods', (req, res) => {
  res.json({ items: listAdapters(), demo: true })
})

async function orderForPayment(orderId, userId) {
  return one(
    `SELECT o.*, s.owner_id FROM orders o JOIN stores s ON s.id = o.store_id WHERE o.id = $1`,
    [orderId]
  )
}

router.post('/orders/:id/pay', requireAuth, wrap(async (req, res) => {
  const order = await orderForPayment(int(req.params.id))
  if (!order) return notFound(res, 'order_not_found')
  if (order.customer_id !== req.user.id) return forbidden(res)
  if (order.status === 'cancelled') return badRequest(res, 'order_cancelled')
  if (order.payment_status === 'paid') return res.json({ payment: await one('SELECT * FROM payments WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id]), already_paid: true })

  const adapter = getAdapter(String(req.body?.method || order.payment_method))
  if (!adapter) return badRequest(res, 'unsupported_method')
  const reference = req.body?.reference ? String(req.body.reference).slice(0, 120) : null
  if (adapter.requiresReference && !reference) return badRequest(res, 'reference_required')

  let payment = await one('SELECT * FROM payments WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id])
  if (!payment) {
    payment = await one(
      `INSERT INTO payments (order_id, method, provider, status, amount, currency, idempotency_key, is_demo, reference)
       VALUES ($1,$2,'dev','pending',$3,$4,$5,true,$6) RETURNING *`,
      [order.id, adapter.id, order.total, order.currency, `order-${order.id}-${crypto.randomBytes(4).toString('hex')}`, reference]
    )
  } else {
    payment = await one(
      `UPDATE payments SET method = $1, reference = coalesce($2, reference) WHERE id = $3 RETURNING *`,
      [adapter.id, reference, payment.id]
    )
  }

  await query(
    `INSERT INTO payment_events (payment_id, event_type, payload) VALUES ($1,'initiated',$2)`,
    [payment.id, JSON.stringify({ method: adapter.id, demo: true })]
  )
  await query('UPDATE orders SET payment_method = $1, updated_at = now() WHERE id = $2', [adapter.id, order.id])

  if (adapter.confirmOnInit) {
    payment = await confirmPayment(payment, order, 'demo_auto_confirm')
  }

  res.json({ payment, demo: true })
}))

async function confirmPayment(payment, order, eventType, payload = {}) {
  if (payment.status === 'paid') return payment
  const updated = await one(
    `UPDATE payments SET status = 'paid', confirmed_at = now() WHERE id = $1 AND status <> 'paid' RETURNING *`,
    [payment.id]
  )
  if (!updated) return await one('SELECT * FROM payments WHERE id = $1', [payment.id])
  await query('UPDATE orders SET payment_status = $1, updated_at = now() WHERE id = $2', ['paid', order.id])
  await query(
    `INSERT INTO payment_events (payment_id, event_type, payload) VALUES ($1,$2,$3)`,
    [updated.id, eventType, JSON.stringify({ ...payload, demo: true })]
  )
  await notify(order.customer_id, 'payment.confirmed', 'An tabbatar da biya', order.code, `/orders/${order.id}`)
  return updated
}

/**
 * Provider webhook (development adapter).
 * Verifies the HMAC signature and is idempotent: replaying the same event
 * never double-confirms or double-charges a payment.
 */
router.post('/payments/webhook', wrap(async (req, res) => {
  const signature = req.headers['x-nomalink-signature']
  const raw = JSON.stringify(req.body || {})
  const expected = crypto.createHmac('sha256', WEBHOOK_SECRET).update(raw).digest('hex')
  if (!signature || signature.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(String(signature)), Buffer.from(expected))) {
    return res.status(401).json({ error: 'invalid_signature' })
  }

  const { reference, status = 'paid', amount } = req.body || {}
  if (!reference) return badRequest(res, 'reference_required')
  const payment = await one('SELECT * FROM payments WHERE reference = $1 OR idempotency_key = $1', [reference])
  if (!payment) return notFound(res, 'payment_not_found')

  const seen = await one(
    `SELECT 1 FROM payment_events WHERE payment_id = $1 AND event_type = 'webhook' AND payload->>'reference' = $2`,
    [payment.id, reference]
  )
  if (seen) return res.json({ ok: true, duplicate: true })

  if (amount !== undefined && Number(amount) !== Number(payment.amount)) {
    await query(`INSERT INTO payment_events (payment_id, event_type, payload) VALUES ($1,'webhook',$2)`,
      [payment.id, JSON.stringify({ reference, status: 'amount_mismatch', amount })])
    return badRequest(res, 'amount_mismatch')
  }

  if (status === 'paid') {
    const order = await one('SELECT * FROM orders WHERE id = $1', [payment.order_id])
    await confirmPayment(payment, order, 'webhook', { reference })
  } else {
    await query(`UPDATE payments SET status = $1 WHERE id = $2`, ['failed', payment.id])
    await query(`INSERT INTO payment_events (payment_id, event_type, payload) VALUES ($1,'webhook',$2)`,
      [payment.id, JSON.stringify({ reference, status })])
  }
  res.json({ ok: true })
}))

router.post('/payments/:id/confirm', requireAuth, wrap(async (req, res) => {
  if (!['admin', 'support'].includes(req.user.role)) return forbidden(res)
  const payment = await one('SELECT * FROM payments WHERE id = $1', [int(req.params.id)])
  if (!payment) return notFound(res, 'payment_not_found')
  const order = await one('SELECT * FROM orders WHERE id = $1', [payment.order_id])
  const updated = await confirmPayment(payment, order, 'admin_confirm', { by: req.user.id })
  await audit(req.user.id, 'payment.confirm', 'payment', payment.id, { order: order.code })
  res.json({ payment: updated })
}))

router.post('/orders/:id/refund', requireAuth, wrap(async (req, res) => {
  const order = await orderForPayment(int(req.params.id))
  if (!order) return notFound(res, 'order_not_found')
  const isAdmin = ['admin', 'support'].includes(req.user.role)
  const isStore = order.owner_id === req.user.id
  if (!isAdmin && !isStore) return forbidden(res)

  const payment = await one('SELECT * FROM payments WHERE order_id = $1 ORDER BY id DESC LIMIT 1', [order.id])
  const amount = req.body?.amount ? money(req.body.amount) : Number(order.total)
  const refund = await one(
    `INSERT INTO refunds (order_id, payment_id, amount, reason, status) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [order.id, payment?.id ?? null, amount, String(req.body?.reason || '').slice(0, 500) || null, isAdmin ? 'approved' : 'pending']
  )
  if (isAdmin) {
    if (payment) await query(`UPDATE payments SET status = 'refunded' WHERE id = $1`, [payment.id])
    await query(`UPDATE orders SET status = 'refunded', payment_status = 'refunded', updated_at = now() WHERE id = $1`, [order.id])
    await query(`INSERT INTO payment_events (payment_id, event_type, payload) VALUES ($1,'refund',$2)`,
      [payment?.id ?? null, JSON.stringify({ refund_id: refund.id, amount })])
  }
  await notify(order.customer_id, 'refund.created', 'An buɗe mayar da kuɗi', order.code, `/orders/${order.id}`)
  await audit(req.user.id, 'refund.create', 'order', order.id, { amount, status: refund.status })
  res.status(201).json({ refund })
}))

router.get('/orders/:id/payment-events', requireAuth, wrap(async (req, res) => {
  const order = await orderForPayment(int(req.params.id))
  if (!order) return notFound(res, 'order_not_found')
  if (order.customer_id !== req.user.id && order.owner_id !== req.user.id && !['admin', 'support'].includes(req.user.role)) {
    return forbidden(res)
  }
  const items = await many(
    `SELECT e.* FROM payment_events e JOIN payments p ON p.id = e.payment_id WHERE p.order_id = $1 ORDER BY e.created_at DESC`,
    [order.id]
  )
  res.json({ items })
}))

export default router
