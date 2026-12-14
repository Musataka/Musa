import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { ProductCard } from '../components/cards.jsx'
import { Badge, Icon, Skeleton } from '../components/ui.jsx'
import { STATUS_KEY, STATUS_TONE } from './Orders.jsx'

export default function Dashboard() {
  const { t, locale } = useI18n()
  const { user, store, partner, cartCount, location, settings } = useSession()
  const [orders, setOrders] = useState(null)
  const [suggested, setSuggested] = useState([])

  useEffect(() => {
    get('/orders').then((data) => setOrders(data.items)).catch(() => setOrders([]))
    get(`/home${location?.city_id ? `?city_id=${location.city_id}` : ''}`)
      .then((data) => setSuggested(data.new_products || [])).catch(() => {})
  }, [location?.city_id])

  const pending = (orders || []).filter((o) => ['pending', 'accepted', 'preparing', 'in_transit'].includes(o.status))

  const actions = [
    ['/kasuwa', 'search', t('dashboard.browse')],
    ['/odana', 'box', t('nav.orders')],
    ['/favorites', 'heart', t('nav.favorites')],
    ['/ayyuka', 'work', t('dashboard.find_jobs')]
  ]
  if (user?.role === 'seller' || store) actions.unshift(['/seller', 'store', t('dashboard.my_store')])
  if (user?.role === 'delivery' || partner) actions.unshift(['/delivery', 'truck', t('dashboard.my_deliveries')])
  if (['admin', 'support'].includes(user?.role)) actions.unshift(['/admin', 'chart', t('dashboard.admin_panel')])

  return (
    <div className="container page">
      <div className="card card-pad card-green" style={{ overflow: 'hidden', position: 'relative' }}>
        <div className="section-eyebrow" style={{ color: 'var(--gold)' }}>{t('nav.dashboard')}</div>
        <h1 style={{ color: '#fff', fontSize: 'clamp(1.5rem, 3.6vw, 2.2rem)' }}>
          {t('dashboard.greeting', { name: (user?.full_name || '').split(' ')[0] })}
        </h1>
        <p className="small mt-1" style={{ color: 'rgba(255,255,255,.8)' }}>{t('app.tagline')}</p>
        <div className="row-wrap mt-2">
          <Badge tone="gold">{t(`auth.role_${user?.role}`) || user?.role}</Badge>
          {location?.city && <Badge tone="muted"><Icon name="pin" size={11} /> {location.city}</Badge>}
          {cartCount > 0 && <Badge tone="blue"><Icon name="cart" size={11} /> {cartCount}</Badge>}
        </div>
      </div>

      <section className="section">
        <h2 className="mb-2">{t('dashboard.quick_actions')}</h2>
        <div className="stat-grid">
          {actions.map(([to, icon, label]) => (
            <Link key={to} to={to} className="stat card-hover" style={{ color: 'inherit' }}>
              <span style={{ width: 38, height: 38, borderRadius: 12, background: 'var(--sand-soft)', display: 'grid', placeItems: 'center', color: 'var(--green-700)', marginBottom: 10 }}>
                <Icon name={icon} size={19} />
              </span>
              <div className="bold small">{label}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="row-between mb-2">
          <h2>{t('dashboard.recent_orders')}</h2>
          <Link to="/odana" className="section-link">{t('common.view_all')} →</Link>
        </div>
        {!orders ? <Skeleton count={2} height={90} /> : orders.length === 0 ? (
          <div className="card card-pad">
            <p className="small muted">{t('dashboard.no_orders')}</p>
            <Link to="/kasuwa" className="btn btn-primary btn-sm mt-2">{t('cart.continue_shopping')}</Link>
          </div>
        ) : (
          <div className="stack-sm">
            {orders.slice(0, 3).map((order) => (
              <Link key={order.id} to={`/odana/${order.id}`} className="card card-hover card-pad row-between" style={{ color: 'inherit' }}>
                <div>
                  <div className="row" style={{ gap: 8 }}>
                    <strong className="small">{order.code}</strong>
                    <Badge tone={STATUS_TONE[order.status] || 'muted'}>{t(STATUS_KEY[order.status] || 'orders.status_pending')}</Badge>
                  </div>
                  <div className="tiny muted">{order.store_name} · {new Date(order.created_at).toLocaleDateString('fr-FR')}</div>
                </div>
                <div className="bold small">{new Intl.NumberFormat('fr-FR').format(order.total)} FCFA</div>
              </Link>
            ))}
          </div>
        )}
        {pending.length > 0 && (
          <div className="notice notice-info mt-2">
            <Icon name="clock" size={17} />
            <div>{t('dashboard.pending_orders')}: <strong>{pending.length}</strong></div>
          </div>
        )}
      </section>

      {suggested.length > 0 && (
        <section className="section">
          <h2 className="mb-2">{t('dashboard.suggested')}</h2>
          <div className="grid-cards">
            {suggested.slice(0, 4).map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </section>
      )}

      <section className="section">
        <div className="card card-pad row-between" style={{ flexWrap: 'wrap' }}>
          <div>
            <h3>{t('help.contact')}</h3>
            <p className="small muted mt-1">{settings.support_phone}</p>
          </div>
          <Link to="/taimako" className="btn btn-outline">{t('nav.help')}</Link>
        </div>
      </section>
    </div>
  )
}
