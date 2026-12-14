import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../i18n/index.jsx'
import { Icon } from '../components/ui.jsx'

const DOCS = {
  sharudda: { title: 'help.terms', body: 'help.terms_body', points: [
    'Mu yi amfani da dandali cikin gaskiya; kada a buga bayanan ƙarya.',
    'Mai shago shi ne ke da alhakin ingancin kayan da yake sayarwa.',
    'Ana iya dakatar da asusu idan an sami cin zarafi ko yaudara.',
    'Kowane oda yana ƙarƙashin sharuɗɗan da aka nuna a lokacin siya.'
  ] },
  sirri: { title: 'help.privacy', body: 'help.privacy_body', points: [
    'Muna tattara suna, waya, imel da adireshin da kake bayarwa don gudanar da oda.',
    'Ba ma sayar da bayananka ga wasu kamfanoni.',
    'Kana iya goge asusunka a shafin Profile a kowane lokaci.',
    'Ana adana bayanan biya a matsayin demo a wannan sigar.'
  ] },
  mayarwa: { title: 'help.refund_policy', body: 'help.refund_body', points: [
    'Buɗe ƙara cikin kwanaki 3 bayan an isar da oda.',
    'Za a duba hoton kaya da shaidar isarwa kafin a yanke hukunci.',
    'Idan an amince, ana mayar da kuɗi ta hanyar da aka biya.',
    'Kuɗin isarwa ba ya dawowa sai idan kuskuren daga mai kai kaya ne.'
  ] }
}

export default function Legal() {
  const { doc } = useParams()
  const { t } = useI18n()
  const info = DOCS[doc] || DOCS.sharudda

  return (
    <div className="container page">
      <div className="breadcrumb mb-2">
        <Link to="/taimako">{t('help.title')}</Link> <Icon name="chevron" size={12} /> <span>{t(info.title)}</span>
      </div>
      <article className="legal card card-pad">
        <h1 style={{ fontSize: 'clamp(1.5rem, 3.6vw, 2.1rem)' }}>{t(info.title)}</h1>
        <p className="tiny muted mt-1">{t('help.last_updated')}: 14/12/2026</p>
        <p className="mt-2">{t(info.body)}</p>
        <h2>{t('common.details')}</h2>
        <ul>
          {info.points.map((point) => <li key={point}>{point}</li>)}
        </ul>
        <div className="row-wrap mt-3">
          <Link to="/taimako" className="btn btn-outline btn-sm">{t('help.title')}</Link>
          <Link to="/taimako/sharudda" className="btn btn-ghost btn-sm">{t('help.terms')}</Link>
          <Link to="/taimako/sirri" className="btn btn-ghost btn-sm">{t('help.privacy')}</Link>
          <Link to="/taimako/mayarwa" className="btn btn-ghost btn-sm">{t('help.refund_policy')}</Link>
        </div>
      </article>
    </div>
  )
}
