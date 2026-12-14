import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get, patch, post, uploadFiles } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Badge, Empty, ErrorNote, Field, Icon, Loading, Notice, Select } from '../components/ui.jsx'

const VEHICLES = [
  ['bicycle', 'delivery.bicycle'],
  ['motorcycle', 'delivery.motorcycle'],
  ['car', 'delivery.car'],
  ['adaidata', 'delivery.adaidata']
]

export default function DeliveryPage() {
  const { t, locale } = useI18n()
  const { user, partner, cities, refresh, showToast } = useSession()
  const [data, setData] = useState(null)
  const [open, setOpen] = useState([])
  const [mine, setMine] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ vehicle_type: 'motorcycle', vehicle_model: '', vehicle_plate: '', city_id: '', zone: '' })

  const isPartner = user?.role === 'delivery' || partner

  const load = async () => {
    const [me, openRes, mineRes] = await Promise.all([
      get('/delivery/me'), get('/delivery/requests?scope=open'), get('/delivery/requests?scope=mine')
    ])
    setData(me)
    setOpen(openRes.items)
    setMine(mineRes.items)
    setForm({
      vehicle_type: me.partner.vehicle_type || 'motorcycle',
      vehicle_model: me.partner.vehicle_model || '',
      vehicle_plate: me.partner.vehicle_plate || '',
      city_id: me.partner.city_id || cities[0]?.id || '',
      zone: me.partner.zone || ''
    })
  }

  useEffect(() => {
    if (!isPartner) return
    load().catch(() => setError('request_failed'))
  }, [isPartner, user?.id])

  if (!user) {
    return (
      <div className="container page">
        <div className="hero" style={{ borderRadius: 26, padding: '34px 26px' }}>
          <h1 style={{ color: '#fff', fontSize: 'clamp(1.8rem, 4vw, 2.6rem)' }}>{t('delivery.title')}</h1>
          <p className="mt-1" style={{ color: 'rgba(255,255,255,.86)', maxWidth: '52ch' }}>{t('delivery.sub')}</p>
          <div className="row-wrap mt-2">
            <Link to="/shiga?role=delivery" className="btn btn-gold">{t('delivery.become_partner')}</Link>
          </div>
        </div>
        <div className="stat-grid mt-3">
          {['delivery.how_1', 'delivery.how_2', 'delivery.how_3'].map((key, index) => (
            <div key={key} className="stat">
              <div className="stat-value">{index + 1}</div>
              <div className="stat-label">{t(key)}</div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (!isPartner) {
    return (
      <div className="container page">
        <div className="hero" style={{ borderRadius: 26, padding: '34px 26px' }}>
          <div className="section-eyebrow" style={{ color: 'var(--gold)' }}>{t('delivery.title')}</div>
          <h1 style={{ color: '#fff', fontSize: 'clamp(1.7rem, 4vw, 2.4rem)' }}>{t('delivery.become_partner')}</h1>
          <p className="mt-1" style={{ color: 'rgba(255,255,255,.86)', maxWidth: '52ch' }}>{t('delivery.sub')}</p>
          <button type="button" className="btn btn-gold mt-2" onClick={join} disabled={busy}>
            {busy ? t('common.loading') : t('delivery.become_partner')}
          </button>
        </div>
        <div className="mt-2"><ErrorNote code={error} /></div>
        <div className="stat-grid mt-3">
          {['delivery.how_1', 'delivery.how_2', 'delivery.how_3'].map((key, index) => (
            <div key={key} className="stat">
              <div className="stat-value">{index + 1}</div>
              <div className="stat-label">{t(key)}</div>
            </div>
          ))}
        </div>
        <Notice tone="warn" icon="shield">{t('delivery.verification_note')}</Notice>
      </div>
    )
  }

  if (!data) return <Loading />

  const saveProfile = async () => {
    setError('')
    setBusy(true)
    try {
      await patch('/delivery/me', { ...form, city_id: Number(form.city_id) })
      await load()
      await refresh()
      showToast(t('delivery.update_saved'))
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  const toggleAvailability = async () => {
    await patch('/delivery/me', { is_available: !data.partner.is_available })
    await load()
  }

  const accept = async (request) => {
    setError('')
    try {
      await post(`/delivery/requests/${request.id}/accept`, {})
      await load()
    } catch (err) {
      setError(err.code || 'request_failed')
    }
  }

  const decline = async (request) => {
    await post(`/delivery/requests/${request.id}/decline`, {})
    await load()
  }

  const updateStatus = async (request, status, proofNote = '') => {
    setError('')
    try {
      const upload = uploadFiles(`/delivery/requests/${request.id}/status`, [], {
        extra: { status, proof_note: proofNote }
      })
      await upload.promise
      await load()
      showToast(status === 'delivered' ? t('delivery.delivered_ok') : t('delivery.update_saved'))
    } catch (err) {
      setError(err.code || 'request_failed')
    }
  }

  const verified = data.partner.verification_status === 'verified'

  async function join() {
    setBusy(true)
    setError('')
    try {
      await post('/delivery/join', { city_id: form.city_id || user?.city_id || cities[0]?.id })
      await refresh()
      await load()
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container page">
      <div className="row-between mb-2" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>{t('delivery.title')}</h1>
          <p className="small muted mt-1">{data.partner.city_name || ''} {data.partner.zone ? `· ${data.partner.zone}` : ''}</p>
        </div>
        <div className="row">
          <Badge tone={verified ? 'green' : 'gold'} dot>
            {verified ? t('common.verified') : t('common.pending')}
          </Badge>
          <button type="button" className="btn btn-outline btn-sm" onClick={toggleAvailability}>
            <Icon name={data.partner.is_available ? 'check' : 'clock'} size={15} />
            {data.partner.is_available ? t('delivery.available') : t('delivery.unavailable')}
          </button>
        </div>
      </div>

      {!verified && <Notice tone="warn" icon="shield">{t('delivery.verification_note')}</Notice>}

      <div className="stat-grid mt-2">
        <div className="stat stat-accent"><div className="stat-value">{data.completed}</div><div className="stat-label">{t('delivery.completed')}</div></div>
        <div className="stat"><div className="stat-value">{new Intl.NumberFormat('fr-FR').format(data.earnings)}</div><div className="stat-label">{t('delivery.total_earnings')} (FCFA)</div></div>
        <div className="stat"><div className="stat-value">{data.active}</div><div className="stat-label">{t('delivery.active_jobs')}</div></div>
      </div>

      <ErrorNote code={error} />

      <div className="split mt-3">
        <div className="stack">
          <div className="card card-pad">
            <h3 className="mb-2">{t('delivery.open_requests')}</h3>
            {open.length === 0 ? <p className="small muted">{t('delivery.no_requests')}</p> : (
              <div className="stack-sm">
                {open.map((request) => (
                  <div key={request.id} className="card card-pad card-flat">
                    <div className="row-between" style={{ flexWrap: 'wrap' }}>
                      <div>
                        <strong className="small">{request.code}</strong>
                        <div className="tiny muted">{request.store_name} · {request.city_name} {request.zone_name ? `· ${request.zone_name}` : ''}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="bold" style={{ color: 'var(--green-800)' }}>{new Intl.NumberFormat('fr-FR').format(request.estimated_fee)} FCFA</div>
                        <div className="tiny muted">{t('delivery.your_share')}: {new Intl.NumberFormat('fr-FR').format(request.partner_share)} FCFA</div>
                      </div>
                    </div>
                    <div className="row-wrap mt-2">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => accept(request)} disabled={!verified}>
                        {t('delivery.accept_job')}
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => decline(request)}>
                        {t('delivery.decline_job')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h3 className="mb-2">{t('delivery.my_deliveries')}</h3>
            {mine.length === 0 ? <p className="small muted">{t('delivery.no_requests')}</p> : (
              <div className="stack-sm">
                {mine.map((request) => (
                  <div key={request.id} className="card card-pad card-flat">
                    <div className="row-between">
                      <div>
                        <strong className="small">{request.code}</strong>
                        <div className="tiny muted">{request.store_name}</div>
                      </div>
                      <Badge tone={request.status === 'delivered' ? 'green' : request.status === 'accepted' ? 'blue' : 'gold'}>
                        {t(`delivery.status_${request.status}`)}
                      </Badge>
                    </div>
                    <div className="tiny muted mt-1">
                      {request.address_snapshot?.line1 || request.customer_address || ''}
                    </div>
                    <div className="row-wrap mt-2">
                      {request.status === 'accepted' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => updateStatus(request, 'picked_up')}>
                          {t('delivery.pickup_order')}
                        </button>
                      )}
                      {request.status === 'picked_up' && (
                        <button type="button" className="btn btn-gold btn-sm" onClick={() => updateStatus(request, 'delivered', 'delivered')}>
                          {t('delivery.mark_delivered')}
                        </button>
                      )}
                      {request.status === 'delivered' && (
                        <span className="tiny muted">{t('delivery.delivered_ok')} · {new Intl.NumberFormat('fr-FR').format(request.partner_share)} FCFA</span>
                      )}
                      <Link to={`/odana/${request.order_id}`} className="btn btn-ghost btn-sm">{t('common.view')}</Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <aside className="sticky-side stack">
          <div className="card card-pad stack">
            <h3>{t('delivery.profile')}</h3>
            <Field label={t('delivery.vehicle')}>
              <Select value={form.vehicle_type} onChange={(e) => setForm((p) => ({ ...p, vehicle_type: e.target.value }))}>
                {VEHICLES.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
              </Select>
            </Field>
            <Field label={t('delivery.vehicle_model')}>
              <input className="input" value={form.vehicle_model} onChange={(e) => setForm((p) => ({ ...p, vehicle_model: e.target.value }))} />
            </Field>
            <Field label={t('delivery.plate')}>
              <input className="input" value={form.vehicle_plate} onChange={(e) => setForm((p) => ({ ...p, vehicle_plate: e.target.value }))} placeholder="NL-4821" />
            </Field>
            <Field label={t('market.city')}>
              <Select value={form.city_id} onChange={(e) => setForm((p) => ({ ...p, city_id: e.target.value }))}>
                {cities.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name}</option>)}
              </Select>
            </Field>
            <Field label={t('delivery.zone')}>
              <input className="input" value={form.zone} onChange={(e) => setForm((p) => ({ ...p, zone: e.target.value }))} placeholder="Goudel – Saga" />
            </Field>
            <button type="button" className="btn btn-primary btn-block" onClick={saveProfile} disabled={busy}>
              {t('common.save')}
            </button>
          </div>

          <div className="card card-pad">
            <h4 className="mb-1">{t('delivery.earnings')}</h4>
            <div className="stat-value">{new Intl.NumberFormat('fr-FR').format(data.earnings)} FCFA</div>
            <div className="tiny muted">{t('delivery.completed')}: {data.completed}</div>
            <div className="divider mt-2" />
            <div className="stack-sm">
              {(data.history || []).slice(0, 6).map((row) => (
                <div key={row.id} className="row-between tiny">
                  <span className="muted">{row.code}</span>
                  <span className="bold">{new Intl.NumberFormat('fr-FR').format(row.partner_share)} FCFA</span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
