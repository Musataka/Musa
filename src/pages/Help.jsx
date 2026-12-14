import { Link } from 'react-router-dom'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Icon, Notice } from '../components/ui.jsx'

export default function Help() {
  const { t } = useI18n()
  const { settings, user } = useSession()

  const faqs = [
    ['help.faq_q1', 'help.faq_a1'],
    ['help.faq_q2', 'help.faq_a2'],
    ['help.faq_q3', 'help.faq_a3'],
    ['help.faq_q4', 'help.faq_a4']
  ]

  return (
    <div className="container page">
      <h1 style={{ fontSize: 'clamp(1.7rem, 4vw, 2.4rem)' }}>{t('help.title')}</h1>
      <p className="small muted mt-1 mb-3">{t('help.sub')}</p>

      <div className="split">
        <div className="stack">
          <div className="card card-pad">
            <h3 className="mb-1">{t('help.faq')}</h3>
            {faqs.map(([question, answer]) => (
              <details key={question} className="faq-item">
                <summary>
                  <span>{t(question)}</span>
                  <Icon name="chevron" size={16} />
                </summary>
                <p>{t(answer)}</p>
              </details>
            ))}
          </div>

          <div className="card card-pad">
            <h3 className="mb-2">{t('help.report')}</h3>
            <p className="small muted">{t('help.report_hint')}</p>
            <div className="row-wrap mt-2">
              <Link to={user ? '/odana' : '/shiga'} className="btn btn-outline btn-sm">{t('orders.title')}</Link>
              <Link to="/kasuwa?tab=stores" className="btn btn-outline btn-sm">{t('market.tab_stores')}</Link>
              <Link to="/ayyuka" className="btn btn-outline btn-sm">{t('jobs.title')}</Link>
            </div>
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
            <h4>{t('nav.help')}</h4>
            <Link to="/taimako/sharudda" className="row small"><Icon name="shield" size={15} /> {t('help.terms')}</Link>
            <Link to="/taimako/sirri" className="row small"><Icon name="shield" size={15} /> {t('help.privacy')}</Link>
            <Link to="/taimako/mayarwa" className="row small"><Icon name="money" size={15} /> {t('help.refund_policy')}</Link>
          </div>

          <Notice tone="warn" icon="shield">{t('jobs.disclaimer')}</Notice>
        </aside>
      </div>
    </div>
  )
}
