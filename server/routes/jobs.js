import { Router } from 'express'
import { many, one, query } from '../db.js'
import { audit, requireAuth, requireRole } from '../auth.js'
import { badRequest, int, notFound, num, pageParams, wrap } from '../util.js'

const router = Router()

router.get('/jobs', wrap(async (req, res) => {
  const { page, perPage, offset } = pageParams(req, 12)
  const where = [`j.status = 'published'`, 'j.deleted_at IS NULL', '(j.deadline IS NULL OR j.deadline > now())']
  const params = []
  if (req.query.q) {
    params.push(`%${req.query.q}%`)
    where.push(`(j.title ILIKE $${params.length} OR j.title_fr ILIKE $${params.length} OR j.description ILIKE $${params.length})`)
  }
  if (req.query.city_id) {
    params.push(int(req.query.city_id))
    where.push(`j.city_id = $${params.length}`)
  }
  if (req.query.category) {
    params.push(String(req.query.category))
    where.push(`cat.slug = $${params.length}`)
  }
  if (req.query.type) {
    params.push(String(req.query.type))
    where.push(`j.employment_type = $${params.length}`)
  }
  if (req.query.verified === '1') where.push(`j.verification_status = 'verified'`)

  const sql = `FROM jobs j LEFT JOIN cities ci ON ci.id = j.city_id LEFT JOIN neighborhoods nb ON nb.id = j.neighborhood_id
               LEFT JOIN categories cat ON cat.id = j.category_id WHERE ${where.join(' AND ')}`
  const [total, items] = await Promise.all([
    one(`SELECT count(*)::int AS n ${sql}`, params),
    many(
      `SELECT j.id, j.title, j.title_fr, j.description, j.pay_min, j.pay_max, j.pay_period, j.employment_type,
              j.skills, j.contact_method, j.verification_status, j.deadline, j.created_at,
              ci.name AS city_name, nb.name AS area_name, cat.name_ha AS category_ha, cat.name_fr AS category_fr, cat.slug AS category_slug
       ${sql} ORDER BY j.verification_status DESC, j.created_at DESC LIMIT ${perPage} OFFSET ${offset}`,
      params
    )
  ])
  res.json({ items, total: total.n, page, per_page: perPage })
}))

router.get('/jobs/:id', wrap(async (req, res) => {
  const job = await one(
    `SELECT j.*, ci.name AS city_name, nb.name AS area_name, cat.name_ha AS category_ha, cat.name_fr AS category_fr,
            u.full_name AS poster_name
       FROM jobs j LEFT JOIN cities ci ON ci.id = j.city_id LEFT JOIN neighborhoods nb ON nb.id = j.neighborhood_id
       LEFT JOIN categories cat ON cat.id = j.category_id LEFT JOIN users u ON u.id = j.posted_by
      WHERE j.id = $1 AND j.deleted_at IS NULL`,
    [int(req.params.id)]
  )
  if (!job) return notFound(res, 'job_not_found')
  const applied = req.user
    ? await one('SELECT 1 FROM job_applications WHERE job_id = $1 AND user_id = $2', [job.id, req.user.id])
    : null
  res.json({ ...job, applied: Boolean(applied) })
}))

router.post('/jobs', requireAuth, requireRole('seller', 'admin', 'support', 'customer'), wrap(async (req, res) => {
  const b = req.body || {}
  if (!b.title || String(b.title).trim().length < 3) return badRequest(res, 'title_required')
  if (!b.city_id) return badRequest(res, 'city_required')
  const job = await one(
    `INSERT INTO jobs (posted_by, title, title_fr, description, category_id, city_id, neighborhood_id, pay_min, pay_max,
                       pay_period, employment_type, skills, contact_method, contact_value, deadline)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [req.user.id, String(b.title).trim(), b.title_fr || null, b.description || null, int(b.category_id), int(b.city_id),
      int(b.neighborhood_id), b.pay_min ? num(b.pay_min) : null, b.pay_max ? num(b.pay_max) : null,
      b.pay_period || 'month', b.employment_type || 'full_time',
      Array.isArray(b.skills) ? b.skills.map((s) => String(s).slice(0, 40)).slice(0, 10) : [],
      b.contact_method || 'phone', b.contact_value || null, b.deadline || null]
  )
  await audit(req.user.id, 'job.create', 'job', job.id)
  res.status(201).json({ job })
}))

router.post('/jobs/:id/apply', requireAuth, wrap(async (req, res) => {
  const job = await one(`SELECT * FROM jobs WHERE id = $1 AND status = 'published' AND deleted_at IS NULL`, [int(req.params.id)])
  if (!job) return notFound(res, 'job_not_found')
  if (job.posted_by === req.user.id) return badRequest(res, 'cannot_apply_own_job')
  const existing = await one('SELECT id FROM job_applications WHERE job_id = $1 AND user_id = $2', [job.id, req.user.id])
  if (existing) return badRequest(res, 'already_applied')
  const application = await one(
    `INSERT INTO job_applications (job_id, user_id, message) VALUES ($1,$2,$3) RETURNING *`,
    [job.id, req.user.id, String(req.body?.message || '').slice(0, 1500) || null]
  )
  if (job.posted_by) {
    await query(
      `INSERT INTO notifications (user_id, type, title, body, link)
       VALUES ($1,'job.application','Sabuwar nema',$2,'/ayyuka')`,
      [job.posted_by, `${req.user.full_name} ya nemi ${job.title}`]
    )
  }
  res.status(201).json({ application })
}))

router.post('/jobs/:id/report', requireAuth, wrap(async (req, res) => {
  const job = await one('SELECT id FROM jobs WHERE id = $1', [int(req.params.id)])
  if (!job) return notFound(res, 'job_not_found')
  const report = await one(
    `INSERT INTO reports (reporter_id, target_type, target_id, reason, details) VALUES ($1,'job',$2,$3,$4) RETURNING *`,
    [req.user.id, job.id, String(req.body?.reason || 'suspicious').slice(0, 120), String(req.body?.details || '').slice(0, 2000)]
  )
  res.status(201).json({ report })
}))

router.get('/jobs/:id/applications', requireAuth, wrap(async (req, res) => {
  const job = await one('SELECT * FROM jobs WHERE id = $1', [int(req.params.id)])
  if (!job) return notFound(res, 'job_not_found')
  if (job.posted_by !== req.user.id && !['admin', 'support'].includes(req.user.role)) {
    return res.status(403).json({ error: 'forbidden' })
  }
  const items = await many(
    `SELECT a.*, u.full_name, u.phone, u.email FROM job_applications a JOIN users u ON u.id = a.user_id
      WHERE a.job_id = $1 ORDER BY a.created_at DESC`,
    [job.id]
  )
  res.json({ items })
}))

export default router
