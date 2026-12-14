import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { del, get, patch, post, uploadFiles } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Badge, Empty, ErrorNote, Field, Icon, Loading, Notice, Select, Tabs } from '../components/ui.jsx'
import { STATUS_KEY, STATUS_TONE } from './Orders.jsx'

const DAYS = ['Lahadi', 'Litinin', 'Talata', 'Laraba', 'Alhamis', 'Jummaʼa', 'Asabar']
const DAYS_FR = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']

const defaultHours = () => Array.from({ length: 7 }).map((_, day) => ({
  day, open: '08:00', close: '20:00', closed: day === 0
}))

function StoreForm({ store, onSaved, cities, categories, locale, t }) {
  const { showToast } = useSession()
  const [hours, setHours] = useState(() => {
    const existing = Array.isArray(store?.opening_hours) && store.opening_hours.length ? store.opening_hours : defaultHours()
    return Array.from({ length: 7 }).map((_, day) => {
      const slot = existing.find((h) => Number(h.day) === day)
      return { day, open: slot?.open || '08:00', close: slot?.close || '20:00', closed: !slot }
    })
  })
  const [form, setForm] = useState({
    name: store?.name || '', description: store?.description || '', description_fr: store?.description_fr || '',
    category_id: store?.category_id || '', city_id: store?.city_id || cities[0]?.id || '',
    neighborhood_id: store?.neighborhood_id || '', address: store?.address || '',
    phone: store?.phone || '', whatsapp: store?.whatsapp || '', delivery_fee: store?.delivery_fee || 0,
    bank_name: store?.bank_name || '', account_number: store?.account_number || '', account_name: store?.account_name || '',
    pickup_available: store?.pickup_available ?? true, delivery_available: store?.delivery_available ?? true
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const city = cities.find((c) => String(c.id) === String(form.city_id))

  const save = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const payload = {
        ...form,
        category_id: Number(form.category_id),
        city_id: Number(form.city_id),
        neighborhood_id: form.neighborhood_id ? Number(form.neighborhood_id) : null,
        delivery_fee: Number(form.delivery_fee || 0),
        opening_hours: hours.filter((h) => !h.closed).map(({ day, open, close }) => ({ day, open, close }))
      }
      const result = store
        ? await patch('/seller/store', payload)
        : await post('/seller/store', payload)
      showToast(t(store ? 'common.saved' : 'seller.store_created'))
      onSaved?.(result.store)
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card card-pad stack" onSubmit={save}>
      <h3>{store ? t('seller.store_settings') : t('seller.create_store')}</h3>
      <Field label={t('seller.store_name')} required>
        <input className="input" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
      </Field>
      <div className="form-grid cols-2">
        <Field label={t('common.category')} required>
          <Select value={form.category_id} onChange={(e) => setForm((p) => ({ ...p, category_id: e.target.value }))} required>
            <option value="">—</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name_ha}</option>)}
          </Select>
        </Field>
        <Field label={t('market.city')} required>
          <Select value={form.city_id} onChange={(e) => setForm((p) => ({ ...p, city_id: e.target.value, neighborhood_id: '' }))} required>
            {cities.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name}</option>)}
          </Select>
        </Field>
        <Field label={t('common.area')}>
          <Select value={form.neighborhood_id} onChange={(e) => setForm((p) => ({ ...p, neighborhood_id: e.target.value }))}>
            <option value="">—</option>
            {(city?.neighborhoods || []).map((n) => <option key={n.id} value={n.id}>{locale === 'fr' ? n.name_fr : n.name}</option>)}
          </Select>
        </Field>
        <Field label={t('store.address')}>
          <input className="input" value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} />
        </Field>
        <Field label={t('common.phone')}>
          <input className="input" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
        </Field>
        <Field label={t('store.whatsapp')}>
          <input className="input" value={form.whatsapp} onChange={(e) => setForm((p) => ({ ...p, whatsapp: e.target.value }))} />
        </Field>
      </div>
      <Field label={t('seller.store_desc')}>
        <textarea className="textarea" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
      </Field>
      <Field label={t('seller.store_desc_fr')}>
        <textarea className="textarea" value={form.description_fr} onChange={(e) => setForm((p) => ({ ...p, description_fr: e.target.value }))} />
      </Field>

      <div>
        <span className="label">{t('seller.working_hours')}</span>
        <div className="stack-sm mt-1">
          {hours.map((slot, index) => (
            <div key={slot.day} className="row" style={{ gap: 8 }}>
              <span className="small" style={{ width: 54 }}>{locale === 'fr' ? DAYS_FR[index] : DAYS[index].slice(0, 3)}</span>
              <input type="time" className="input" style={{ minHeight: 40 }} value={slot.open} disabled={slot.closed}
                onChange={(e) => setHours((prev) => prev.map((h, i) => i === index ? { ...h, open: e.target.value } : h))} />
              <input type="time" className="input" style={{ minHeight: 40 }} value={slot.close} disabled={slot.closed}
                onChange={(e) => setHours((prev) => prev.map((h, i) => i === index ? { ...h, close: e.target.value } : h))} />
              <label className="row tiny muted" style={{ gap: 5 }}>
                <input type="checkbox" checked={slot.closed}
                  onChange={(e) => setHours((prev) => prev.map((h, i) => i === index ? { ...h, closed: e.target.checked } : h))} />
                {t('common.closed')}
              </label>
            </div>
          ))}
        </div>
      </div>

      <div className="form-grid cols-2">
        <Field label={`${t('cart.delivery_fee')} (FCFA)`}>
          <input className="input" type="number" inputMode="numeric" value={form.delivery_fee}
            onChange={(e) => setForm((p) => ({ ...p, delivery_fee: e.target.value }))} />
        </Field>
        <div className="stack-sm" style={{ justifyContent: 'end' }}>
          <label className="check">
            <input type="checkbox" checked={form.pickup_available} onChange={(e) => setForm((p) => ({ ...p, pickup_available: e.target.checked }))} />
            <span className="small">{t('seller.pickup')}</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={form.delivery_available} onChange={(e) => setForm((p) => ({ ...p, delivery_available: e.target.checked }))} />
            <span className="small">{t('seller.delivery')}</span>
          </label>
        </div>
      </div>

      <div className="stack-sm">
        <span className="label">{t('seller.transfer_account')}</span>
        <div className="form-grid cols-2">
          <Field label={t('seller.bank_name')}>
            <input className="input" value={form.bank_name} onChange={(e) => setForm((p) => ({ ...p, bank_name: e.target.value }))} />
          </Field>
          <Field label={t('seller.account_number')}>
            <input className="input" inputMode="numeric" value={form.account_number}
              onChange={(e) => setForm((p) => ({ ...p, account_number: e.target.value }))} />
          </Field>
          <Field label={t('seller.account_name')}>
            <input className="input" value={form.account_name} onChange={(e) => setForm((p) => ({ ...p, account_name: e.target.value }))} />
          </Field>
        </div>
        <span className="help">{t('seller.transfer_hint')}</span>
      </div>

      <ErrorNote code={error} />
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
    </form>
  )
}

export default function Seller() {
  const { t, locale } = useI18n()
  const { user, store, categories, cities, refresh, showToast } = useSession()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [thread, setThread] = useState(null)
  const [messages, setMessages] = useState([])
  const [reply, setReply] = useState('')
  const [service, setService] = useState({ name: '', price: '', duration_min: '' })
  const tab = params.get('tab') || 'overview'

  const load = () => get('/seller/store').then(setData).catch(() => setData({ store: null }))

  useEffect(() => { load().finally(() => setLoading(false)) }, [])

  useEffect(() => {
    if (!data?.store || tab !== 'messages') return
    get('/seller/messages').then((res) => {
      setThread((prev) => prev || res.items[0]?.customer_id || null)
    }).catch(() => {})
  }, [data?.store, tab])

  useEffect(() => {
    if (!thread) return
    get(`/seller/messages/${thread}`).then((res) => setMessages(res.items)).catch(() => {})
  }, [thread])

  const setTab = (next) => setParams(next === 'overview' ? {} : { tab: next }, { replace: true })

  if (loading) return <Loading />

  if (!data?.store) {
    return (
      <div className="container page">
        <div style={{ maxWidth: 720, margin: '0 auto' }} className="stack">
          <Notice tone="warn" icon="store">{t('seller.store_required_hint')}</Notice>
          <StoreForm cities={cities} categories={categories} locale={locale} t={t}
            onSaved={async () => { await load(); await refresh() }} />
        </div>
      </div>
    )
  }

  const s = data.store
  const products = data.products || []

  const updateOrder = async (order, status) => {
    try {
      await post(`/orders/${order.id}/status`, { status })
      await load()
      showToast(status === 'accepted' ? t('seller.order_accepted') : t('common.saved'))
    } catch (err) {
      showToast(t(`errors.${err.code}`), 'error')
    }
  }

  const removeProduct = async (product) => {
    await del(`/seller/products/${product.id}`)
    await load()
  }

  const requestVerification = async () => {
    await post('/seller/store/verify', {})
    await load()
    showToast(t('seller.verification_requested'))
  }

  const uploadBrand = async (kind, file) => {
    const upload = uploadFiles('/seller/store/media', [file], { field: 'file', extra: { kind } })
    await upload.promise
    await load()
  }

  const addService = async (e) => {
    e.preventDefault()
    if (!service.name) return
    await post('/seller/services', {
      name: service.name, price: service.price || null, duration_min: service.duration_min || null
    })
    setService({ name: '', price: '', duration_min: '' })
    await load()
  }

  const sendReply = async (e) => {
    e.preventDefault()
    if (!reply.trim() || !thread) return
    const text = reply
    setReply('')
    const res = await post(`/seller/messages/${thread}`, { body: text })
    setMessages((prev) => [...prev, res.message])
  }

  const activeThread = messages.length ? messages[0].customer_id : thread

  return (
    <div className="container page">
      <div className="row-between mb-2" style={{ flexWrap: 'wrap' }}>
        <div>
          <div className="section-eyebrow">{t('seller.title')}</div>
          <h1 style={{ fontSize: 'clamp(1.5rem, 3.6vw, 2.1rem)' }}>{s.name}</h1>
          <div className="row-wrap mt-1">
            <Badge tone={s.verification_status === 'verified' ? 'green' : s.verification_status === 'rejected' ? 'danger' : 'gold'} dot>
              {s.verification_status === 'verified' ? t('common.verified') : s.verification_status === 'rejected' ? t('seller.rejected_verification') : t('seller.pending_verification')}
            </Badge>
            <Badge tone="muted">{s.rating ? `★ ${Number(s.rating).toFixed(1)}` : '—'}</Badge>
            <Link to={`/shago/${s.slug}`} className="small">{t('seller.view_public')} →</Link>
          </div>
        </div>
        <Link to="/seller/kaya/new" className="btn btn-primary"><Icon name="plus" size={16} /> {t('seller.add_product')}</Link>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'overview', label: t('seller.overview') },
          { id: 'products', label: `${t('seller.products')} (${products.length})` },
          { id: 'orders', label: t('seller.orders') },
          { id: 'messages', label: t('seller.messages') },
          { id: 'services', label: t('seller.services') },
          { id: 'store', label: t('seller.store_settings') }
        ]}
      />

      <div className="mt-2">
        {tab === 'overview' && (
          <div className="stack">
            <div className="stat-grid">
              <div className="stat stat-accent">
                <div className="stat-value">{new Intl.NumberFormat('fr-FR').format(data.revenue)}</div>
                <div className="stat-label">{t('seller.revenue')} (FCFA)</div>
              </div>
              <div className="stat">
                <div className="stat-value">{data.pending_orders}</div>
                <div className="stat-label">{t('seller.pending_orders')}</div>
              </div>
              <div className="stat">
                <div className="stat-value">{data.delivered_orders}</div>
                <div className="stat-label">{t('orders.status_delivered')}</div>
              </div>
              <div className="stat">
                <div className="stat-value">{data.low_stock}</div>
                <div className="stat-label">{t('seller.low_stock')}</div>
              </div>
            </div>

            {s.verification_status !== 'verified' && (
              <div className="card card-pad row-between" style={{ flexWrap: 'wrap' }}>
                <div>
                  <h4>{t('seller.verification')}</h4>
                  <p className="small muted mt-1">{t('delivery.verification_note')}</p>
                </div>
                <button type="button" className="btn btn-gold" onClick={requestVerification} disabled={s.verification_status === 'pending'}>
                  {s.verification_status === 'pending' ? t('seller.pending_verification') : t('seller.request_verification')}
                </button>
              </div>
            )}

            <div className="card card-pad">
              <div className="row-between mb-2">
                <h3>{t('dashboard.recent_orders')}</h3>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab('orders')}>{t('common.view_all')}</button>
              </div>
              {(data.products || []).length === 0 && <p className="small muted">{t('seller.no_products')}</p>}
              <div className="grid-cards">
                {products.slice(0, 4).map((product) => (
                  <Link key={product.id} to={`/seller/kaya/${product.id}`} className="card card-hover p-card" style={{ color: 'inherit' }}>
                    <div className="p-media">
                      <img src={product.image || `/api/art/p${product.id}.svg`} alt="" />
                    </div>
                    <div className="p-body">
                      <div className="p-title">{product.name}</div>
                      <div className="row-between">
                        <span className="p-price">{new Intl.NumberFormat('fr-FR').format(product.price)} <small>FCFA</small></span>
                        <Badge tone={product.status === 'published' ? 'green' : 'muted'}>{t(product.status === 'published' ? 'common.published' : 'common.draft')}</Badge>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'products' && (
          products.length === 0 ? (
            <Empty icon="box" title={t('seller.no_products')}
              action={<Link to="/seller/kaya/new" className="btn btn-primary">{t('seller.add_product')}</Link>} />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('common.name')}</th>
                    <th>{t('common.price')}</th>
                    <th>{t('seller.stock')}</th>
                    <th>{t('common.status')}</th>
                    <th>{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <div className="row">
                          <img src={product.image || `/api/art/p${product.id}.svg`} alt=""
                            style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover' }} />
                          <span className="small bold">{product.name}</span>
                        </div>
                      </td>
                      <td className="nowrap">{new Intl.NumberFormat('fr-FR').format(product.price)} FCFA</td>
                      <td>{product.stock}</td>
                      <td><Badge tone={product.status === 'published' ? 'green' : product.status === 'pending_review' ? 'gold' : 'muted'}>
                        {product.status === 'published' ? t('common.published') : product.status === 'pending_review' ? t('common.pending') : t('common.draft')}
                      </Badge></td>
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          <Link to={`/seller/kaya/${product.id}`} className="btn btn-outline btn-sm">{t('common.edit')}</Link>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeProduct(product)}>
                            <Icon name="trash" size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'orders' && (
          <SellerOrders onUpdate={updateOrder} />
        )}

        {tab === 'messages' && (
          <div className="split">
            <div className="card" style={{ minHeight: 380, display: 'flex', flexDirection: 'column' }}>
              <div className="msg-list" style={{ padding: 16, flex: 1 }}>
                {!thread && <p className="small muted">{t('seller.select_thread')}</p>}
                {messages.map((message) => (
                  <div key={message.id} className={`msg-bubble ${message.sender_id === user?.id ? 'me' : ''}`}>
                    {message.body}
                    <div className="msg-time">{new Date(message.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={sendReply} className="row" style={{ padding: 12, borderTop: '1px solid var(--line)' }}>
                <input className="input" value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t('seller.reply')} />
                <button type="submit" className="btn btn-primary" disabled={!reply.trim()}><Icon name="arrow" size={17} /></button>
              </form>
            </div>
            <aside className="card">
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
                <strong className="small">{t('seller.messages')}</strong>
              </div>
              <ThreadList activeId={activeThread} onPick={setThread} />
            </aside>
          </div>
        )}

        {tab === 'services' && (
          <div className="split">
            <div className="stack">
              {(data.services || []).length === 0 ? (
                <Empty icon="spark" title={t('seller.no_services')} />
              ) : (
                <div className="stack-sm">
                  {data.services.map((item) => (
                    <div key={item.id} className="card card-pad row-between">
                      <div>
                        <strong className="small">{item.name}</strong>
                        <div className="tiny muted">{item.description || ''} {item.duration_min ? `· ${item.duration_min} ${t('common.minutes')}` : ''}</div>
                      </div>
                      <div className="row">
                        <span className="bold small">{item.price ? `${new Intl.NumberFormat('fr-FR').format(item.price)} FCFA` : '—'}</span>
                        <button type="button" className="btn btn-ghost btn-sm"
                          onClick={async () => { await del(`/seller/services/${item.id}`); await load() }}>
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <aside className="card card-pad stack">
              <h4>{t('seller.add_service')}</h4>
              <form className="stack-sm" onSubmit={addService}>
                <input className="input" placeholder={t('common.name')} value={service.name}
                  onChange={(e) => setService((p) => ({ ...p, name: e.target.value }))} required />
                <input className="input" type="number" placeholder={`${t('common.price')} (FCFA)`} value={service.price}
                  onChange={(e) => setService((p) => ({ ...p, price: e.target.value }))} />
                <input className="input" type="number" placeholder={t('seller.duration')} value={service.duration_min}
                  onChange={(e) => setService((p) => ({ ...p, duration_min: e.target.value }))} />
                <button type="submit" className="btn btn-primary btn-sm">{t('common.submit')}</button>
              </form>
            </aside>
          </div>
        )}

        {tab === 'store' && (
          <div className="stack">
            <div className="card card-pad stack-sm">
              <h4>{t('seller.logo')} / {t('seller.cover')}</h4>
              <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
                <label className="media-item" style={{ width: 96, cursor: 'pointer' }}>
                  <img src={s.logo_url || `/api/art/store-${s.slug}.svg?mono=NL`} alt="" />
                  <input type="file" hidden accept="image/*" onChange={(e) => e.target.files?.[0] && uploadBrand('logo', e.target.files[0])} />
                </label>
                <label className="media-item" style={{ width: 180, aspectRatio: '16/7', cursor: 'pointer' }}>
                  <img src={s.cover_url || `/api/art/cover-${s.slug}.svg?w=800&h=350`} alt="" />
                  <input type="file" hidden accept="image/*" onChange={(e) => e.target.files?.[0] && uploadBrand('cover', e.target.files[0])} />
                </label>
              </div>
              <span className="tiny muted">{t('seller.media_hint')}</span>
            </div>
            <StoreForm store={s} cities={cities} categories={categories} locale={locale} t={t}
              onSaved={async () => { await load(); await refresh() }} />
          </div>
        )}
      </div>
    </div>
  )
}

function ThreadList({ activeId, onPick }) {
  const { t } = useI18n()
  const [items, setItems] = useState([])
  useEffect(() => { get('/seller/messages').then((res) => setItems(res.items)).catch(() => {}) }, [])
  if (!items.length) return <div style={{ padding: 16 }}><p className="small muted">{t('seller.no_messages')}</p></div>
  return (
    <div>
      {items.map((item) => (
        <button key={item.customer_id} type="button" onClick={() => onPick(item.customer_id)}
          style={{
            display: 'flex', gap: 10, width: '100%', textAlign: 'left', padding: '12px 14px', border: 0,
            borderBottom: '1px solid var(--line)', background: String(item.customer_id) === String(activeId) ? 'var(--sand-soft)' : 'transparent',
            cursor: 'pointer', alignItems: 'center'
          }}>
          <div className="avatar">{(item.customer_name || 'N').slice(0, 1)}</div>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="row-between">
              <strong className="small">{item.customer_name}</strong>
              {item.unread > 0 && <span className="badge badge-gold">{item.unread}</span>}
            </div>
            <div className="tiny muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.last_body}</div>
          </div>
        </button>
      ))}
    </div>
  )
}

function SellerOrders({ onUpdate }) {
  const { t, locale } = useI18n()
  const [items, setItems] = useState(null)

  const load = () => get('/seller/orders').then((res) => setItems(res.items)).catch(() => setItems([]))
  useEffect(() => { load() }, [])

  if (!items) return <Loading />
  if (!items.length) return <Empty icon="box" title={t('seller.no_orders')} />

  return (
    <div className="stack-sm">
      {items.map((order) => (
        <div key={order.id} className="card card-pad">
          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <div>
              <div className="row" style={{ gap: 8 }}>
                <strong className="small">{order.code}</strong>
                <Badge tone={STATUS_TONE[order.status] || 'muted'}>{t(STATUS_KEY[order.status] || 'orders.status_pending')}</Badge>
                <Badge tone="muted">{order.fulfillment === 'pickup' ? t('orders.pickup_at_store') : t('cart.delivery')}</Badge>
              </div>
              <div className="tiny muted mt-1">
                {order.customer_name} · {order.customer_phone} · {new Date(order.created_at).toLocaleDateString('fr-FR')}
              </div>
              <div className="tiny muted">
                {(order.items || []).map((i) => `${i.quantity}× ${i.name}`).join(' · ')}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="p-price">{new Intl.NumberFormat('fr-FR').format(order.total)} <small>FCFA</small></div>
              <div className="tiny muted">{t('common.status')}: {order.payment_status}</div>
            </div>
          </div>
          <div className="row-wrap mt-2">
            {order.status === 'pending' && (
              <>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onUpdate(order, 'accepted')}>{t('seller.accept')}</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => onUpdate(order, 'cancelled')}>{t('seller.reject')}</button>
              </>
            )}
            {order.status === 'accepted' && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onUpdate(order, 'preparing')}>{t('seller.preparing')}</button>
            )}
            {order.status === 'preparing' && order.fulfillment === 'pickup' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onUpdate(order, 'delivered')}>{t('seller.mark_delivered')}</button>
            )}
            <Link to={`/odana/${order.id}`} className="btn btn-ghost btn-sm">{t('common.view')}</Link>
          </div>
        </div>
      ))}
    </div>
  )
}
