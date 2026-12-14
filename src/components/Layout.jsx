import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useI18n } from '../i18n/index.jsx'
import { useSession } from '../lib/session.jsx'
import { Icon } from './ui.jsx'

function AccountMenu() {
  const { t } = useI18n()
  const { user, store, partner, logout } = useSession()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  if (!user) {
    return (
      <Link to="/shiga" className="btn btn-gold btn-sm">
        <Icon name="user" size={16} /> {t('nav.login')}
      </Link>
    )
  }

  const links = [
    ['/dashboard', 'home', t('nav.dashboard')],
    ['/odana', 'box', t('nav.orders')],
    ['/favorites', 'heart', t('nav.favorites')],
    ['/sako', 'message', t('nav.messages')],
    ['/profile', 'user', t('nav.profile')],
    ['/saituna', 'settings', t('nav.settings')]
  ]
  if (user.role === 'seller' || store) links.splice(1, 0, ['/seller', 'store', t('nav.seller')])
  if (user.role === 'delivery' || partner) links.splice(1, 0, ['/delivery', 'truck', t('nav.delivery_partner')])
  if (['admin', 'support'].includes(user.role)) links.push(['/admin', 'chart', t('nav.admin')])

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" className="header-icon-btn" onClick={() => setOpen((v) => !v)}
        aria-expanded={open} aria-haspopup="menu" aria-label={t('nav.account')}>
        <span className="avatar" style={{ width: 28, height: 28, fontSize: '0.78rem', background: 'var(--gold)', color: 'var(--green-900)' }}>
          {(user.full_name || 'N').slice(0, 1).toUpperCase()}
        </span>
      </button>
      {open && (
        <div role="menu" style={{
          position: 'absolute', right: 0, top: 52, width: 232, background: '#fff',
          border: '1px solid var(--line)', borderRadius: 16, boxShadow: 'var(--shadow-lg)', padding: 8, zIndex: 80
        }}>
          <div style={{ padding: '8px 10px 10px', borderBottom: '1px solid var(--line)' }}>
            <div className="bold" style={{ color: 'var(--ink)' }}>{user.full_name}</div>
            <div className="tiny muted">{t(`auth.role_${user.role}`) || user.role}</div>
          </div>
          {links.map(([to, icon, label]) => (
            <Link key={to} to={to} role="menuitem" onClick={() => setOpen(false)}
              className="row" style={{ padding: '10px 10px', borderRadius: 10, color: 'var(--ink-soft)', fontWeight: 600, fontSize: '0.9rem' }}>
              <Icon name={icon} size={17} /> {label}
            </Link>
          ))}
          <button type="button" className="row" style={{
            width: '100%', padding: '10px', borderRadius: 10, border: 0, background: 'none',
            color: 'var(--danger)', fontWeight: 700, cursor: 'pointer', fontSize: '0.9rem'
          }} onClick={async () => { await logout(); setOpen(false); navigate('/') }}>
            <Icon name="logout" size={17} /> {t('nav.logout')}
          </button>
        </div>
      )}
    </div>
  )
}

export function SiteHeader() {
  const { t, locale, setLocale } = useI18n()
  const { user, cartCount, store } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const [q, setQ] = useState('')

  const submit = (e) => {
    e.preventDefault()
    navigate(`/kasuwa${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  }

  const nav = [
    ['/kasuwa', t('nav.market')],
    ['/categories', t('nav.categories')],
    ['/isarwa', t('nav.delivery')],
    ['/ayyuka', t('nav.jobs')],
    ['/taimako', t('nav.help')]
  ]

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand" aria-label="NomaLink Niger">
          <span className="brand-mark">N</span>
          <span>
            NomaLink
            <small>{t('app.brand_sub')}</small>
          </span>
        </Link>

        <nav className="header-nav" aria-label="main">
          {nav.map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              {label}
            </NavLink>
          ))}
        </nav>

        <form className="header-search" onSubmit={submit} role="search">
          <div className="hero-search" style={{ margin: 0, boxShadow: 'none', minHeight: 44, padding: '2px 4px 2px 14px' }}>
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('home.search_placeholder')}
              aria-label={t('common.search')} style={{ minHeight: 40 }} />
          </div>
        </form>

        <div className="header-actions">
          <select className="locale-select" value={locale} onChange={(e) => setLocale(e.target.value)}
            aria-label={t('common.language')}>
            <option value="ha">HA</option>
            <option value="fr">FR</option>
          </select>

          {(!user || user.role === 'customer') && (
            <Link to="/shiga?role=seller" className="btn btn-gold btn-sm hide-narrow">
              {t('nav.open_store')}
            </Link>
          )}
          {(user?.role === 'seller' || store) && (
            <Link to="/seller" className="btn btn-gold btn-sm hide-narrow">{t('nav.seller')}</Link>
          )}

          <Link to="/cart" className="header-icon-btn" aria-label={t('nav.cart')}>
            <Icon name="cart" />
            {cartCount > 0 && <span className="header-count">{cartCount}</span>}
          </Link>
          <AccountMenu />
        </div>
      </div>
      {location.pathname !== '/' && (
        <span className="sr-only">{location.pathname}</span>
      )}
    </header>
  )
}

export function BottomNav() {
  const { t } = useI18n()
  const { user } = useSession()
  const items = [
    ['/', 'home', t('nav.home'), true],
    ['/kasuwa', 'search', t('nav.market')],
    ['/cart', 'cart', t('nav.cart')],
    [user ? '/sako' : '/shiga', 'message', t('nav.messages')],
    [user ? '/dashboard' : '/shiga', 'user', user ? t('nav.dashboard') : t('nav.login')]
  ]
  return (
    <nav className="bottom-nav" aria-label="mobile">
      {items.map(([to, icon, label, exact]) => (
        <NavLink key={to + label} to={to} end={exact}
          className={({ isActive }) => `bn-item ${isActive ? 'active' : ''}`}>
          <Icon name={icon} size={21} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

export function SiteFooter() {
  const { t } = useI18n()
  const { settings } = useSession()
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="brand" style={{ marginBottom: 12 }}>
              <span className="brand-mark">N</span>
              <span>NomaLink<small>{t('app.brand_sub')}</small></span>
            </div>
            <p className="small" style={{ maxWidth: 280 }}>{t('app.tagline')}</p>
          </div>
          <div>
            <h4>{t('nav.market')}</h4>
            <div className="stack-sm">
              <Link to="/kasuwa">{t('market.tab_products')}</Link>
              <Link to="/kasuwa?tab=stores">{t('market.tab_stores')}</Link>
              <Link to="/kasuwa?tab=services">{t('market.tab_services')}</Link>
              <Link to="/ayyuka">{t('nav.jobs')}</Link>
            </div>
          </div>
          <div>
            <h4>{t('nav.help')}</h4>
            <div className="stack-sm">
              <Link to="/taimako">{t('help.faq')}</Link>
              <Link to="/taimako/sharudda">{t('help.terms')}</Link>
              <Link to="/taimako/sirri">{t('help.privacy')}</Link>
              <Link to="/taimako/mayarwa">{t('help.refund_policy')}</Link>
            </div>
          </div>
          <div>
            <h4>{t('help.contact')}</h4>
            <div className="stack-sm">
              <a href={`tel:${settings.support_phone || ''}`}>{settings.support_phone || '+227'}</a>
              <a href={`https://wa.me/${String(settings.support_whatsapp || '').replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp</a>
              <Link to="/isarwa">{t('delivery.become_partner')}</Link>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} NomaLink Niger</span>
          <span>{t('app.tagline')}</span>
        </div>
      </div>
    </footer>
  )
}

export function Toast() {
  const { toast } = useSession()
  if (!toast) return null
  return <div className={`toast ${toast.tone === 'error' ? 'error' : ''}`} role="status">{toast.message}</div>
}

export function Layout({ children }) {
  return (
    <>
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
      <BottomNav />
      <Toast />
    </>
  )
}
