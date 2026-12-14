import { Router } from 'express'
import { many, one, query } from '../db.js'
import {
  attachUser, audit, createSession, destroySession, hashPassword, isEmail, isPhone,
  notify, publicUser, rateLimit, requireAuth, verifyPassword
} from '../auth.js'
import { badRequest, wrap } from '../util.js'

const router = Router()
const normalizePhone = (p) => String(p || '').replace(/[\s()-]/g, '')

async function sessionPayload(userId) {
  const user = await one('SELECT * FROM users WHERE id = $1', [userId])
  const store = await one('SELECT id, name, slug, status, verification_status FROM stores WHERE owner_id = $1 AND deleted_at IS NULL LIMIT 1', [userId])
  const partner = await one('SELECT id, vehicle_type, city_id, zone, is_available, verification_status FROM delivery_partners WHERE user_id = $1', [userId])
  const cart = await one(
    `SELECT coalesce(sum(ci.quantity),0)::int AS count FROM carts c
       LEFT JOIN cart_items ci ON ci.cart_id = c.id WHERE c.user_id = $1`,
    [userId]
  )
  return { user: publicUser(user), store, partner, cart_count: cart?.count ?? 0 }
}

router.post('/register', rateLimit({ windowMs: 60000, max: 12 }), wrap(async (req, res) => {
  const { full_name, email, phone, password, role = 'customer', locale = 'ha', city_id, neighborhood_id } = req.body || {}
  if (!full_name || String(full_name).trim().length < 2) return badRequest(res, 'name_required')
  if (!password || String(password).length < 8) return badRequest(res, 'password_too_short')
  if (!['customer', 'seller', 'delivery'].includes(role)) return badRequest(res, 'invalid_role')

  const cleanEmail = email ? String(email).trim().toLowerCase() : null
  const cleanPhone = phone ? normalizePhone(phone) : null
  if (!cleanEmail && !cleanPhone) return badRequest(res, 'email_or_phone_required')
  if (cleanEmail && !isEmail(cleanEmail)) return badRequest(res, 'invalid_email')
  if (cleanPhone && !isPhone(cleanPhone)) return badRequest(res, 'invalid_phone')

  if (cleanEmail) {
    const dup = await one('SELECT id FROM users WHERE lower(email) = $1', [cleanEmail])
    if (dup) return badRequest(res, 'email_taken')
  }
  if (cleanPhone) {
    const dup = await one('SELECT id FROM users WHERE phone = $1', [cleanPhone])
    if (dup) return badRequest(res, 'phone_taken')
  }

  const country = await one('SELECT id FROM countries WHERE is_active = true ORDER BY id LIMIT 1')
  const user = await one(
    `INSERT INTO users (full_name, email, phone, password_hash, role, locale, country_id, city_id, neighborhood_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [String(full_name).trim(), cleanEmail, cleanPhone, await hashPassword(String(password)), role,
      locale === 'fr' ? 'fr' : 'ha', country?.id ?? null, city_id || null, neighborhood_id || null]
  )

  if (role === 'delivery') {
    await query(
      `INSERT INTO delivery_partners (user_id, city_id, is_available) VALUES ($1,$2,false)`,
      [user.id, city_id || null]
    )
  }

  await createSession(res, user.id, req.headers['user-agent'])
  await audit(user.id, 'user.register', 'user', user.id, { role })
  await notify(user.id, 'welcome', 'Barka da zuwa NomaLink', 'Kasuwancinka. Ayyukanka. Kusa da kowa.', '/dashboard')
  res.status(201).json(await sessionPayload(user.id))
}))

router.post('/login', rateLimit({ windowMs: 60000, max: 20 }), wrap(async (req, res) => {
  const { identifier, password } = req.body || {}
  if (!identifier || !password) return badRequest(res, 'credentials_required')
  const id = String(identifier).trim()
  const user = await one(
    `SELECT * FROM users
      WHERE (lower(email) = lower($1) OR phone = $2)
        AND deleted_at IS NULL`,
    [id, normalizePhone(id)]
  )
  if (!user) return res.status(401).json({ error: 'invalid_credentials' })
  if (user.status !== 'active') return res.status(403).json({ error: 'account_suspended' })
  const ok = await verifyPassword(String(password), user.password_hash)
  if (!ok) return res.status(401).json({ error: 'invalid_credentials' })

  await query('UPDATE users SET last_login_at = now() WHERE id = $1', [user.id])
  await createSession(res, user.id, req.headers['user-agent'])
  await audit(user.id, 'user.login', 'user', user.id)
  res.json(await sessionPayload(user.id))
}))

router.post('/logout', wrap(async (req, res) => {
  await destroySession(req, res)
  res.json({ ok: true })
}))

router.get('/me', attachUser, wrap(async (req, res) => {
  if (!req.user) return res.json({ user: null, store: null, partner: null, cart_count: 0 })
  res.json(await sessionPayload(req.user.id))
}))

router.patch('/me', requireAuth, wrap(async (req, res) => {
  const allowed = ['full_name', 'email', 'phone', 'locale', 'city_id', 'neighborhood_id', 'avatar_url']
  const fields = []
  const values = []
  let i = 1
  for (const key of allowed) {
    if (req.body?.[key] === undefined) continue
    fields.push(`${key} = $${i++}`)
    values.push(key === 'phone' ? normalizePhone(req.body[key]) : req.body[key])
  }
  if (!fields.length) return badRequest(res, 'nothing_to_update')
  values.push(req.user.id)
  await query(`UPDATE users SET ${fields.join(', ')} WHERE id = $${i}`, values)
  await audit(req.user.id, 'user.update_profile', 'user', req.user.id)
  res.json(await sessionPayload(req.user.id))
}))

router.post('/me/password', requireAuth, wrap(async (req, res) => {
  const { current_password, new_password } = req.body || {}
  if (!new_password || String(new_password).length < 8) return badRequest(res, 'password_too_short')
  const row = await one('SELECT password_hash FROM users WHERE id = $1', [req.user.id])
  if (!(await verifyPassword(String(current_password || ''), row.password_hash))) {
    return badRequest(res, 'wrong_password')
  }
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [await hashPassword(String(new_password)), req.user.id])
  await query('DELETE FROM sessions WHERE user_id = $1', [req.user.id])
  await createSession(res, req.user.id, req.headers['user-agent'])
  await audit(req.user.id, 'user.change_password', 'user', req.user.id)
  res.json({ ok: true })
}))

router.delete('/me', requireAuth, wrap(async (req, res) => {
  await query(
    `UPDATE users SET status = 'deleted', deleted_at = now(), email = NULL, phone = NULL WHERE id = $1`,
    [req.user.id]
  )
  await query('DELETE FROM sessions WHERE user_id = $1', [req.user.id])
  await audit(req.user.id, 'user.delete_account', 'user', req.user.id)
  res.clearCookie('nl_session', { path: '/' })
  res.json({ ok: true })
}))

router.get('/notifications', requireAuth, wrap(async (req, res) => {
  const rows = await many(
    'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 40',
    [req.user.id]
  )
  res.json({ items: rows })
}))

router.post('/notifications/read', requireAuth, wrap(async (req, res) => {
  await query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [req.user.id])
  res.json({ ok: true })
}))

export default router
