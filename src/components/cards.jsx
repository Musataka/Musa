import { Link } from 'react-router-dom'
import { useI18n } from '../i18n/index.jsx'
import { useSession } from '../lib/session.jsx'
import { Badge, Icon, Price, Rating, localized } from './ui.jsx'

const JOB_PAY = { month: 'jobs.pay_per_month', day: 'jobs.pay_per_day', hour: 'jobs.pay_per_hour', week: 'jobs.pay_per_week' }

export function ProductCard({ product, favorite, onToggleFavorite }) {
  const { t, locale } = useI18n()
  const { user } = useSession()
  return (
    <article className="card card-hover p-card">
      <Link to={`/kaya/${product.id}`} className="p-media" aria-label={product.name}>
        <img src={product.image || `/api/art/p${product.id}.svg`} alt="" loading="lazy" decoding="async" />
        {product.condition === 'used' && <span className="badge badge-muted p-flag">{t('common.used')}</span>}
        {product.store_verification === 'verified' && product.condition !== 'used' && (
          <span className="badge badge-green p-flag"><Icon name="shield" size={11} /> {t('common.verified')}</span>
        )}
      </Link>
      {user && (
        <button
          type="button"
          className="btn btn-light btn-icon p-fav"
          style={{ width: 36, height: 36, minHeight: 36 }}
          aria-pressed={Boolean(favorite)}
          aria-label={t('product.favorite')}
          onClick={() => onToggleFavorite?.(product)}
        >
          <Icon name="heart" size={17} filled={favorite} stroke={favorite ? 0 : 1.8}
            className={favorite ? 'text-gold' : ''} style={{ color: favorite ? 'var(--danger)' : 'var(--ink-soft)' }} />
        </button>
      )}
      <div className="p-body">
        <Link to={`/kaya/${product.id}`} className="p-title">{product.name}</Link>
        <Link to={`/shago/${product.store_slug}`} className="p-store">
          <Icon name="store" size={12} /> {product.store_name}
        </Link>
        <div className="row-between">
          <Price value={product.price} currency={product.currency} />
          <Rating value={product.rating} />
        </div>
      </div>
    </article>
  )
}

export function StoreCard({ store }) {
  const { t, locale } = useI18n()
  const category = localized(locale, store.category_ha, store.category_fr)
  return (
    <article className="card card-hover s-card">
      <Link to={`/shago/${store.slug}`} className="s-cover" aria-label={store.name}>
        <img src={store.cover_url || `/api/art/cover-${store.slug}.svg?w=900&h=400`} alt="" loading="lazy" />
        {store.is_open !== undefined && (
          <span className={`badge ${store.is_open ? 'badge-green' : 'badge-muted'}`}
            style={{ position: 'absolute', top: 10, left: 10 }}>
            {store.is_open ? t('common.open') : t('common.closed')}
          </span>
        )}
      </Link>
      <div className="s-body">
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <Link to={`/shago/${store.slug}`} className="s-logo">
            <img src={store.logo_url || `/api/art/store-${store.slug}.svg?mono=NL`} alt="" loading="lazy" />
          </Link>
          {store.verification_status === 'verified' && <Badge tone="green"><Icon name="shield" size={11} /> {t('common.verified')}</Badge>}
        </div>
        <Link to={`/shago/${store.slug}`} className="bold" style={{ color: 'var(--ink)', fontSize: '1rem' }}>{store.name}</Link>
        <div className="row-wrap tiny muted" style={{ gap: '4px 10px' }}>
          {category && <span>{category}</span>}
          {store.city_name && <span>· {store.city_name}</span>}
          {store.product_count !== undefined && <span>· {store.product_count} {t('store.products').toLowerCase()}</span>}
        </div>
        <div className="row-between">
          <Rating value={store.rating} count={store.rating_count} />
          {store.delivery_available && <span className="tiny muted"><Icon name="truck" size={13} /> {t('product.delivery_available')}</span>}
        </div>
      </div>
    </article>
  )
}

export function ServiceCard({ service }) {
  const { t, locale } = useI18n()
  return (
    <article className="card card-hover card-pad">
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <div className="section-eyebrow">{localized(locale, service.category_ha, service.category_fr) || t('store.services')}</div>
          <h4>{service.name}</h4>
          {service.description && <p className="small muted mt-1">{service.description}</p>}
        </div>
        <div className="avatar"><Icon name="spark" size={18} /></div>
      </div>
      <div className="row-between mt-2">
        <div className="tiny muted">
          {service.duration_min ? `${service.duration_min} ${t('common.minutes')}` : ''}
          {service.city_name ? ` · ${service.city_name}` : ''}
        </div>
        {service.price ? <Price value={service.price} /> : <span className="small muted">{service.price_note || t('services.from')}</span>}
      </div>
      <div className="row-between mt-1">
        <Link to={`/shago/${service.store_slug}`} className="small bold">{service.store_name}</Link>
        <Rating value={service.store_rating} />
      </div>
    </article>
  )
}

export function JobCard({ job }) {
  const { t, locale } = useI18n()
  const payKey = JOB_PAY[job.pay_period] || JOB_PAY.month
  const format = (v) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(v || 0))
  return (
    <Link to={`/ayyuka/${job.id}`} className="card card-hover card-pad" style={{ display: 'block', color: 'inherit' }}>
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <h4>{localized(locale, job.title, job.title_fr)}</h4>
          <div className="row-wrap tiny muted mt-1">
            {job.city_name && <span><Icon name="pin" size={12} /> {job.city_name}</span>}
            {job.area_name && <span>· {job.area_name}</span>}
            {job.category_ha && <span>· {localized(locale, job.category_ha, job.category_fr)}</span>}
          </div>
        </div>
        {job.verification_status === 'verified'
          ? <Badge tone="green"><Icon name="shield" size={11} /> {t('jobs.verified_employer')}</Badge>
          : <Badge tone="muted">{t('jobs.unverified_employer')}</Badge>}
      </div>
      <div className="row-between mt-2">
        <span className="bold" style={{ color: 'var(--green-800)' }}>
          {format(job.pay_min)} – {format(job.pay_max)} FCFA <span className="tiny muted">{t(payKey)}</span>
        </span>
        <Badge tone={job.employment_type === 'full_time' ? 'green' : 'blue'}>
          {t(`jobs.${job.employment_type}`)}
        </Badge>
      </div>
    </Link>
  )
}

export function CategoryTile({ category }) {
  const { locale } = useI18n()
  return (
    <Link to={`/kasuwa?category=${category.slug}`} className="card card-hover" style={{ padding: '16px 12px', textAlign: 'center', color: 'var(--ink)' }}>
      <div style={{
        width: 46, height: 46, borderRadius: 14, margin: '0 auto 10px',
        background: 'var(--sand-soft)', display: 'grid', placeItems: 'center', color: 'var(--green-700)'
      }}>
        <Icon name={category.icon || 'grid'} size={22} />
      </div>
      <div style={{ fontWeight: 700, fontSize: '0.86rem', lineHeight: 1.25 }}>
        {localized(locale, category.name_ha, category.name_fr)}
      </div>
      {category.product_count !== undefined && (
        <div className="tiny muted mt-1">{category.product_count}</div>
      )}
    </Link>
  )
}
