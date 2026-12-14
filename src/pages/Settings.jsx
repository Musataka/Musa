import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get, post } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Icon, Select } from '../components/ui.jsx'

export default function Settings() {
  const { t, locale, setLocale } = useI18n()
  const { location, chooseLocation, cities, settings } = useSession()
  const [notifications, setNotifications] = useState([])
  const [cityId, setCityId] = useState(location?.city_id || cities[0]?.id || '')

  useEffect(() => {
    get('/auth/notifications').then((data) => setNotifications(data.items)).catch(() => {})
  }, [])

  const city = cities.find((c) => String(c.id) === String(cityId))

  const applyLocation = (nextCityId, neighborhoodId = null) => {
    const next = cities.find((c) => String(c.id) === String(nextCityId))
    setCityId(nextCityId)
    chooseLocation({ country: 'NE', city_id: Number(nextCityId), city: next?.name ?? null, neighborhood_id: neighborhoodId })
  }

  return (
    <div className="container page">
      <h1 className="mb-3" style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>{t('settings.title')}</h1>

      <div className="split">
        <div className="stack">
          <div className="card card-pad stack">
            <h3>{t('common.language')}</h3>
            <div className="segmented" style={{ width: 'fit-content' }}>
              <button type="button" className={locale === 'ha' ? 'active' : ''} onClick={() => setLocale('ha')}>Hausa</button>
              <button type="button" className={locale === 'fr' ? 'active' : ''} onClick={() => setLocale('fr')}>Français</button>
            </div>
            <p className="tiny muted">English · العربية — {t('common.optional')}</p>
          </div>

          <div className="card card-pad stack">
            <h3>{t('profile.location')}</h3>
            <div className="form-grid cols-2">
              <label className="field">
                <span className="label">{t('common.city')}</span>
                <Select value={cityId} onChange={(e) => applyLocation(e.target.value)}>
                  {cities.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name}</option>)}
                </Select>
              </label>
              <label className="field">
                <span className="label">{t('common.area')}</span>
                <Select value={location?.neighborhood_id || ''}
                  onChange={(e) => applyLocation(cityId, e.target.value ? Number(e.target.value) : null)}>
                  <option value="">—</option>
                  {(city?.neighborhoods || []).map((n) => <option key={n.id} value={n.id}>{locale === 'fr' ? n.name_fr : n.name}</option>)}
                </Select>
              </label>
            </div>
            <p className="tiny muted">{t('market.distance_note')}</p>
          </div>

          <div className="card card-pad stack">
            <div className="row-between">
              <h3>{t('settings.notifications')}</h3>
              <button type="button" className="btn btn-ghost btn-sm"
                onClick={async () => { await post('/auth/notifications/read', {}); setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() }))) }}>
                {t('common.mark_read')}
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="small muted">{t('common.no_notifications')}</p>
            ) : (
              <div className="stack-sm">
                {notifications.slice(0, 12).map((note) => (
                  <div key={note.id} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                    <span style={{ width: 32, height: 32, borderRadius: 10, background: note.read_at ? 'var(--sand-soft)' : 'var(--gold-soft)', display: 'grid', placeItems: 'center', color: 'var(--green-800)', flex: 'none' }}>
                      <Icon name="bell" size={16} />
                    </span>
                    <div className="grow">
                      <div className="small bold">{note.title}</div>
                      {note.body && <div className="tiny muted">{note.body}</div>}
                      <div className="tiny muted">{new Date(note.created_at).toLocaleString('fr-FR')}</div>
                    </div>
                    {note.link && <Link to={note.link} className="btn btn-ghost btn-sm">{t('common.view')}</Link>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <aside className="sticky-side stack">
          <div className="card card-pad stack-sm">
            <h4>{t('help.contact')}</h4>
            <a href={`tel:${settings.support_phone || ''}`} className="row small"><Icon name="phone" size={15} /> {settings.support_phone || '—'}</a>
            <a href={`https://wa.me/${String(settings.support_whatsapp || '').replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="row small">
              <Icon name="whatsapp" size={15} /> WhatsApp
            </a>
          </div>
          <div className="card card-pad stack-sm">
            <h4>{t('help.title')}</h4>
            <Link to="/taimako" className="small">{t('help.faq')}</Link>
            <Link to="/taimako/sharudda" className="small">{t('help.terms')}</Link>
            <Link to="/taimako/sirri" className="small">{t('help.privacy')}</Link>
            <Link to="/taimako/mayarwa" className="small">{t('help.refund_policy')}</Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
