export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

export const num = (v) => (v === null || v === undefined ? null : Number(v))

export const int = (v, fallback = null) => {
  const n = Number.parseInt(v, 10)
  return Number.isFinite(n) ? n : fallback
}

export const money = (v) => Math.round(Number(v || 0) * 100) / 100

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 60)
}

export function pageParams(req, defaultPer = 12, maxPer = 48) {
  const page = Math.max(1, int(req.query.page, 1))
  const perPage = Math.min(maxPer, Math.max(1, int(req.query.per_page, defaultPer)))
  return { page, perPage, offset: (page - 1) * perPage }
}

export const badRequest = (res, error, extra = {}) => res.status(400).json({ error, ...extra })
export const notFound = (res, error = 'not_found') => res.status(404).json({ error })
export const forbidden = (res, error = 'forbidden') => res.status(403).json({ error })

export const localeField = (row, base, locale) => {
  if (locale === 'fr' && row[`${base}_fr`]) return row[`${base}_fr`]
  return row[base]
}
