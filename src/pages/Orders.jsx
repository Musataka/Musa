import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get } from '../lib/api.js'
import { useI18n } from '../i18n/index.jsx'
import { Badge, Empty, Icon, Loading, Skeleton, Tabs } from '../components/ui.jsx'

export const STATUS_TONE = {
  pending: 'gold', accepted: 'blue', preparing: 'blue', in_transit: 'blue',
  delivered: 'green', cancelled: 'muted', refunded: 'muted', disputed: 'danger'
}

export const STATUS_KEY = {
  pending: 'orders.status_pending', accepted: 'orders.status_accepted', preparing: 'orders.status_preparing',
  in_transit: 'orders.status_in_transit', delivered: 'orders.status_delivered',
  cancelled: 'orders.status_cancelled', refunded: 'orders.status_refunded', disputed: 'orders.status_disputed'
}

export default function Orders() {
  const { t, locale } = useI18n()
  const [status, setStatus] = useState('')
  const [items, setItems] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    get(`/orders${status ? `?status=${status}` : ''}`)
      .then((data) => { if (alive) setItems(data.items) })
      .catch(() => { if (alive) setItems([]) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [status])

  return (
    <div className="container page">
      <h1 className="mb-2" style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>{t('orders.title')}</h1>

      <Tabs
        value={status}
        onChange={setStatus}
        items={[
          { id: '', label: t('orders.filter_all') },
          { id: 'pending', label: t('orders.status_pending') },
          { id: 'accepted', label: t('orders.status_accepted') },
          { id: 'in_transit', label: t('orders.status_in_transit') },
          { id: 'delivered', label: t('orders.status_delivered') }
        ]}
      />

      <div className="mt-2 stack">
        {loading ? <Skeleton count={3} height={130} /> : (items || []).length === 0 ? (
          <Empty icon="box" title={t('orders.empty')} body={t('orders.empty_hint')}
            action={<Link to="/kasuwa" className="btn btn-primary">{t('cart.continue_shopping')}</Link>} />
        ) : (
          items.map((order) => (
            <Link key={order.id} to={`/odana/${order.id}`} className="card card-hover card-pad" style={{ color: 'inherit' }}>
              <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div>
                  <div className="row" style={{ gap: 8 }}>
                    <strong>{order.code}</strong>
                    <Badge tone={STATUS_TONE[order.status] || 'muted'} dot>{t(STATUS_KEY[order.status] || 'orders.status_pending')}</Badge>
                  </div>
                  <div className="small muted mt-1">
                    {order.store_name} · {new Date(order.created_at).toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'fr-FR')}
                  </div>
                  <div className="tiny muted mt-1">
                    {(order.items || []).map((i) => `${i.quantity}× ${i.name}`).join(' · ')}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="p-price">{new Intl.NumberFormat('fr-FR').format(order.total)} <small>FCFA</small></div>
                  <div className="tiny muted">
                    {order.fulfillment === 'pickup' ? t('orders.pickup_at_store') : t('cart.delivery')}
                  </div>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  )
}
