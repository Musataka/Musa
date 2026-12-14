import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import multer from 'multer'

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve('uploads')
fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
const VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime'])

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().slice(0, 6) || ''
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`)
  }
})

export const uploadMedia = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024, files: 6 },
  fileFilter: (req, file, cb) => {
    if (IMAGE_TYPES.has(file.mimetype) || VIDEO_TYPES.has(file.mimetype)) return cb(null, true)
    cb(new Error('unsupported_file_type'))
  }
}).array('files', 6)

export const uploadOne = multer({
  storage,
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (IMAGE_TYPES.has(file.mimetype) || file.mimetype === 'application/pdf') return cb(null, true)
    cb(new Error('unsupported_file_type'))
  }
}).single('file')

export const publicUrl = (file) => `/uploads/${file.filename}`
export const mediaType = (mime) => (mime.startsWith('video/') ? 'video' : 'image')
