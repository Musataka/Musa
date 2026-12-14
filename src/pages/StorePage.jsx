import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { get } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useFavorites } from '../lib/useFavorites.js'
import { useI18n } from '../i18n/index.jsx'
import { ProductCard, ServiceCard } from '../components/cards.jsx'
import { Badge, Empty, Icon, Loading, Price, Rating, Stars, Tabs, localized } from '../components/ui.jsx'

const DAYS = ['Lahadi', 'Litinin', 'Talata', 'Laraba', 'Alhamis', 'Jummaʼa', 'Asabar']
const DAYS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']

export default function StorePage() {
  const { slug } = useParams()
  const { t, locale } = useI18n()
  const { user } = useSession()
  const { ids, toggle } = useFavorites()
  const [store, setStore] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('products')

  useEffect(() => {
    let alive = true
    setLoading(true)
    get(`/stores/${slug}`)
      .then((res) => { if (alive) setStore(res) })
      .catch(() => { if (alive) setStore(null) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [slug])

  if (loading) return <Loading />
  if (!store) {
    return (
      <div className="container page">
        <Empty icon="store" title={t('errors.store_not_found')}
          action={<Link to="/kasuwa?tab=stores" className="btn btn-primary">{t('market.tab_stores')}</Link>} />
      </div>
    )
  }

  const hours = Array.isArray(store.opening_hours) ? store.opening_hours : []
  const today = new Date().getDay()

  return (
    <div className="container page">
      <div className="store-hero card" style={{ overflow: 'hidden' }}>
        <img className="store-hero-cover" src={store.cover_url || `/api/art/cover-${store.slug}.svg?w=1200&h=460`} alt="" />
        <div className="store-hero-body">
          <div className="s-logo" style={{ marginTop: -34 }}>
            <img src={store.logo_url || `/api/art/store-${store.slug}.svg?mono=NL`} alt="" />
          </div>
          <div className="grow" style={{ minWidth: 200 }}>
            <div className="row-wrap" style={{ marginBottom: 4 }}>
              {store.verification_status === 'verified'
                ? <Badge tone="green"><Icon name="shield" size={11} /> {t('common.verified')}</Badge>
                : <Badge tone="muted">{t('common.pending')}</Badge>}
              <Badge tone={store.is_open ? 'green' : 'muted'} dot>
                {store.is_open ? t('store.open_now') : t('store.closed_now')}
              </Badge>
              {store.delivery_available && <Badge tone="blue"><Icon name="truck" size={11} /> {t('product.delivery_available')}</Badge>}
            </div>
            <h1 style={{ fontSize: 'clamp(1.5rem, 3.4vw, 2.2rem)' }}>{store.name}</h1>
            <div className="store-meta mt-1">
              <span><Icon name="pin" size={13} /> {store.area_name ? `${store.area_name}, ` : ''}{store.city_name}</span>
              {store.category_ha && <span>{localized(locale, store.category_ha, store.category_fr)}</span>}
              <span><Rating value={store.rating} count={store.rating_count} /></span>
            </div>
          </div>
          <div className="row-wrap">
            {store.phone && <a href={`tel:${store.phone}`} className="btn btn-outline btn-sm"><Icon name="phone" size={15} /> {t('store.call')}</a>}
            {store.whatsapp && (
              <a href={`https://wa.me/${String(store.whatsapp).replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                <Icon name="whatsapp" size={15} /> {t('store.whatsapp')}
              </a>
            )}
            <Link to={user ? `/sako?store=${store.id}` : '/shiga'} className="btn btn-primary btn-sm">
              <Icon name="message" size={15} /> {t('store.message')}
            </Link>
          </div>
        </div>
      </div>

      <div className="split mt-3">
        <div>
          <Tabs
            items={[
              { id: 'products', label: `${t('store.products')} (${store.products.length})` },
              { id: 'services', label: `${t('store.services')} (${store.services.length})` },
              { id: 'reviews', label: `${t('store.reviews')} (${store.reviews.length})` },
              { id: 'about', label: t('store.about') }
            ]}
            value={tab}
            onChange={setTab}
          />

          <div className="mt-2">
            {tab === 'products' && (
              store.products.length === 0
                ? <Empty icon="box" title={t('store.no_products')} />
                : (
                  <div className="grid-cards">
                    {store.products.map((product) => (
                      <ProductCard key={product.id} product={product} favorite={ids.has(product.id)} onToggleFavorite={toggle} />
                    ))}
                  </div>
                )
            )}
            {tab === 'services' && (
              store.services.length === 0
                ? <Empty icon="spark" title={t('store.no_services')} />
                : (
                  <div className="grid-cards">
                    {store.services.map((service) => (
                      <ServiceCard key={service.id} service={{ ...service, store_name: store.name, store_slug: store.slug, store_rating: store.rating, city_name: store.city_name }} />
                    ))}
                  </div>
                )
            )}
            {tab === 'reviews' && (
              store.reviews.length === 0
                ? <Empty icon="star" title={t('product.no_reviews')} />
                : (
                  <div className="stack">
                    {store.reviews.map((review) => (
                      <div key={review.id} className="card card-pad">
                        <div className="row-between">
                          <strong className="small">{review.author}</strong>
                          <Stars value={review.rating} />
                        </div>
                        {review.comment && <p className="small muted mt-1">{review.comment}</p>}
                      </div>
                    ))}
                  </div>
                )
            )}
            {tab === 'about' && (
              <div className="card card-pad">
                <h3 className="mb-1">{t('store.about')}</h3>
                <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>
                  {localized(locale, store.description, store.description_fr) || '—'}
                </p>
              </div>
            )}
          </div>
        </div>

        <aside className="sticky-side stack">
          <div className="card card-pad">
            <h4 className="mb-1">{t('store.hours')}</h4>
            <div className="hours-list">
              {DAYS.map((day, index) => {
                const slot = hours.find((h) => Number(h.day) === index)
                return (
                  <div key={day} className={`hours-row ${index === today ? 'today' : ''}`}>
                    <span>{locale === 'fr' ? DAYS_FR[index] : day}</span>
                    <span>{slot ? `${slot.open} – ${slot.close}` : '—'}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="card card-pad stack-sm">
            <h4>{t('store.contact')}</h4>
            <div className="small muted row"><Icon name="pin" size={15} /> {store.address || `${store.area_name}, ${store.city_name}`}</div>
            {store.phone && <div className="small muted row"><Icon name="phone" size={15} /> {store.phone}</div>}
            {store.delivery_available && (
              <div className="small muted row">
                <Icon name="truck" size={15} />
                {store.delivery_fee ? <span>{t('store.delivery_from')} <Price value={store.delivery_fee} /></span> : t('product.delivery_available')}
              </div>
            )}
            {store.pickup_available && <div className="small muted row"><Icon name="store" size={15} /> {t('store.pickup_available')}</div>}
          </div>
        </aside>
      </div>
    </div>
  )
}
