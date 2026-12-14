import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { del, get, patch, post } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Badge, Empty, ErrorNote, Field, Icon, Loading, Price, Select } from '../components/ui.jsx'

export default function Cart() {
  const { t, locale } = useI18n()
  const { user, setCart, showToast, cities, location, paymentMethods, settings } = useSession()
  const navigate = useNavigate()
  const [cart, setLocal] = useState(null)
  const [zones, setZones] = useState([])
  const [fulfillment, setFulfillment] = useState('delivery')
  const [payment, setPayment] = useState('cash')
  const [notes, setNotes] = useState('')
  const [address, setAddress] = useState({
    line1: '', city_id: location?.city_id || cities[0]?.id || '', neighborhood_id: '',
    recipient: user?.full_name || '', phone: user?.phone || ''
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    get('/cart').then((data) => { setLocal(data); setCart(data) }).catch(() => {})
    get('/zones').then((data) => setZones(data.items)).catch(() => {})
  }, [setCart])

  const city = cities.find((c) => String(c.id) === String(address.city_id))

  const deliveryFee = useMemo(() => {
    if (!cart?.items?.length || fulfillment !== 'delivery') return 0
    const storeCities = [...new Set(cart.items.map((i) => i.city_id))]
    return storeCities.reduce((sum, cityId) => {
      const options = zones.filter((z) => z.city_id === cityId)
      const base = options.length ? Math.min(...options.map((z) => Number(z.base_fee))) : Number(settings.delivery_base_fee || 500)
      return sum + base
    }, 0)
  }, [cart, fulfillment, zones, settings.delivery_base_fee])

  const setQuantity = async (item, quantity) => {
    const data = await patch(`/cart/items/${item.id}`, { quantity })
    setLocal(data)
    setCart(data)
  }

  const removeItem = async (item) => {
    const data = await del(`/cart/items/${item.id}`)
    setLocal(data)
    setCart(data)
  }

  const placeOrder = async () => {
    setError('')
    if (fulfillment === 'delivery' && !address.line1.trim()) { setError('address_required'); return }
    setBusy(true)
    try {
      const result = await post('/orders', {
        fulfillment,
        payment_method: payment,
        notes,
        address: fulfillment === 'delivery' ? { ...address, city_id: Number(address.city_id), neighborhood_id: address.neighborhood_id || null } : undefined
      })
      setCart({ items: [] })
      showToast(t('cart.order_placed'))
      const first = result.orders?.[0]
      navigate(first ? `/odana/${first.id}` : '/odana')
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  if (!cart) return <Loading />

  if (!cart.items.length) {
    return (
      <div className="container page">
        <Empty icon="cart" title={t('cart.empty')} body={t('cart.empty_hint')}
          action={<Link to="/kasuwa" className="btn btn-primary">{t('cart.continue_shopping')}</Link>} />
      </div>
    )
  }

  const groups = cart.items.reduce((map, item) => {
    if (!map[item.store_id]) map[item.store_id] = { name: item.store_name, slug: item.store_slug, items: [] }
    map[item.store_id].items.push(item)
    return map
  }, {})

  return (
    <div className="container page">
      <h1 className="mb-3" style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>{t('cart.title')}</h1>

      <div className="split">
        <div className="stack">
          {Object.entries(groups).map(([storeId, group]) => (
            <div key={storeId} className="card">
              <div className="row-between" style={{ padding: '14px 18px', borderBottom: '1px solid var(--line)' }}>
                <Link to={`/shago/${group.slug}`} className="row bold small" style={{ color: 'var(--green-700)' }}>
                  <Icon name="store" size={16} /> {group.name}
                </Link>
                <span className="tiny muted">{group.items.length} {t('market.tab_products').toLowerCase()}</span>
              </div>
              <div className="stack-sm" style={{ padding: 14 }}>
                {group.items.map((item) => (
                  <div key={item.id} className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                    <Link to={`/kaya/${item.product_id}`} style={{ flex: 'none' }}>
                      <img src={item.image || `/api/art/p${item.product_id}.svg`} alt=""
                        style={{ width: 72, height: 72, borderRadius: 12, objectFit: 'cover', background: 'var(--sand-soft)' }} />
                    </Link>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <Link to={`/kaya/${item.product_id}`} className="bold small" style={{ color: 'var(--ink)' }}>{item.name}</Link>
                      {item.variant && <div className="tiny muted">{item.variant}</div>}
                      <div className="row-between mt-1">
                        <div className="qty" style={{ transform: 'scale(.92)', transformOrigin: 'left center' }}>
                          <button type="button" onClick={() => setQuantity(item, item.quantity - 1)} aria-label="minus"><Icon name="minus" size={15} /></button>
                          <span>{item.quantity}</span>
                          <button type="button" onClick={() => setQuantity(item, item.quantity + 1)} aria-label="plus"><Icon name="plus" size={15} /></button>
                        </div>
                        <Price value={Number(item.price) * item.quantity} currency={item.currency} />
                      </div>
                    </div>
                    <button type="button" className="btn btn-ghost btn-icon" onClick={() => removeItem(item)} aria-label={t('cart.remove')}>
                      <Icon name="trash" size={17} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <aside className="sticky-side stack">
          <div className="card card-pad stack">
            <h3>{t('cart.checkout')}</h3>

            <div>
              <span className="label">{t('cart.fulfillment')}</span>
              <div className="segmented mt-1" style={{ width: '100%' }}>
                <button type="button" style={{ flex: 1 }} className={fulfillment === 'delivery' ? 'active' : ''}
                  onClick={() => setFulfillment('delivery')}>{t('cart.delivery')}</button>
                <button type="button" style={{ flex: 1 }} className={fulfillment === 'pickup' ? 'active' : ''}
                  onClick={() => setFulfillment('pickup')}>{t('cart.pickup')}</button>
              </div>
            </div>

            {fulfillment === 'delivery' && (
              <div className="stack-sm">
                <Field label={t('cart.address_line')} required>
                  <input className="input" value={address.line1}
                    onChange={(e) => setAddress((prev) => ({ ...prev, line1: e.target.value }))}
                    placeholder="Goudel, Rue 12" />
                </Field>
                <div className="form-grid cols-2">
                  <Field label={t('common.city')}>
                    <Select value={address.city_id} onChange={(e) => setAddress((prev) => ({ ...prev, city_id: e.target.value, neighborhood_id: '' }))}>
                      {cities.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name}</option>)}
                    </Select>
                  </Field>
                  <Field label={t('common.area')}>
                    <Select value={address.neighborhood_id} onChange={(e) => setAddress((prev) => ({ ...prev, neighborhood_id: e.target.value }))}>
                      <option value="">—</option>
                      {(city?.neighborhoods || []).map((n) => (
                        <option key={n.id} value={n.id}>{locale === 'fr' ? n.name_fr : n.name}</option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className="form-grid cols-2">
                  <Field label={t('cart.recipient')}>
                    <input className="input" value={address.recipient} onChange={(e) => setAddress((prev) => ({ ...prev, recipient: e.target.value }))} />
                  </Field>
                  <Field label={t('common.phone')}>
                    <input className="input" value={address.phone} onChange={(e) => setAddress((prev) => ({ ...prev, phone: e.target.value }))} />
                  </Field>
                </div>
                <div className="notice notice-info tiny">{t('cart.delivery_note')}</div>
              </div>
            )}

            <div>
              <span className="label">{t('cart.payment_method')}</span>
              <div className="stack-sm mt-1">
                {paymentMethods.map((method) => (
                  <label key={method.id} className={`check ${payment === method.id ? 'active' : ''}`}>
                    <input type="radio" name="payment" value={method.id} checked={payment === method.id}
                      onChange={() => setPayment(method.id)} />
                    <span className="grow">
                      <span className="bold" style={{ display: 'block', fontSize: '.9rem' }}>
                        {locale === 'fr' ? method.label_fr : method.label_ha}
                      </span>
                      {method.demo && <span className="tiny muted">{t('common.demo_payment_notice')}</span>}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <Field label={t('cart.notes')}>
              <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)}
                placeholder={t('cart.notes')} style={{ minHeight: 74 }} />
            </Field>

            <div className="kv">
              <div className="kv-row"><dt>{t('cart.subtotal')}</dt><dd>{new Intl.NumberFormat('fr-FR').format(cart.subtotal)} FCFA</dd></div>
              <div className="kv-row">
                <dt>{t('cart.delivery_fee')}</dt>
                <dd>{fulfillment === 'pickup' ? t('common.free') : `${new Intl.NumberFormat('fr-FR').format(deliveryFee)} FCFA`}</dd>
              </div>
              <div className="kv-row">
                <dt className="kv-total">{t('cart.total')}</dt>
                <dd className="kv-total">{new Intl.NumberFormat('fr-FR').format(cart.subtotal + deliveryFee)} FCFA</dd>
              </div>
            </div>

            <ErrorNote code={error} />

            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={placeOrder} disabled={busy}>
              {busy ? t('common.loading') : t('cart.place_order')}
            </button>
            <Link to="/kasuwa" className="btn btn-ghost btn-block btn-sm">{t('cart.continue_shopping')}</Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
