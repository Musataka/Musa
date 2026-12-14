import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { get, post } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Badge, Empty, ErrorNote, Field, Icon, Loading, Modal, Notice, localized } from '../components/ui.jsx'

const PAY_KEY = { month: 'jobs.pay_per_month', day: 'jobs.pay_per_day', hour: 'jobs.pay_per_hour', week: 'jobs.pay_per_week' }

export default function JobDetail() {
  const { id } = useParams()
  const { t, locale } = useI18n()
  const { user, showToast } = useSession()
  const [job, setJob] = useState(null)
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(null)
  const [message, setMessage] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () => get(`/jobs/${id}`).then(setJob).catch(() => setJob(null))

  useEffect(() => { load().finally(() => setLoading(false)) }, [id])

  if (loading) return <Loading />
  if (!job) {
    return (
      <div className="container page">
        <Empty icon="work" title={t('errors.job_not_found')}
          action={<Link to="/ayyuka" className="btn btn-primary">{t('jobs.title')}</Link>} />
      </div>
    )
  }

  const format = (v) => new Intl.NumberFormat('fr-FR').format(Number(v || 0))

  const apply = async () => {
    setError('')
    setBusy(true)
    try {
      await post(`/jobs/${job.id}/apply`, { message })
      await load()
      setModal(null)
      showToast(t('jobs.applied_ok'))
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  const report = async () => {
    setError('')
    setBusy(true)
    try {
      await post(`/jobs/${job.id}/report`, { reason, details: '' })
      setModal(null)
      showToast(t('jobs.report_sent'))
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container page">
      <div className="breadcrumb mb-2">
        <Link to="/ayyuka">{t('jobs.title')}</Link> <Icon name="chevron" size={12} /> <span>{job.city_name}</span>
      </div>

      <div className="split">
        <div className="stack">
          <div className="card card-pad">
            <div className="row-wrap mb-1">
              {job.verification_status === 'verified'
                ? <Badge tone="green"><Icon name="shield" size={11} /> {t('jobs.verified_employer')}</Badge>
                : <Badge tone="muted">{t('jobs.unverified_employer')}</Badge>}
              <Badge tone={job.employment_type === 'full_time' ? 'green' : 'blue'}>{t(`jobs.${job.employment_type}`)}</Badge>
              {job.category_ha && <Badge>{localized(locale, job.category_ha, job.category_fr)}</Badge>}
            </div>
            <h1 style={{ fontSize: 'clamp(1.5rem, 3.6vw, 2.2rem)' }}>{localized(locale, job.title, job.title_fr)}</h1>
            <div className="row-wrap small muted mt-2">
              <span><Icon name="pin" size={14} /> {job.area_name ? `${job.area_name}, ` : ''}{job.city_name}</span>
              <span><Icon name="money" size={14} /> {format(job.pay_min)} – {format(job.pay_max)} FCFA {t(PAY_KEY[job.pay_period] || PAY_KEY.month)}</span>
              {job.deadline && <span><Icon name="clock" size={14} /> {new Date(job.deadline).toLocaleDateString('fr-FR')}</span>}
            </div>

            {job.description && (
              <>
                <h3 className="mt-3 mb-1">{t('common.description')}</h3>
                <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{job.description}</p>
              </>
            )}

            {(job.skills || []).length > 0 && (
              <>
                <h3 className="mt-3 mb-1">{t('jobs.skills')}</h3>
                <div className="row-wrap">
                  {job.skills.map((skill) => <Badge key={skill} tone="gold">{skill}</Badge>)}
                </div>
              </>
            )}
          </div>

          <Notice tone="warn" icon="shield">{t('jobs.disclaimer')}</Notice>
        </div>

        <aside className="sticky-side stack">
          <div className="card card-pad stack">
            <h3>{t('jobs.apply')}</h3>
            <div className="small muted">{t('jobs.posted_by')}: {job.poster_name || 'NomaLink'}</div>
            {job.contact_value && (
              <div className="small">
                <span className="muted">{t('jobs.contact_method')}:</span> <strong>{job.contact_value}</strong>
              </div>
            )}
            {user ? (
              <button type="button" className="btn btn-primary btn-block" disabled={job.applied || job.posted_by === user.id}
                onClick={() => setModal('apply')}>
                {job.applied ? t('jobs.applied') : t('jobs.apply')}
              </button>
            ) : (
              <Link to="/shiga" className="btn btn-primary btn-block">{t('auth.login_button')}</Link>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModal('report')} disabled={!user}>
              <Icon name="flag" size={14} /> {t('jobs.report_job')}
            </button>
          </div>
        </aside>
      </div>

      <Modal open={modal === 'apply'} onClose={() => setModal(null)} title={t('jobs.send_application')}>
        <div className="stack">
          <Field label={t('jobs.apply_message')}>
            <textarea className="textarea" value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          <ErrorNote code={error} />
          <button type="button" className="btn btn-primary btn-block" onClick={apply} disabled={busy}>{t('jobs.send_application')}</button>
        </div>
      </Modal>

      <Modal open={modal === 'report'} onClose={() => setModal(null)} title={t('jobs.report_job')}>
        <div className="stack">
          <Field label={t('jobs.report_reason')} required>
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="fraud" />
          </Field>
          <ErrorNote code={error} />
          <button type="button" className="btn btn-danger btn-block" onClick={report} disabled={busy}>{t('common.submit')}</button>
        </div>
      </Modal>
    </div>
  )
}
