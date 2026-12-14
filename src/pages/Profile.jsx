import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { del, patch, post } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { ErrorNote, Field, Icon, Notice, Select } from '../components/ui.jsx'

export default function Profile() {
  const { t, locale, setLocale } = useI18n()
  const { user, cities, refresh, logout, showToast } = useSession()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    full_name: user?.full_name || '', email: user?.email || '', phone: user?.phone || '',
    city_id: user?.city_id || '', neighborhood_id: user?.neighborhood_id || ''
  })
  const [passwords, setPasswords] = useState({ current_password: '', new_password: '' })
  const [error, setError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const city = cities.find((c) => String(c.id) === String(form.city_id))

  const save = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await patch('/auth/me', {
        full_name: form.full_name,
        email: form.email || null,
        phone: form.phone || null,
        city_id: form.city_id ? Number(form.city_id) : null,
        neighborhood_id: form.neighborhood_id ? Number(form.neighborhood_id) : null,
        locale
      })
      await refresh()
      showToast(t('common.saved'))
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  const changePassword = async (e) => {
    e.preventDefault()
    setPasswordError('')
    try {
      await post('/auth/me/password', passwords)
      setPasswords({ current_password: '', new_password: '' })
      showToast(t('profile.password_updated'))
    } catch (err) {
      setPasswordError(err.code || 'request_failed')
    }
  }

  const deleteAccount = async () => {
    await del('/auth/me')
    await logout()
    navigate('/')
    showToast(t('auth.account_deleted'))
  }

  return (
    <div className="container page">
      <h1 className="mb-3" style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>{t('profile.title')}</h1>

      <div className="split">
        <div className="stack">
          <form className="card card-pad stack" onSubmit={save}>
            <h3>{t('profile.personal_info')}</h3>
            <Field label={t('auth.full_name')} required>
              <input className="input" value={form.full_name} onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))} required />
            </Field>
            <div className="form-grid cols-2">
              <Field label={t('common.email')}>
                <input className="input" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
              </Field>
              <Field label={t('common.phone')}>
                <input className="input" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
              </Field>
              <Field label={t('common.city')}>
                <Select value={form.city_id} onChange={(e) => setForm((p) => ({ ...p, city_id: e.target.value, neighborhood_id: '' }))}>
                  <option value="">—</option>
                  {cities.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name}</option>)}
                </Select>
              </Field>
              <Field label={t('common.area')}>
                <Select value={form.neighborhood_id} onChange={(e) => setForm((p) => ({ ...p, neighborhood_id: e.target.value }))}>
                  <option value="">—</option>
                  {(city?.neighborhoods || []).map((n) => <option key={n.id} value={n.id}>{locale === 'fr' ? n.name_fr : n.name}</option>)}
                </Select>
              </Field>
            </div>
            <ErrorNote code={error} />
            <button type="submit" className="btn btn-primary" disabled={busy}>{t('common.save')}</button>
          </form>

          <form className="card card-pad stack" onSubmit={changePassword}>
            <h3>{t('profile.change_password')}</h3>
            <Field label={t('profile.current_password')} required>
              <input className="input" type="password" value={passwords.current_password}
                onChange={(e) => setPasswords((p) => ({ ...p, current_password: e.target.value }))} required />
            </Field>
            <Field label={t('profile.new_password')} hint={t('auth.password_hint')} required>
              <input className="input" type="password" value={passwords.new_password} minLength={8}
                onChange={(e) => setPasswords((p) => ({ ...p, new_password: e.target.value }))} required />
            </Field>
            <ErrorNote code={passwordError} />
            <button type="submit" className="btn btn-outline">{t('profile.update_password')}</button>
          </form>
        </div>

        <aside className="sticky-side stack">
          <div className="card card-pad stack-sm">
            <h4>{t('profile.preferences')}</h4>
            <div className="row-between">
              <span className="small">{t('common.language')}</span>
              <select className="locale-select" value={locale} onChange={(e) => setLocale(e.target.value)}
                style={{ background: 'var(--sand-soft)', color: 'var(--ink)', border: '1px solid var(--line)' }}>
                <option value="ha">Hausa</option>
                <option value="fr">Français</option>
              </select>
            </div>
            <div className="row-between">
              <span className="small">{t('common.role')}</span>
              <span className="small bold">{t(`auth.role_${user?.role}`) || user?.role}</span>
            </div>
          </div>

          <div className="card card-pad stack-sm">
            <h4>{t('profile.danger_zone')}</h4>
            <Notice tone="danger" icon="shield">{t('auth.delete_warning')}</Notice>
            {!confirmDelete ? (
              <button type="button" className="btn btn-danger btn-block" onClick={() => setConfirmDelete(true)}>
                {t('auth.delete_account')}
              </button>
            ) : (
              <div className="stack-sm">
                <button type="button" className="btn btn-danger btn-block" onClick={deleteAccount}>
                  {t('auth.delete_account')}
                </button>
                <button type="button" className="btn btn-ghost btn-block" onClick={() => setConfirmDelete(false)}>
                  {t('common.cancel')}
                </button>
              </div>
            )}
          </div>

          <button type="button" className="btn btn-outline btn-block" onClick={async () => { await logout(); navigate('/') }}>
            <Icon name="logout" size={16} /> {t('nav.logout')}
          </button>
        </aside>
      </div>
    </div>
  )
}
