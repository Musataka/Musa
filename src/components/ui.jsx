import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n/index.jsx'

export const localized = (locale, ha, fr) => (locale === 'fr' ? (fr || ha) : (ha || fr))

const PATHS = {
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.35-4.35',
  cart: 'M6 6h15l-1.5 9h-12L6 6Zm0 0L5 3H2m5 18a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm11 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  home: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5',
  grid: 'M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h6v6h-6v-6Z',
  truck: 'M3 7h11v9H3V7Zm11 3h4l3 3v3h-7v-6ZM7 19a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 7 19Zm10 0a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 17 19Z',
  work: 'M4 8h16v11H4V8Zm5 0V5h6v3M4 12h16',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-4v.01M12 8a2 2 0 0 1 1 3.7c-.6.4-1 .9-1 1.6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8a8 8 0 0 1 16 0',
  heart: 'M12 20s-7-4.35-7-9.5A3.9 3.9 0 0 1 12 7a3.9 3.9 0 0 1 7 3.5C19 15.65 12 20 12 20Z',
  store: 'M4 9h16l-1 12H5L4 9Zm3 0V6a5 5 0 0 1 10 0v3',
  message: 'M4 5h16v11H9l-5 4V5Z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  star: 'm12 3 2.7 5.6 6.3.9-4.5 4.4 1 6.1-5.5-3-5.5 3 1-6.1L3 9.5l6.3-.9L12 3Z',
  check: 'm4 12 5 5L20 6',
  close: 'M6 6l12 12M18 6 6 18',
  chevron: 'm9 6 6 6-6 6',
  phone: 'M6 3h3l2 5-2 1a11 11 0 0 0 5 5l1-2 5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2Z',
  pin: 'M12 21s7-6.4 7-11a7 7 0 1 0-14 0c0 4.6 7 11 7 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v5l3 2',
  camera: 'M4 8h3l1.5-2h7L17 8h3v11H4V8Zm8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  video: 'M4 6h11v12H4V6Zm11 4 5-3v10l-5-3',
  trash: 'M4 7h16M9 7V4h6v3m-8 0 1 14h8l1-14',
  filter: 'M3 6h18M6 12h12M10 18h4',
  shield: 'M12 3 5 6v6c0 4.5 7 9 7 9s7-4.5 7-9V6l-7-3Zm-2 9 2 2 4-4',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  bell: 'M6 9a6 6 0 1 1 12 0c0 4 2 6 2 6H4s2-2 2-6Zm4 9a2 2 0 0 0 4 0',
  logout: 'M15 12H4m4-4-4 4 4 4m4-11h7v14h-7',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8-3a8 8 0 0 0-.2-1.7l2-1.5-2-3.4-2.3 1a8 8 0 0 0-2.9-1.7L14 2h-4l-.5 2.4A8 8 0 0 0 6.6 6L4.3 5 2.3 8.4l2 1.5a8 8 0 0 0 0 3.4l-2 1.5 2 3.4 2.3-1a8 8 0 0 0 2.9 1.7L10 22h4l.5-2.4a8 8 0 0 0 2.9-1.7l2.3 1 2-3.4-2-1.5A8 8 0 0 0 20 12Z',
  chart: 'M4 20V10m5 10V4m5 16v-7m5 7V8',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9a6 6 0 0 1 12 0m1-15a3 3 0 0 1 0 6m2 9a5 5 0 0 0-3-4.6',
  box: 'M3 8l9-4 9 4v9l-9 4-9-4V8Zm0 0 9 4 9-4M12 12v9',
  money: 'M3 7h18v10H3V7Zm9 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  flag: 'M5 21V4m0 0 7 2 7-2v9l-7 2-7-2',
  edit: 'M4 20h4l10-10-4-4L4 16v4Zm10-14 4 4',
  copy: 'M9 9h11v11H9V9ZM5 15H4V4h11v1',
  upload: 'M12 16V4m0 0L8 8m4-4 4 4M4 16v4h16v-4',
  download: 'M12 4v12m0 0 4-4m-4 4-4-4M4 20h16',
  eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  spark: 'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
  bike: 'M5 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm14 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-14-3 4-7h4l4 7M9 9h5',
  whatsapp: 'M4 20l1.2-4A8 8 0 1 1 12 20a8 8 0 0 1-3.6-.8L4 20Zm5-9c0 3 3 5 5 5 1 0 1.5-.6 1.5-1.2l-1.8-1-1 1c-1-.4-2-1.4-2.4-2.4l1-1-1-1.8C9.5 9.6 9 10 9 11Z'
}

export function Icon({ name, size = 20, stroke = 1.8, className = '', filled = false }) {
  const path = PATHS[name] || PATHS.grid
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
      className={className} aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  )
}

export function Stars({ value = 0, size = 14 }) {
  const rounded = Math.round(Number(value) * 2) / 2
  return (
    <span className="stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" size={size} filled={i <= rounded}
          className={i <= rounded ? '' : 'off'} stroke={1.2} />
      ))}
    </span>
  )
}

export function Rating({ value, count, size = 14 }) {
  if (!Number(value)) return <span className="rating muted tiny">—</span>
  return (
    <span className="rating">
      <Icon name="star" size={size} filled stroke={0} />
      {Number(value).toFixed(1)}
      {count !== undefined && <span className="muted" style={{ fontWeight: 500 }}>({count})</span>}
    </span>
  )
}

export function Badge({ children, tone = 'muted', dot = false, className = '' }) {
  return <span className={`badge badge-${tone}${dot ? ' badge-dot' : ''} ${className}`}>{children}</span>
}

export function Field({ label, hint, error, required, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      {label && <span className="label">{label}{required && ' *'}</span>}
      {children}
      {hint && !error && <span className="help">{hint}</span>}
      {error && <span className="error-text">{error}</span>}
    </label>
  )
}

export function Input(props) {
  return <input {...props} className={`input ${props.className || ''}`} />
}

export function Select({ children, ...props }) {
  return <select {...props} className={`select ${props.className || ''}`}>{children}</select>
}

export function Textarea(props) {
  return <textarea {...props} className={`textarea ${props.className || ''}`} />
}

export function Empty({ icon = 'box', title, body, action }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name={icon} size={26} /></div>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Skeleton({ height = 240, count = 1, className = '' }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`skeleton ${className}`} style={{ height, borderRadius: 18 }} />
      ))}
    </>
  )
}

export function Loading({ label }) {
  const { t } = useI18n()
  return (
    <div className="loading-screen">
      <div className="stack-sm" style={{ alignItems: 'center' }}>
        <div className="spinner" />
        <span className="small muted">{label || t('common.loading')}</span>
      </div>
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="close">
            <Icon name="close" />
          </button>
        </div>
        {children}
        {footer && <div className="row mt-2" style={{ justifyContent: 'flex-end' }}>{footer}</div>}
      </div>
    </div>
  )
}

export function Tabs({ items, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => (
        <button key={item.id} type="button" role="tab" aria-selected={value === item.id}
          className={`tab ${value === item.id ? 'active' : ''}`} onClick={() => onChange(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
  )
}

export function Pager({ page, total, perPage, onChange }) {
  const { t } = useI18n()
  const pages = Math.max(1, Math.ceil((total || 0) / (perPage || 12)))
  if (pages <= 1) return null
  return (
    <div className="row-between mt-3">
      <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        {t('common.prev')}
      </button>
      <span className="small muted">{page} / {pages}</span>
      <button className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        {t('common.next')}
      </button>
    </div>
  )
}

export function ErrorNote({ code }) {
  const { t } = useI18n()
  if (!code) return null
  const key = `errors.${code}`
  const text = t(key)
  return <div className="notice notice-danger">{text === key ? t('errors.request_failed') : text}</div>
}

export function Notice({ tone = 'info', icon = 'shield', children }) {
  return (
    <div className={`notice notice-${tone}`}>
      <Icon name={icon} size={18} />
      <div className="grow">{children}</div>
    </div>
  )
}

export function SectionHead({ eyebrow, title, link, linkLabel, action }) {
  const { t } = useI18n()
  return (
    <div className="section-head">
      <div>
        {eyebrow && <div className="section-eyebrow">{eyebrow}</div>}
        <h2 className="section-title">{title}</h2>
      </div>
      {link && <Link className="section-link" to={link}>{linkLabel || t('common.view_all')} →</Link>}
      {action}
    </div>
  )
}

export function Price({ value, currency = 'XOF', old }) {
  const amount = Number(value || 0)
  const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount)
  return (
    <span className="p-price">
      {formatted} <small>{currency === 'XOF' ? 'FCFA' : currency}</small>
      {old ? <small style={{ textDecoration: 'line-through', marginLeft: 6 }}>{new Intl.NumberFormat('fr-FR').format(old)}</small> : null}
    </span>
  )
}

export function Spinner() {
  return <div className="spinner" />
}
