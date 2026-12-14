import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { ErrorNote, Field, Icon, Input, Select } from '../components/ui.jsx'

const DEMO = [
  ['customer@nomalink.ne', 'auth.role_customer'],
  ['amina@nomalink.ne', 'auth.role_seller'],
  ['delivery@nomalink.ne', 'auth.role_delivery'],
  ['admin@nomalink.ne', 'nav.admin']
]

export default function Auth() {
  const { t, locale } = useI18n()
  const { login, register, cities } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [mode, setMode] = useState(params.get('mode') === 'register' ? 'register' : 'login')
  const [role, setRole] = useState(params.get('role') || 'customer')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    identifier: '', password: '', full_name: '', email: '', phone: '',
    city_id: cities[0]?.id ?? '', neighborhood_id: ''
  })

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))
  const city = cities.find((c) => String(c.id) === String(form.city_id))

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(form.identifier.trim(), form.password)
      } else {
        await register({
          full_name: form.full_name,
          email: form.email || null,
          phone: form.phone || null,
          password: form.password,
          role,
          locale,
          city_id: form.city_id ? Number(form.city_id) : null,
          neighborhood_id: form.neighborhood_id ? Number(form.neighborhood_id) : null
        })
      }
      navigate(role === 'seller' ? '/seller' : role === 'delivery' ? '/delivery' : '/dashboard')
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container page">
      <div style={{ maxWidth: 520, margin: '10px auto' }} className="stack">
        <div className="center">
          <h1 style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>
            {mode === 'login' ? t('auth.login_title') : t('auth.register_title')}
          </h1>
          <p className="small muted mt-1">
            {mode === 'login' ? t('auth.login_sub') : t('auth.register_sub')}
          </p>
        </div>

        <div className="card card-pad stack">
          {mode === 'register' && (
            <div>
              <span className="label">{t('common.role')}</span>
              <div className="segmented mt-1" style={{ width: '100%' }}>
                {['customer', 'seller', 'delivery'].map((item) => (
                  <button key={item} type="button" className={role === item ? 'active' : ''}
                    style={{ flex: 1 }} onClick={() => setRole(item)}>
                    {t(`auth.role_${item}`)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form className="stack" onSubmit={submit}>
            {mode === 'login' ? (
              <>
                <Field label={t('auth.identifier')} required>
                  <Input value={form.identifier} onChange={set('identifier')} autoComplete="username"
                    placeholder={t('auth.identifier_ph')} required />
                </Field>
                <Field label={t('auth.password')} required>
                  <Input type="password" value={form.password} onChange={set('password')} autoComplete="current-password" required />
                </Field>
              </>
            ) : (
              <>
                <Field label={t('auth.full_name')} required>
                  <Input value={form.full_name} onChange={set('full_name')} autoComplete="name" required minLength={2} />
                </Field>
                <div className="form-grid cols-2">
                  <Field label={t('common.email')}>
                    <Input type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="nom@exemple.ne" />
                  </Field>
                  <Field label={t('common.phone')}>
                    <Input value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="+227 90 00 00 00" />
                  </Field>
                </div>
                <Field label={t('auth.password')} hint={t('auth.password_hint')} required>
                  <Input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" minLength={8} required />
                </Field>
                <div className="form-grid cols-2">
                  <Field label={t('common.city')}>
                    <Select value={form.city_id} onChange={(e) => setForm((prev) => ({ ...prev, city_id: e.target.value, neighborhood_id: '' }))}>
                      {cities.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name}</option>)}
                    </Select>
                  </Field>
                  <Field label={t('common.area')}>
                    <Select value={form.neighborhood_id} onChange={set('neighborhood_id')}>
                      <option value="">—</option>
                      {(city?.neighborhoods || []).map((n) => (
                        <option key={n.id} value={n.id}>{locale === 'fr' ? n.name_fr : n.name}</option>
                      ))}
                    </Select>
                  </Field>
                </div>
              </>
            )}

            <ErrorNote code={error} />

            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
              {busy ? t('common.loading') : mode === 'login' ? t('auth.login_button') : t('auth.register_button')}
            </button>
          </form>

          <div className="center small muted">
            {mode === 'login' ? t('auth.no_account') : t('auth.already_account')}{' '}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>
              {mode === 'login' ? t('auth.create_account') : t('auth.login_button')}
            </button>
          </div>
        </div>

        {mode === 'login' && (
          <div className="card card-pad card-sand">
            <div className="row-between mb-1">
              <strong className="small">{t('auth.demo_accounts')}</strong>
              <span className="tiny muted">{t('auth.demo_hint')}</span>
            </div>
            <div className="row-wrap">
              {DEMO.map(([email, labelKey]) => (
                <button key={email} type="button" className="chip"
                  onClick={() => setForm((prev) => ({ ...prev, identifier: email, password: 'Demo1234!' }))}>
                  <Icon name="user" size={14} /> {t(labelKey)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="center tiny muted">
          <Link to="/taimako/sharudda">{t('help.terms')}</Link> · <Link to="/taimako/sirri">{t('help.privacy')}</Link>
        </div>
      </div>
    </div>
  )
}
