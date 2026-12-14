import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { get, post } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Badge, Empty, ErrorNote, Field, Icon, Loading, Modal, Price, Stars } from '../components/ui.jsx'
import { STATUS_KEY, STATUS_TONE } from './Orders.jsx'

const FLOW = ['pending', 'accepted', 'preparing', 'in_transit', 'delivered']
const FLOW_PICKUP = ['pending', 'accepted', 'preparing', 'delivered']

export default function OrderDetail() {
  const { id } = useParams()
  const { t, locale } = useI18n()
  const { user, showToast, paymentMethods } = useSession()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [modal, setModal] = useState(null)
  const [review, setReview] = useState({ rating: 5, comment: '' })
  const [dispute, setDispute] = useState({ reason: '', details: '' })
  const [reference, setReference] = useState('')

  const load = () => get(`/orders/${id}`).then(setOrder).catch(() => setOrder(null))

  useEffect(() => { load().finally(() => setLoading(false)) }, [id])

  if (loading) return <Loading />
  if (!order) {
    return (
      <div className="container page">
        <Empty icon="box" title={t('errors.order_not_found')}
          action={<Link to="/odana" className="btn btn-primary">{t('orders.title')}</Link>} />
      </div>
    )
  }

  const steps = order.fulfillment === 'pickup' ? FLOW_PICKUP : FLOW
  const currentIndex = steps.indexOf(order.status)
  const isCustomer = order.customer_id === user?.id

  const act = async (fn, success) => {
    setError('')
    setBusy(true)
    try {
      await fn()
      await load()
      if (success) showToast(success)
      setModal(null)
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  const cancel = () => act(() => post(`/orders/${order.id}/status`, { status: 'cancelled', reason: 'customer_cancel' }), t('orders.cancelled_ok'))
  const pay = () => act(async () => {
    const method = order.payment_method
    await post(`/orders/${order.id}/pay`, { method, reference: reference || undefined })
  }, t('orders.payment_paid'))
  const submitReview = () => act(() => post(`/orders/${order.id}/review`, review), t('orders.thanks_review'))
  const submitDispute = () => act(() => post(`/orders/${order.id}/dispute`, dispute), t('orders.dispute_opened'))

  const copyAccount = async () => {
    const number = String(order.transfer_account?.account_number || '')
    try {
      await navigator.clipboard.writeText(number)
      showToast(t('orders.copied'))
    } catch {
      showToast(number)
    }
  }

  return (
    <div className="container page">
      <div className="breadcrumb mb-2">
        <Link to="/odana">{t('orders.title')}</Link> <Icon name="chevron" size={12} /> <span>{order.code}</span>
      </div>

      <div className="split">
        <div className="stack">
          <div className="card card-pad">
            <div className="row-between" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '1.5rem' }}>{order.code}</h2>
                  <Badge tone={STATUS_TONE[order.status] || 'muted'} dot>{t(STATUS_KEY[order.status] || 'orders.status_pending')}</Badge>
                </div>
                <p className="small muted mt-1">
                  {t('orders.placed')} {new Date(order.created_at).toLocaleString(locale === 'fr' ? 'fr-FR' : 'fr-FR')}
                </p>
              </div>
              <Link to={`/shago/${order.store_slug}`} className="row small bold" style={{ color: 'var(--green-700)' }}>
                <Icon name="store" size={15} /> {order.store_name}
              </Link>
            </div>

            <div className="timeline mt-3">
              {steps.map((step, index) => (
                <div key={step} className={`tl-step ${index < currentIndex ? 'done' : index === currentIndex ? 'current' : ''}`}>
                  <div className="tl-dot">{index < currentIndex ? <Icon name="check" size={13} /> : index + 1}</div>
                  <div>
                    <div className="bold small">{t(STATUS_KEY[step])}</div>
                    {step === 'in_transit' && order.delivery_request?.status === 'picked_up' && (
                      <div className="tiny muted">{t('delivery.status_picked_up')}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {['cancelled', 'refunded', 'disputed'].includes(order.status) && (
              <div className={`notice ${order.status === 'disputed' ? 'notice-danger' : 'notice-warn'} mt-2`}>
                <Icon name="flag" size={17} />
                <div>
                  <strong>{t(STATUS_KEY[order.status])}</strong>
                  {order.cancel_reason && <div className="tiny">{order.cancel_reason}</div>}
                </div>
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h3 className="mb-2">{t('orders.items')}</h3>
            <div className="stack-sm">
              {(order.items || []).map((item) => (
                <div key={item.id} className="row-between" style={{ borderBottom: '1px dashed var(--line)', paddingBottom: 8 }}>
                  <div>
                    <Link to={`/kaya/${item.product_id}`} className="bold small" style={{ color: 'var(--ink)' }}>{item.name}</Link>
                    <div className="tiny muted">{item.quantity} × {new Intl.NumberFormat('fr-FR').format(item.price)} FCFA{item.variant ? ` · ${item.variant}` : ''}</div>
                  </div>
                  <span className="small bold">{new Intl.NumberFormat('fr-FR').format(item.subtotal)} FCFA</span>
                </div>
              ))}
            </div>

            <dl className="kv mt-2">
              <div className="kv-row"><dt>{t('cart.subtotal')}</dt><dd>{new Intl.NumberFormat('fr-FR').format(order.subtotal)} FCFA</dd></div>
              <div className="kv-row"><dt>{t('cart.delivery_fee')}</dt><dd>{new Intl.NumberFormat('fr-FR').format(order.delivery_fee)} FCFA</dd></div>
              <div className="kv-row"><dt className="kv-total">{t('cart.total')}</dt><dd className="kv-total">{new Intl.NumberFormat('fr-FR').format(order.total)} FCFA</dd></div>
            </dl>
          </div>

          {order.fulfillment === 'delivery' && order.address_snapshot && (
            <div className="card card-pad">
              <h3 className="mb-1">{t('orders.deliver_to')}</h3>
              <p className="small muted">
                {order.address_snapshot.recipient} · {order.address_snapshot.line1}
                {order.address_snapshot.details ? ` · ${order.address_snapshot.details}` : ''}
              </p>
              {order.partner_name && (
                <div className="notice notice-info mt-2">
                  <Icon name="truck" size={17} />
                  <div>
                    <strong>{order.partner_name}</strong>
                    <div className="tiny">{order.delivery_request?.zone_name || t('delivery.masked_contact')}</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <aside className="sticky-side stack">
          <div className="card card-pad stack">
            <div className="row-between">
              <span className="label">{t('cart.payment_method')}</span>
              <Badge tone={order.payment_status === 'paid' ? 'green' : order.payment_status === 'refunded' ? 'muted' : 'gold'}>
                {order.payment_status === 'paid' ? t('orders.payment_paid') : order.payment_status === 'refunded' ? t('orders.payment_refunded') : t('orders.payment_pending')}
              </Badge>
            </div>
            <div className="small muted">
              {t(`cart.${order.payment_method === 'cash' ? 'payment_method' : 'payment_method'}`)}: {order.payment_method}
              {order.payment?.reference ? ` · ${order.payment.reference}` : ''}
            </div>
            <div className="tiny muted">{t('common.demo_payment_notice')}</div>

            {isCustomer && order.payment_status !== 'paid' && order.status !== 'cancelled' && (
              <div className="stack-sm">
                {order.payment_method === 'bank_transfer' && order.transfer_account && (
                  <div className="notice notice-info stack-sm">
                    <strong className="small">{t('orders.transfer_to')}</strong>
                    <div className="row-between">
                      <span className="label">{t('orders.account_number')}</span>
                      <strong style={{ fontFamily: 'ui-monospace, monospace', fontSize: '1.05rem', letterSpacing: '.03em' }}>
                        {order.transfer_account.account_number}
                      </strong>
                    </div>
                    <div className="row-between">
                      <span className="label">{t('orders.bank_name')}</span>
                      <span className="small">{order.transfer_account.bank_name || '—'}</span>
                    </div>
                    <div className="row-between">
                      <span className="label">{t('orders.account_name')}</span>
                      <span className="small">{order.transfer_account.account_name || '—'}</span>
                    </div>
                    <div className="row-between">
                      <span className="label">{t('orders.transfer_amount')}</span>
                      <strong className="small">{new Intl.NumberFormat('fr-FR').format(order.total)} FCFA</strong>
                    </div>
                    <button type="button" className="btn btn-outline btn-sm" onClick={copyAccount}>
                      <Icon name="copy" size={15} /> {t('orders.copy')}
                    </button>
                    <span className="tiny">{t('orders.transfer_hint')}</span>
                  </div>
                )}
                {order.payment_method === 'bank_transfer' && !order.transfer_account && (
                  <div className="tiny muted">{t('orders.no_transfer_account')}</div>
                )}
                {order.payment_method === 'bank_transfer' && (
                  <Field label={t('orders.reference')}>
                    <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="REF-12345" />
                  </Field>
                )}
                <button type="button" className="btn btn-gold btn-block" onClick={() => setModal('pay')} disabled={busy}>
                  {t('orders.pay_now')}
                </button>
              </div>
            )}

            <ErrorNote code={error} />

            <div className="divider" />

            <div className="stack-sm">
              <button type="button" className="btn btn-outline btn-block btn-sm" onClick={() => setModal('receipt')}>
                <Icon name="download" size={15} /> {t('orders.receipt')}
              </button>
              {isCustomer && order.status === 'delivered' && (
                <button type="button" className="btn btn-outline btn-block btn-sm" onClick={() => setModal('review')}>
                  <Icon name="star" size={15} /> {t('orders.review')}
                </button>
              )}
              {isCustomer && ['pending', 'accepted'].includes(order.status) && (
                <button type="button" className="btn btn-danger btn-block btn-sm" onClick={cancel} disabled={busy}>
                  {t('orders.cancel')}
                </button>
              )}
              {isCustomer && ['delivered', 'in_transit'].includes(order.status) && (
                <button type="button" className="btn btn-ghost btn-block btn-sm" onClick={() => setModal('dispute')}>
                  <Icon name="flag" size={15} /> {t('orders.dispute')}
                </button>
              )}
              {order.store_phone && (
                <a href={`tel:${order.store_phone}`} className="btn btn-ghost btn-block btn-sm">
                  <Icon name="phone" size={15} /> {t('orders.contact')}
                </a>
              )}
            </div>
          </div>
        </aside>
      </div>

      <Modal open={modal === 'pay'} onClose={() => setModal(null)} title={t('orders.pay_now')}>
        <div className="stack">
          <p className="small muted">{t('common.demo_payment_notice')}</p>
          {paymentMethods.map((method) => (
            <div key={method.id} className={`check ${order.payment_method === method.id ? 'active' : ''}`}>
              <Icon name="money" size={18} />
              <span className="grow small bold">{locale === 'fr' ? method.label_fr : method.label_ha}</span>
              {order.payment_method === method.id && <Badge tone="green">{t('common.verified')}</Badge>}
            </div>
          ))}
          <div className="kv">
            <div className="kv-row"><dt>{t('cart.total')}</dt><dd className="kv-total">{new Intl.NumberFormat('fr-FR').format(order.total)} FCFA</dd></div>
          </div>
          <ErrorNote code={error} />
          <button type="button" className="btn btn-primary btn-block" onClick={pay} disabled={busy}>
            {t('orders.payment_confirm')}
          </button>
        </div>
      </Modal>

      <Modal open={modal === 'review'} onClose={() => setModal(null)} title={t('orders.review')}>
        <div className="stack">
          <p className="small muted">{t('orders.review_hint')}</p>
          <div className="row" style={{ gap: 6 }}>
            {[1, 2, 3, 4, 5].map((value) => (
              <button key={value} type="button" className="btn btn-ghost btn-icon" onClick={() => setReview((prev) => ({ ...prev, rating: value }))}
                aria-label={`${value} stars`}>
                <Icon name="star" size={26} filled={value <= review.rating} stroke={value <= review.rating ? 0 : 1.4} />
              </button>
            ))}
          </div>
          <Field label={t('orders.comment')}>
            <textarea className="textarea" value={review.comment}
              onChange={(e) => setReview((prev) => ({ ...prev, comment: e.target.value }))} />
          </Field>
          <ErrorNote code={error} />
          <button type="button" className="btn btn-primary btn-block" onClick={submitReview} disabled={busy}>
            {t('orders.submit_review')}
          </button>
        </div>
      </Modal>

      <Modal open={modal === 'dispute'} onClose={() => setModal(null)} title={t('orders.dispute')}>
        <div className="stack">
          <Field label={t('orders.dispute_reason')} required>
            <input className="input" value={dispute.reason} onChange={(e) => setDispute((prev) => ({ ...prev, reason: e.target.value }))} />
          </Field>
          <Field label={t('orders.dispute_details')}>
            <textarea className="textarea" value={dispute.details}
              onChange={(e) => setDispute((prev) => ({ ...prev, details: e.target.value }))} />
          </Field>
          <ErrorNote code={error} />
          <button type="button" className="btn btn-danger btn-block" onClick={submitDispute} disabled={busy}>
            {t('orders.open_dispute')}
          </button>
        </div>
      </Modal>

      <Modal open={modal === 'receipt'} onClose={() => setModal(null)} title={t('orders.receipt')}>
        <div className="stack-sm">
          <div className="row-between"><strong>{order.code}</strong><Badge tone="green">{t('orders.payment_paid')}</Badge></div>
          <div className="tiny muted">{new Date(order.created_at).toLocaleString('fr-FR')}</div>
          <div className="divider" />
          {(order.items || []).map((item) => (
            <div key={item.id} className="row-between small">
              <span>{item.quantity}× {item.name}</span>
              <span>{new Intl.NumberFormat('fr-FR').format(item.subtotal)} FCFA</span>
            </div>
          ))}
          <div className="divider" />
          <div className="kv">
            <div className="kv-row"><dt>{t('cart.subtotal')}</dt><dd>{new Intl.NumberFormat('fr-FR').format(order.subtotal)} FCFA</dd></div>
            <div className="kv-row"><dt>{t('cart.delivery_fee')}</dt><dd>{new Intl.NumberFormat('fr-FR').format(order.delivery_fee)} FCFA</dd></div>
            <div className="kv-row"><dt className="kv-total">{t('cart.total')}</dt><dd className="kv-total">{new Intl.NumberFormat('fr-FR').format(order.total)} FCFA</dd></div>
          </div>
          <div className="tiny muted">{order.invoice?.number} · {order.store_name}</div>
          <button type="button" className="btn btn-outline btn-block btn-sm" onClick={() => window.print()}>
            {t('orders.receipt')}
          </button>
        </div>
      </Modal>
    </div>
  )
}
