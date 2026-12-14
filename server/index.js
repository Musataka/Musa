import http from 'node:http'
import path from 'node:path'
import express from 'express'
import cookieParser from 'cookie-parser'
import { attachUser } from './auth.js'
import { UPLOAD_DIR } from './upload.js'
import metaRoutes from './routes/meta.js'
import authRoutes from './routes/auth.js'
import catalogRoutes from './routes/catalog.js'
import sellerRoutes from './routes/seller.js'
import orderRoutes from './routes/orders.js'
import deliveryRoutes from './routes/delivery.js'
import jobRoutes from './routes/jobs.js'
import paymentRoutes from './routes/payments.js'
import adminRoutes from './routes/admin.js'

const PORT = Number(process.env.PORT || 3000)
const HOST = process.env.HOST || '0.0.0.0'
const app = express()

app.set('trust proxy', true)
app.disable('x-powered-by')
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'nomalink', time: new Date().toISOString() }))

// Generative, offline-safe artwork used for seeded store covers and product cards.
const PALETTES = [
  ['#0B3D2E', '#175E45', '#E4A11B'],
  ['#123F55', '#1B6CA8', '#E8D9C0'],
  ['#6B3A1B', '#C4762F', '#FAF7F0'],
  ['#0B3D2E', '#1B6CA8', '#E4A11B'],
  ['#3E2C1C', '#8A6440', '#F2C14E'],
  ['#0F5C43', '#2E8B63', '#F2C14E']
]

function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function rng(seed) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

app.get('/api/art/:seed', (req, res) => {
  const seed = String(req.params.seed).replace(/\.svg$/, '')
  const w = Math.min(1600, Math.max(80, Number(req.query.w) || 800))
  const h = Math.min(1600, Math.max(80, Number(req.query.h) || 800))
  const mono = typeof req.query.mono === 'string' ? req.query.mono.slice(0, 3) : ''
  const p = PALETTES[hash(seed) % PALETTES.length]
  const rand = rng(hash(seed + 'x'))
  const shapes = []
  for (let i = 0; i < 4; i++) {
    const cx = Math.round(rand() * w)
    const cy = Math.round(rand() * h)
    const r = Math.round((0.18 + rand() * 0.4) * Math.max(w, h))
    const fill = i % 2 === 0 ? p[2] : '#ffffff'
    shapes.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" opacity="${(0.06 + rand() * 0.1).toFixed(2)}"/>`)
  }
  const angle = Math.round(rand() * 40) - 20
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1" gradientTransform="rotate(${angle} .5 .5)">
<stop offset="0%" stop-color="${p[0]}"/><stop offset="100%" stop-color="${p[1]}"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>
${shapes.join('')}
<path d="M0 ${h} Q ${w * 0.35} ${h * 0.72} ${w} ${h * 0.94} L ${w} ${h} Z" fill="#000" opacity="0.10"/>
${mono ? `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-family="Georgia, serif" font-weight="700" font-size="${Math.round(Math.min(w, h) * 0.34)}" fill="#FAF7F0" letter-spacing="2">${mono.replace(/[<>&]/g, '')}</text>` : ''}
</svg>`
  res.set('Content-Type', 'image/svg+xml; charset=utf-8')
  res.set('Cache-Control', 'public, max-age=31536000, immutable')
  res.send(svg)
})

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', index: false }))
app.use(attachUser)

app.use('/api', metaRoutes)
app.use('/api/auth', authRoutes)
app.use('/api', catalogRoutes)
app.use('/api/seller', sellerRoutes)
app.use('/api', orderRoutes)
app.use('/api/delivery', deliveryRoutes)
app.use('/api', jobRoutes)
app.use('/api', paymentRoutes)
app.use('/api/admin', adminRoutes)

app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', path: req.path }))

app.use((err, req, res, next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'file_too_large' })
  if (err?.message === 'unsupported_file_type') return res.status(415).json({ error: 'unsupported_file_type' })
  console.error('[api]', req.method, req.originalUrl, err)
  res.status(500).json({ error: 'server_error' })
})

const server = http.createServer(app)

if (process.env.NODE_ENV !== 'production') {
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: { middlewareMode: true, hmr: { server } },
    appType: 'spa'
  })
  app.use(vite.middlewares)
} else {
  const dist = path.resolve('dist')
  app.use(express.static(dist, { index: false }))
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')))
}

server.listen(PORT, HOST, () => {
  console.log(`[nomalink] listening on http://${HOST}:${PORT}`)
})
