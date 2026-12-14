import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get, post } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { JobCard } from '../components/cards.jsx'
import { Empty, ErrorNote, Field, Icon, Loading, Modal, Notice, Pager, Select, Skeleton } from '../components/ui.jsx'

export default function Jobs() {
  const { t, locale } = useI18n()
  const { user, cities, categories, location, showToast } = useSession()
  const [data, setData] = useState({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [cityId, setCityId] = useState('')
  const [type, setType] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    title: '', description: '', category_id: '', city_id: location?.city_id || cities[0]?.id || '',
    pay_min: '', pay_max: '', pay_period: 'month', employment_type: 'full_time',
    skills: '', contact_method: 'whatsapp', contact_value: '', deadline: ''
  })

  const load = () => {
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), per_page: '12' })
    if (cityId) params.set('city_id', cityId)
    if (type) params.set('type', type)
    if (q) params.set('q', q)
    get(`/jobs?${params}`).then(setData).catch(() => setData({ items: [], total: 0 })).finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [page, cityId, type])

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await post('/jobs', {
        ...form,
        category_id: form.category_id || null,
        pay_min: form.pay_min || null,
        pay_max: form.pay_max || null,
        deadline: form.deadline || null,
        skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean)
      })
      setOpen(false)
      showToast(t('jobs.applied_ok'))
      load()
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container page">
      <div className="row-between mb-2" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 4vw, 2.4rem)' }}>{t('jobs.title')}</h1>
          <p className="small muted mt-1">{t('jobs.sub')}</p>
        </div>
        {user && <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
          <Icon name="plus" size={16} /> {t('jobs.post_job')}
        </button>}
      </div>

      <Notice tone="warn" icon="shield">{t('jobs.disclaimer')}</Notice>

      <div className="row-wrap mt-2 mb-2">
        <form className="row" onSubmit={(e) => { e.preventDefault(); setPage(1); load() }}
          style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 999, padding: '4px 4px 4px 14px', flex: '1 1 260px' }}>
          <Icon name="search" size={17} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('common.search')}
            style={{ border: 0, outline: 'none', flex: 1, minWidth: 0, minHeight: 40, background: 'transparent' }} />
        </form>
        <Select value={cityId} onChange={(e) => { setCityId(e.target.value); setPage(1) }}
          style={{ width: 'auto', minHeight: 44 }} aria-label={t('market.city')}>
          <option value="">{t('market.all_cities')}</option>
          {cities.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name}</option>)}
        </Select>
        <Select value={type} onChange={(e) => { setType(e.target.value); setPage(1) }}
          style={{ width: 'auto', minHeight: 44 }} aria-label={t('jobs.employment_type')}>
          <option value="">{t('common.all')}</option>
          <option value="full_time">{t('jobs.full_time')}</option>
          <option value="part_time">{t('jobs.part_time')}</option>
          <option value="contract">{t('jobs.contract')}</option>
        </Select>
      </div>

      {loading ? <div className="grid-2"><Skeleton count={4} height={150} /></div>
        : data.items.length === 0
          ? <Empty icon="work" title={t('jobs.no_jobs')} body={t('market.no_results_hint')} />
          : (
            <>
              <div className="grid-2">
                {data.items.map((job) => <JobCard key={job.id} job={job} />)}
              </div>
              <Pager page={page} total={data.total} perPage={12} onChange={setPage} />
            </>
          )}

      <Modal open={open} onClose={() => setOpen(false)} title={t('jobs.post_job')}>
        <form className="stack" onSubmit={submit}>
          <Field label={t('jobs.job_title')} required>
            <input className="input" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} required />
          </Field>
          <div className="form-grid cols-2">
            <Field label={t('common.category')}>
              <Select value={form.category_id} onChange={(e) => setForm((p) => ({ ...p, category_id: e.target.value }))}>
                <option value="">—</option>
                {categories.filter((c) => c.kind === 'job' || c.kind === 'both').map((c) => (
                  <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name_ha}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('market.city')} required>
              <Select value={form.city_id} onChange={(e) => setForm((p) => ({ ...p, city_id: e.target.value }))} required>
                {cities.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name}</option>)}
              </Select>
            </Field>
            <Field label={t('jobs.employment_type')}>
              <Select value={form.employment_type} onChange={(e) => setForm((p) => ({ ...p, employment_type: e.target.value }))}>
                <option value="full_time">{t('jobs.full_time')}</option>
                <option value="part_time">{t('jobs.part_time')}</option>
                <option value="contract">{t('jobs.contract')}</option>
              </Select>
            </Field>
            <Field label={t('jobs.deadline')}>
              <input className="input" type="date" value={form.deadline} onChange={(e) => setForm((p) => ({ ...p, deadline: e.target.value }))} />
            </Field>
            <Field label={`${t('jobs.pay_range')} (min)`}>
              <input className="input" type="number" inputMode="numeric" value={form.pay_min} onChange={(e) => setForm((p) => ({ ...p, pay_min: e.target.value }))} />
            </Field>
            <Field label={`${t('jobs.pay_range')} (max)`}>
              <input className="input" type="number" inputMode="numeric" value={form.pay_max} onChange={(e) => setForm((p) => ({ ...p, pay_max: e.target.value }))} />
            </Field>
          </div>
          <Field label={t('jobs.skills')} hint={t('jobs.skill_placeholder')}>
            <input className="input" value={form.skills} onChange={(e) => setForm((p) => ({ ...p, skills: e.target.value }))} />
          </Field>
          <Field label={t('common.description')}>
            <textarea className="textarea" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
          </Field>
          <div className="form-grid cols-2">
            <Field label={t('jobs.contact_method')}>
              <Select value={form.contact_method} onChange={(e) => setForm((p) => ({ ...p, contact_method: e.target.value }))}>
                <option value="whatsapp">WhatsApp</option>
                <option value="phone">{t('common.phone')}</option>
                <option value="email">{t('common.email')}</option>
              </Select>
            </Field>
            <Field label={t('common.phone')}>
              <input className="input" value={form.contact_value} onChange={(e) => setForm((p) => ({ ...p, contact_value: e.target.value }))} placeholder="+227 90 00 00 00" />
            </Field>
          </div>
          <ErrorNote code={error} />
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{t('common.submit')}</button>
        </form>
      </Modal>
    </div>
  )
}
