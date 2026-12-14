import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { one, query } from './db.js'

export const SESSION_COOKIE = 'nl_session'
const SESSION_DAYS = 14

export const hashPassword = (plain) => bcrypt.hash(plain, 10)
export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash)

export function publicUser(row) {
  if (!row) return null
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    locale: row.locale,
    country_id: row.country_id,
    city_id: row.city_id,
    neighborhood_id: row.neighborhood_id,
    avatar_url: row.avatar_url,
    status: row.status,
    phone_verified: row.phone_verified,
    created_at: row.created_at
  }
}

export async function createSession(res, userId, userAgent) {
  const id = crypto.randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5)
  await query(
    'INSERT INTO sessions (id, user_id, user_agent, expires_at) VALUES ($1,$2,$3,$4)',
    [id, userId, (userAgent || '').slice(0, 200), expires]
  )
  res.cookie(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_DAYS * 864e5,
    path: '/'
  })
  return id
}

export async function destroySession(req, res) {
  const sid = req.cookies?.[SESSION_COOKIE]
  if (sid) await query('DELETE FROM sessions WHERE id = $1', [sid])
  res.clearCookie(SESSION_COOKIE, { path: '/' })
}

/** Loads the signed-in user (if any) onto req.user for every request. */
export async function attachUser(req, res, next) {
  try {
    const sid = req.cookies?.[SESSION_COOKIE]
    if (!sid) return next()
    const row = await one(
      `SELECT u.* FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.id = $1 AND s.expires_at > now() AND u.status = 'active'`,
      [sid]
    )
    if (row) req.user = publicUser(row)
    next()
  } catch (err) {
    next(err)
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'auth_required' })
  next()
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'auth_required' })
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'forbidden' })
  next()
}

export const requireAdmin = requireRole('admin', 'support')

/** Small in-memory rate limiter — enough for a single-node deployment. */
const buckets = new Map()
export function rateLimit({ windowMs = 60000, max = 30 } = {}) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`
    const now = Date.now()
    const hit = buckets.get(key)
    if (!hit || now - hit.start > windowMs) {
      buckets.set(key, { start: now, count: 1 })
      return next()
    }
    hit.count += 1
    if (hit.count > max) {
      return res.status(429).json({ error: 'rate_limited', retry_after: Math.ceil((hit.start + windowMs - now) / 1000) })
    }
    next()
  }
}

export async function audit(actorId, action, entityType, entityId, meta) {
  await query(
    'INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, meta) VALUES ($1,$2,$3,$4,$5)',
    [actorId ?? null, action, entityType ?? null, entityId ?? null, meta ? JSON.stringify(meta) : null]
  )
}

export async function notify(userId, type, title, body, link) {
  await query(
    'INSERT INTO notifications (user_id, type, title, body, link) VALUES ($1,$2,$3,$4,$5)',
    [userId, type, title, body ?? null, link ?? null]
  )
}

export const isEmail = (v) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
export const isPhone = (v) => typeof v === 'string' && /^\+?[0-9\s-]{7,20}$/.test(v.trim())
