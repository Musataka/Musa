import { useEffect, useState } from 'react'
import { get, patch, post, put } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Badge, Empty, ErrorNote, Field, Icon, Loading, Notice, Select } from '../components/ui.jsx'
import { STATUS_KEY, STATUS_TONE } from './Orders.jsx'

function useResource(path) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const load = () => get(path).then((res) => { setData(res); setError('') }).catch((err) => setError(err.code || 'request_failed'))
  useEffect(() => { load() }, [path])
  return { data, error, reload: load, setData }
}

const fmt = (value) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(value || 0))

function Stat({ value, label, accent }) {
  return (
    <div className={`stat ${accent ? 'stat-accent' : ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

function Overview() {
  const { t } = useI18n()
  const stats = useResource('/admin/stats')
  const analytics = useResource('/admin/analytics?days=30')

  if (!stats.data) return <Loading />
  const s = stats.data
  const max = Math.max(1, ...(analytics.data?.daily || []).map((d) => Number(d.revenue)))

  return (
    <div className="stack">
      <div className="stat-grid">
        <Stat accent value={`${fmt(s.gross_revenue)} FCFA`} label={t('admin.gross_revenue')} />
        <Stat value={`${fmt(s.net_revenue)} FCFA`} label={t('admin.net_revenue')} />
        <Stat value={`${fmt(s.commission_revenue)} FCFA`} label={t('admin.commission')} />
        <Stat value={`${fmt(s.delivery_revenue)} FCFA`} label={t('admin.delivery_revenue')} />
      </div>
      <div className="stat-grid">
        <Stat value={s.orders_total} label={t('admin.orders')} />
        <Stat value={s.orders_pending} label={t('seller.pending_orders')} />
        <Stat value={s.active_stores} label={t('admin.stores_total')} />
        <Stat value={s.customers} label={t('admin.active_customers')} />
        <Stat value={s.sellers} label={t('admin.active_sellers')} />
        <Stat value={s.partners} label={t('admin.partners')} />
        <Stat value={s.repeat_customers} label={t('admin.repeat_customers')} />
        <Stat value={s.jobs_published} label={t('admin.jobs_created')} />
      </div>

      <div className="card card-pad">
        <h3 className="mb-2">{t('admin.revenue')} — 30j</h3>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 140 }}>
          {(analytics.data?.daily || []).map((day) => (
            <div key={day.day} title={`${day.day}: ${fmt(day.revenue)} FCFA`}
              style={{
                flex: 1, minWidth: 4, borderRadius: 4, background: 'var(--green-600)',
                height: `${Math.max(3, (Number(day.revenue) / max) * 130)}px`, opacity: Number(day.revenue) ? 1 : 0.15
              }} />
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="card card-pad">
          <h4 className="mb-1">{t('admin.top_categories')}</h4>
          {(analytics.data?.top_categories || []).length === 0 && <p className="small muted">{t('admin.no_data')}</p>}
          {(analytics.data?.top_categories || []).map((row) => (
            <div key={row.name_ha} className="row-between small" style={{ padding: '6px 0', borderBottom: '1px dashed var(--line)' }}>
              <span>{row.name_ha}</span>
              <span className="bold">{fmt(row.revenue)} FCFA</span>
            </div>
          ))}
        </div>
        <div className="card card-pad">
          <h4 className="mb-1">{t('admin.active_cities')}</h4>
          {(analytics.data?.active_cities || []).map((row) => (
            <div key={row.name} className="row-between small" style={{ padding: '6px 0', borderBottom: '1px dashed var(--line)' }}>
              <span>{row.name}</span>
              <span className="bold">{row.orders} · {fmt(row.revenue)} FCFA</span>
            </div>
          ))}
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat"><div className="stat-value">{s.stores_pending}</div><div className="stat-label">{t('admin.pending_verifications')}</div></div>
        <div className="stat"><div className="stat-value">{s.partners_pending}</div><div className="stat-label">{t('admin.partners')}</div></div>
        <div className="stat"><div className="stat-value">{s.products_pending}</div><div className="stat-label">{t('admin.pending_products')}</div></div>
        <div className="stat"><div className="stat-value">{s.reports_open}</div><div className="stat-label">{t('admin.open_reports')}</div></div>
      </div>
    </div>
  )
}

function Users() {
  const { t } = useI18n()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const path = `/admin/users?q=${encodeURIComponent(q)}&role=${role}&status=${status}`
  const { data, reload } = useResource(path)

  const toggle = async (user) => {
    await patch(`/admin/users/${user.id}`, { status: user.status === 'active' ? 'suspended' : 'active' })
    reload()
  }

  return (
    <div className="stack">
      <div className="row-wrap">
        <form onSubmit={(e) => e.preventDefault()} className="row" style={{ flex: '1 1 240px' }}>
          <input className="input" placeholder={t('admin.search_users')} value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <Select value={role} onChange={(e) => setRole(e.target.value)} style={{ width: 'auto' }}>
          <option value="">{t('common.role')}</option>
          {['customer', 'seller', 'delivery', 'admin', 'support'].map((r) => <option key={r} value={r}>{r}</option>)}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto' }}>
          <option value="">{t('common.status')}</option>
          <option value="active">active</option>
          <option value="suspended">suspended</option>
          <option value="deleted">deleted</option>
        </Select>
      </div>
      {!data ? <Loading /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t('common.name')}</th><th>{t('common.role')}</th><th>{t('common.city')}</th><th>{t('common.status')}</th><th>{t('common.actions')}</th></tr></thead>
            <tbody>
              {data.items.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="bold small">{user.full_name}</div>
                    <div className="tiny muted">{user.email || user.phone}</div>
                  </td>
                  <td><Badge>{user.role}</Badge></td>
                  <td className="small">{user.city_name || '—'}</td>
                  <td><Badge tone={user.status === 'active' ? 'green' : 'danger'}>{user.status}</Badge></td>
                  <td>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => toggle(user)}>
                      {user.status === 'active' ? t('admin.suspend') : t('admin.activate')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Stores() {
  const { t } = useI18n()
  const [filter, setFilter] = useState('pending')
  const { data, reload } = useResource(`/admin/stores?verification=${filter}`)

  const verify = async (store, decision) => {
    await post(`/admin/stores/${store.id}/verify`, { decision })
    reload()
  }
  const setStatus = async (store, status) => {
    await post(`/admin/stores/${store.id}/status`, { status })
    reload()
  }
  const feature = async (store) => {
    await post(`/admin/stores/${store.id}/feature`, { days: 7 })
    reload()
  }

  return (
    <div className="stack">
      <div className="segmented" style={{ width: 'fit-content' }}>
        {[['pending', 'common.pending'], ['verified', 'common.verified'], ['rejected', 'seller.rejected_verification']].map(([value, key]) => (
          <button key={value} type="button" className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>
            {t(key)}
          </button>
        ))}
      </div>
      {!data ? <Loading /> : data.items.length === 0 ? <Empty icon="store" title={t('admin.no_pending')} /> : (
        <div className="stack-sm">
          {data.items.map((store) => (
            <div key={store.id} className="card card-pad">
              <div className="row-between" style={{ flexWrap: 'wrap' }}>
                <div className="row">
                  <img src={store.logo_url || `/api/art/store-${store.slug}.svg?mono=NL`} alt=""
                    style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'cover' }} />
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <strong className="small">{store.name}</strong>
                      <Badge tone={store.verification_status === 'verified' ? 'green' : store.verification_status === 'rejected' ? 'danger' : 'gold'}>
                        {store.verification_status}
                      </Badge>
                      {store.status === 'suspended' && <Badge tone="danger">suspended</Badge>}
                    </div>
                    <div className="tiny muted">{store.owner_name} · {store.city_name} · {store.product_count} {t('market.tab_products').toLowerCase()}</div>
                  </div>
                </div>
                <div className="row-wrap">
                  <a href={`/shago/${store.slug}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">{t('common.view')}</a>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => verify(store, 'approved')}>{t('admin.approve')}</button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => verify(store, 'rejected')}>{t('admin.reject')}</button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => feature(store)}>{t('admin.feature')}</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus(store, store.status === 'active' ? 'suspended' : 'active')}>
                    {store.status === 'active' ? t('admin.suspend') : t('admin.activate')}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Partners() {
  const { t } = useI18n()
  const { data, reload } = useResource('/admin/delivery-partners')
  const verify = async (partner, decision) => {
    await post(`/admin/delivery-partners/${partner.user_id}/verify`, { decision })
    reload()
  }
  if (!data) return <Loading />
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>{t('common.name')}</th><th>{t('delivery.vehicle')}</th><th>{t('common.city')}</th><th>{t('delivery.documents')}</th><th>{t('common.status')}</th><th>{t('common.actions')}</th></tr></thead>
        <tbody>
          {data.items.map((partner) => (
            <tr key={partner.user_id}>
              <td><div className="bold small">{partner.full_name}</div><div className="tiny muted">{partner.phone}</div></td>
              <td className="small">{partner.vehicle_type}<div className="tiny muted">{partner.vehicle_plate || '—'}</div></td>
              <td className="small">{partner.city_name || '—'}<div className="tiny muted">{partner.zone || ''}</div></td>
              <td>{partner.document_count}</td>
              <td><Badge tone={partner.verification_status === 'verified' ? 'green' : partner.verification_status === 'rejected' ? 'danger' : 'gold'}>
                {partner.verification_status}
              </Badge></td>
              <td>
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => verify(partner, 'approved')}>{t('admin.verify')}</button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => verify(partner, 'rejected')}>{t('admin.reject')}</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Products() {
  const { t } = useI18n()
  const [filter, setFilter] = useState('pending_review')
  const { data, reload } = useResource(`/admin/products?status=${filter}`)
  const moderate = async (product, decision) => {
    await post(`/admin/products/${product.id}/moderate`, { decision })
    reload()
  }
  return (
    <div className="stack">
      <div className="segmented" style={{ width: 'fit-content' }}>
        {[['pending_review', 'common.pending'], ['published', 'common.published'], ['rejected', 'seller.rejected_verification']].map(([value, key]) => (
          <button key={value} type="button" className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{t(key)}</button>
        ))}
      </div>
      {!data ? <Loading /> : data.items.length === 0 ? <Empty icon="box" title={t('admin.no_pending')} /> : (
        <div className="grid-cards">
          {data.items.map((product) => (
            <div key={product.id} className="card p-card">
              <div className="p-media"><img src={product.image || `/api/art/p${product.id}.svg`} alt="" /></div>
              <div className="p-body">
                <div className="p-title">{product.name}</div>
                <div className="tiny muted">{product.store_name}</div>
                <div className="row-between">
                  <span className="bold small">{fmt(product.price)} FCFA</span>
                  <Badge tone={product.status === 'published' ? 'green' : 'gold'}>{product.status}</Badge>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" className="btn btn-primary btn-sm grow" onClick={() => moderate(product, 'approved')}>{t('admin.approve')}</button>
                  <button type="button" className="btn btn-danger btn-sm grow" onClick={() => moderate(product, 'rejected')}>{t('admin.reject')}</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Orders() {
  const { t } = useI18n()
  const [status, setStatus] = useState('')
  const { data } = useResource(`/admin/orders?status=${status}`)
  return (
    <div className="stack">
      <div className="row-wrap">
        <Select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto' }}>
          <option value="">{t('common.status')}</option>
          {['pending', 'accepted', 'preparing', 'in_transit', 'delivered', 'cancelled', 'refunded', 'disputed'].map((s) => (
            <option key={s} value={s}>{t(STATUS_KEY[s])}</option>
          ))}
        </Select>
        <a href="/api/admin/reports/export" className="btn btn-outline btn-sm"><Icon name="download" size={15} /> {t('admin.export_csv')}</a>
      </div>
      {!data ? <Loading /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t('orders.code')}</th><th>{t('admin.customer')}</th><th>{t('admin.store')}</th><th>{t('common.total')}</th><th>{t('common.status')}</th><th>{t('admin.created')}</th></tr></thead>
            <tbody>
              {data.items.map((order) => (
                <tr key={order.id}>
                  <td className="bold small">{order.code}</td>
                  <td className="small">{order.customer_name}<div className="tiny muted">{order.city_name}</div></td>
                  <td className="small">{order.store_name}</td>
                  <td className="nowrap small">{fmt(order.total)} FCFA</td>
                  <td><Badge tone={STATUS_TONE[order.status] || 'muted'}>{t(STATUS_KEY[order.status] || 'orders.status_pending')}</Badge></td>
                  <td className="tiny muted">{new Date(order.created_at).toLocaleDateString('fr-FR')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Finance() {
  const { t } = useI18n()
  const payments = useResource('/admin/payments')
  const payouts = useResource('/admin/payouts')
  const [payout, setPayout] = useState({ store_id: '', amount: '' })

  const confirm = async (payment) => {
    await post(`/admin/payments/${payment.id}/confirm`, {})
    payments.reload()
  }
  const payOut = async (row) => {
    await post(`/admin/payouts/${row.id}/pay`, {})
    payouts.reload()
  }
  const createPayout = async (e) => {
    e.preventDefault()
    if (!payout.amount) return
    await post('/admin/payouts', { store_id: payout.store_id ? Number(payout.store_id) : null, amount: Number(payout.amount) })
    setPayout({ store_id: '', amount: '' })
    payouts.reload()
  }

  return (
    <div className="stack">
      <div className="stat-grid">
        <Stat value={`${fmt(payments.data?.collected)} FCFA`} label={t('orders.payment_paid')} accent />
        <Stat value={`${fmt(payments.data?.pending)} FCFA`} label={t('admin.pending_payments')} />
      </div>

      <div className="card card-pad">
        <h3 className="mb-2">{t('admin.payments')}</h3>
        {!payments.data ? <Loading /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t('orders.code')}</th><th>{t('admin.method')}</th><th>{t('admin.amount')}</th><th>{t('common.status')}</th><th>{t('common.actions')}</th></tr></thead>
              <tbody>
                {payments.data.items.map((payment) => (
                  <tr key={payment.id}>
                    <td className="small bold">{payment.order_code}</td>
                    <td className="small">{payment.method}<div className="tiny muted">{payment.reference || '—'}</div></td>
                    <td className="small nowrap">{fmt(payment.amount)} FCFA</td>
                    <td><Badge tone={payment.status === 'paid' ? 'green' : payment.status === 'refunded' ? 'muted' : 'gold'}>{payment.status}</Badge></td>
                    <td>
                      {payment.status === 'pending' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => confirm(payment)}>{t('admin.verify')}</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card card-pad">
        <h3 className="mb-2">{t('admin.payouts')}</h3>
        <form className="row-wrap mb-2" onSubmit={createPayout}>
          <input className="input" style={{ maxWidth: 200 }} placeholder={t('admin.store')} value={payout.store_id}
            onChange={(e) => setPayout((p) => ({ ...p, store_id: e.target.value }))} />
          <input className="input" style={{ maxWidth: 160 }} type="number" placeholder={t('admin.amount')} value={payout.amount}
            onChange={(e) => setPayout((p) => ({ ...p, amount: e.target.value }))} />
          <button type="submit" className="btn btn-outline btn-sm">{t('common.submit')}</button>
        </form>
        {!payouts.data ? <Loading /> : payouts.data.items.length === 0 ? <p className="small muted">{t('admin.no_data')}</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t('admin.store')}</th><th>{t('admin.amount')}</th><th>{t('common.status')}</th><th>{t('common.actions')}</th></tr></thead>
              <tbody>
                {payouts.data.items.map((row) => (
                  <tr key={row.id}>
                    <td className="small">{row.store_name || row.partner_name || '—'}</td>
                    <td className="small">{fmt(row.amount)} FCFA</td>
                    <td><Badge tone={row.status === 'paid' ? 'green' : 'gold'}>{row.status}</Badge></td>
                    <td>{row.status !== 'paid' && <button type="button" className="btn btn-primary btn-sm" onClick={() => payOut(row)}>{t('admin.mark_paid')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function Disputes() {
  const { t } = useI18n()
  const { data, reload } = useResource('/admin/disputes')
  const resolveReport = async (report, status) => {
    await post(`/admin/reports/${report.id}/resolve`, { status })
    reload()
  }
  const resolveOrder = async (order, outcome) => {
    await post(`/admin/orders/${order.id}/resolve-dispute`, { outcome })
    reload()
  }
  if (!data) return <Loading />
  return (
    <div className="stack">
      <div className="card card-pad">
        <h3 className="mb-2">{t('admin.disputes')}</h3>
        {data.orders.length === 0 ? <p className="small muted">{t('admin.no_pending')}</p> : (
          <div className="stack-sm">
            {data.orders.map((order) => (
              <div key={order.id} className="card card-pad card-flat">
                <div className="row-between">
                  <div>
                    <strong className="small">{order.code}</strong>
                    <div className="tiny muted">{order.customer_name} · {order.store_name} · {order.reason || ''}</div>
                  </div>
                  <span className="bold small">{fmt(order.total)} FCFA</span>
                </div>
                <div className="row-wrap mt-2">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => resolveOrder(order, 'refund')}>{t('admin.refund')}</button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => resolveOrder(order, 'delivered')}>{t('admin.resolve')}</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card card-pad">
        <h3 className="mb-2">{t('admin.reports')}</h3>
        {data.reports.length === 0 ? <p className="small muted">{t('admin.no_pending')}</p> : (
          <div className="stack-sm">
            {data.reports.map((report) => (
              <div key={report.id} className="card card-pad card-flat">
                <div className="row-between">
                  <div>
                    <strong className="small">{report.target_type} #{report.target_id}</strong>
                    <div className="tiny muted">{report.reason} · {report.reporter_name || '—'}</div>
                    {report.details && <div className="tiny muted">{report.details}</div>}
                  </div>
                  <Badge tone={report.status === 'open' ? 'gold' : 'muted'}>{report.status}</Badge>
                </div>
                <div className="row-wrap mt-2">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => resolveReport(report, 'resolved')}>{t('admin.resolve')}</button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => resolveReport(report, 'dismissed')}>{t('admin.dismiss')}</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Content() {
  const { t } = useI18n()
  const categories = useResource('/admin/categories')
  const banners = useResource('/admin/banners')
  const [category, setCategory] = useState({ name_ha: '', name_fr: '' })
  const [banner, setBanner] = useState({ title: '', subtitle: '', link: '' })

  return (
    <div className="grid-2">
      <div className="card card-pad stack-sm">
        <h3>{t('admin.categories')}</h3>
        <form className="row-wrap" onSubmit={async (e) => {
          e.preventDefault()
          if (!category.name_ha || !category.name_fr) return
          await post('/admin/categories', category)
          setCategory({ name_ha: '', name_fr: '' })
          categories.reload()
        }}>
          <input className="input" placeholder="Hausa" value={category.name_ha} onChange={(e) => setCategory((p) => ({ ...p, name_ha: e.target.value }))} style={{ maxWidth: 160 }} />
          <input className="input" placeholder="Français" value={category.name_fr} onChange={(e) => setCategory((p) => ({ ...p, name_fr: e.target.value }))} style={{ maxWidth: 160 }} />
          <button type="submit" className="btn btn-outline btn-sm">{t('admin.add_category')}</button>
        </form>
        {!categories.data ? <Loading /> : categories.data.items.map((item) => (
          <div key={item.id} className="row-between small" style={{ padding: '6px 0', borderBottom: '1px dashed var(--line)' }}>
            <span>{item.name_ha} · {item.name_fr}</span>
            <button type="button" className="btn btn-ghost btn-sm"
              onClick={async () => { await patch(`/admin/categories/${item.id}`, { is_active: !item.is_active }); categories.reload() }}>
              {item.is_active ? t('admin.suspend') : t('admin.activate')}
            </button>
          </div>
        ))}
      </div>

      <div className="card card-pad stack-sm">
        <h3>{t('admin.banners')}</h3>
        <form className="stack-sm" onSubmit={async (e) => {
          e.preventDefault()
          if (!banner.title) return
          await post('/admin/banners', banner)
          setBanner({ title: '', subtitle: '', link: '' })
          banners.reload()
        }}>
          <input className="input" placeholder={t('common.name')} value={banner.title} onChange={(e) => setBanner((p) => ({ ...p, title: e.target.value }))} />
          <input className="input" placeholder={t('common.description')} value={banner.subtitle} onChange={(e) => setBanner((p) => ({ ...p, subtitle: e.target.value }))} />
          <input className="input" placeholder="/kasuwa" value={banner.link} onChange={(e) => setBanner((p) => ({ ...p, link: e.target.value }))} />
          <button type="submit" className="btn btn-outline btn-sm">{t('admin.add_banner')}</button>
        </form>
        {!banners.data ? <Loading /> : banners.data.items.map((item) => (
          <div key={item.id} className="row-between small" style={{ padding: '6px 0', borderBottom: '1px dashed var(--line)' }}>
            <span>{item.title}</span>
            <div className="row" style={{ gap: 6 }}>
              <Badge tone={item.is_active ? 'green' : 'muted'}>{item.is_active ? 'on' : 'off'}</Badge>
              <button type="button" className="btn btn-ghost btn-sm"
                onClick={async () => { await patch(`/admin/banners/${item.id}`, { is_active: !item.is_active }); banners.reload() }}>
                {item.is_active ? t('admin.suspend') : t('admin.activate')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function SettingsPanel() {
  const { t } = useI18n()
  const { showToast } = useSession()
  const { data, reload } = useResource('/admin/settings')
  const [values, setValues] = useState({})
  const [error, setError] = useState('')

  useEffect(() => {
    if (!data) return
    const next = Object.fromEntries(data.items.map((row) => [row.key, row.value]))
    next.transfer_account = next.transfer_account || { bank_name: '', account_number: '', account_name: '' }
    setValues(next)
  }, [data])

  const setTransfer = (key, value) => setValues((prev) => ({
    ...prev,
    transfer_account: { bank_name: '', account_number: '', account_name: '', ...(prev.transfer_account || {}), [key]: value }
  }))

  if (!data) return <Loading />

  const save = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await put('/admin/settings', values)
      showToast(t('admin.settings_saved'))
      reload()
    } catch (err) {
      setError(err.code || 'request_failed')
    }
  }

  const numberKeys = ['commission_rate', 'delivery_base_fee', 'delivery_distance_fee', 'peak_fee', 'partner_share_pct',
    'seller_subscription_fee', 'featured_store_fee', 'verification_fee', 'booking_fee']

  return (
    <form className="card card-pad stack" onSubmit={save}>
      <h3>{t('admin.settings')}</h3>
      <div className="form-grid cols-2">
        {Object.entries(values).filter(([key]) => key !== 'transfer_account').map(([key, value]) => (
          <Field key={key} label={t(`admin.${key}`) === `admin.${key}` ? key.replace(/_/g, ' ') : t(`admin.${key}`)}>
            <input className="input"
              type={typeof value === 'number' || numberKeys.includes(key) ? 'number' : typeof value === 'boolean' ? 'text' : 'text'}
              value={typeof value === 'boolean' ? String(value) : value}
              onChange={(e) => {
                const raw = e.target.value
                setValues((prev) => ({
                  ...prev,
                  [key]: typeof value === 'boolean' ? raw === 'true' : typeof value === 'number' ? Number(raw) : raw
                }))
              }} />
          </Field>
        ))}
      </div>

      <div className="stack-sm">
        <h4>{t('admin.transfer_account')}</h4>
        <span className="help">{t('admin.transfer_hint')}</span>
        <div className="form-grid cols-2">
          <Field label={t('admin.bank_name')}>
            <input className="input" value={values.transfer_account?.bank_name || ''}
              onChange={(e) => setTransfer('bank_name', e.target.value)} />
          </Field>
          <Field label={t('admin.account_number')}>
            <input className="input" inputMode="numeric" value={values.transfer_account?.account_number || ''}
              onChange={(e) => setTransfer('account_number', e.target.value)} />
          </Field>
          <Field label={t('admin.account_name')}>
            <input className="input" value={values.transfer_account?.account_name || ''}
              onChange={(e) => setTransfer('account_name', e.target.value)} />
          </Field>
        </div>
      </div>

      <ErrorNote code={error} />
      <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>{t('admin.save_settings')}</button>
    </form>
  )
}

export default function Admin() {
  const { t } = useI18n()
  const [tab, setTab] = useState('overview')

  const tabs = [
    ['overview', 'chart', t('admin.tab_overview')],
    ['moderation', 'shield', t('admin.tab_moderation')],
    ['users', 'users', t('admin.users')],
    ['orders', 'box', t('admin.orders')],
    ['finance', 'money', t('admin.tab_finance')],
    ['disputes', 'flag', t('admin.disputes')],
    ['content', 'grid', t('admin.tab_content')],
    ['settings', 'settings', t('admin.settings')]
  ]

  return (
    <div className="container page">
      <div className="row-between mb-2">
        <h1 style={{ fontSize: 'clamp(1.5rem, 3.6vw, 2.1rem)' }}>{t('admin.title')}</h1>
        <Badge tone="gold">{t('admin.tab_overview')}</Badge>
      </div>

      <div className="admin-shell">
        <nav className="admin-side">
          {tabs.map(([id, icon, label]) => (
            <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
              <Icon name={icon} size={17} /> {label}
            </button>
          ))}
        </nav>

        <div>
          {tab === 'overview' && <Overview />}
          {tab === 'moderation' && (
            <div className="stack">
              <Notice tone="info" icon="shield">{t('admin.pending_verifications')}</Notice>
              <Stores />
              <Partners />
              <Products />
            </div>
          )}
          {tab === 'users' && <Users />}
          {tab === 'orders' && <Orders />}
          {tab === 'finance' && <Finance />}
          {tab === 'disputes' && <Disputes />}
          {tab === 'content' && <Content />}
          {tab === 'settings' && <SettingsPanel />}
        </div>
      </div>
    </div>
  )
}
