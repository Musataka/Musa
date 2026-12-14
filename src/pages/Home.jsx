import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { get } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useFavorites } from '../lib/useFavorites.js'
import { useI18n } from '../i18n/index.jsx'
import { CategoryTile, JobCard, ProductCard, ServiceCard, StoreCard } from '../components/cards.jsx'
import { Icon, SectionHead, Skeleton } from '../components/ui.jsx'

export default function Home() {
  const { t, locale } = useI18n()
  const { cities, location, chooseLocation } = useSession()
  const { ids, toggle } = useFavorites()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    get(`/home${location?.city_id ? `?city_id=${location.city_id}` : ''}`)
      .then((res) => { if (alive) setData(res) })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [location?.city_id])

  const submit = (e) => {
    e.preventDefault()
    navigate(`/kasuwa${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  }

  const titleParts = t('home.hero_title').split('. ')
  const lastPart = titleParts.pop()

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="stack">
            <span className="hero-kicker">
              <span style={{ width: 7, height: 7, borderRadius: 99, background: 'var(--gold)' }} />
              {t('home.hero_kicker')}
            </span>
            <h1>
              {titleParts.map((part) => `${part}. `)}
              <em>{lastPart}</em>
            </h1>
            <p className="hero-sub">{t('home.hero_sub')}</p>

            <form className="hero-search" onSubmit={submit} role="search">
              <Icon name="search" size={20} />
              <input value={q} onChange={(e) => setQ(e.target.value)}
                placeholder={t('home.search_placeholder')} aria-label={t('home.search_placeholder')} />
              <button type="submit" className="btn btn-gold">{t('common.search')}</button>
            </form>

            <div className="row-wrap">
              <label className="row" style={{ gap: 8, color: 'rgba(255,255,255,.9)', fontSize: '.86rem', fontWeight: 600 }}>
                <Icon name="pin" size={16} />
                <select
                  className="locale-select"
                  value={location?.city_id || ''}
                  onChange={(e) => {
                    const city = cities.find((c) => String(c.id) === e.target.value)
                    chooseLocation({ country: 'NE', city_id: city?.id ?? null, city: city?.name ?? null, neighborhood_id: null })
                  }}
                  aria-label={t('market.city')}
                >
                  {cities.map((city) => (
                    <option key={city.id} value={city.id}>{locale === 'fr' ? city.name_fr || city.name : city.name}</option>
                  ))}
                </select>
              </label>
              <Link to="/shiga?role=seller" className="btn btn-light btn-sm">{t('home.cta_sell')}</Link>
              <Link to="/ayyuka" className="btn btn-sm" style={{ background: 'rgba(255,255,255,.1)', color: '#fff', border: '1px solid rgba(255,255,255,.25)' }}>
                {t('home.cta_jobs')}
              </Link>
            </div>
          </div>

          <aside className="hero-panel">
            <div className="row-between" style={{ marginBottom: 6 }}>
              <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem' }}>{t('home.panel_title')}</strong>
              <Icon name="spark" size={18} />
            </div>
            {[
              ['home.panel_stores', data?.stats?.stores],
              ['home.panel_products', data?.stats?.products],
              ['home.panel_jobs', data?.stats?.jobs],
              ['home.panel_cities', data?.stats?.cities]
            ].map(([key, value]) => (
              <div className="hero-panel-row" key={key}>
                <span style={{ color: 'rgba(255,255,255,.82)' }}>{t(key)}</span>
                <strong>{value ?? '—'}</strong>
              </div>
            ))}
          </aside>
        </div>
      </section>

      <div className="container">
        <section className="section">
          <SectionHead eyebrow={t('home.categories_sub')} title={t('home.categories')} link="/categories" />
          {loading ? (
            <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))' }}>
              <Skeleton count={6} height={128} />
            </div>
          ) : (
            <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))' }}>
              {(data?.categories || []).slice(0, 10).map((category) => (
                <CategoryTile key={category.id} category={category} />
              ))}
            </div>
          )}
        </section>

        <section className="section">
          <SectionHead title={t('home.new_products')} eyebrow={t('home.new_products_sub')} link="/kasuwa" />
          {loading ? (
            <div className="grid-cards"><Skeleton count={4} height={280} /></div>
          ) : (
            <div className="grid-cards">
              {(data?.new_products || []).map((product) => (
                <ProductCard key={product.id} product={product} favorite={ids.has(product.id)} onToggleFavorite={toggle} />
              ))}
            </div>
          )}
        </section>

        <section className="section">
          <SectionHead title={t('home.nearby')} eyebrow={t('home.nearby_sub')} link="/kasuwa?tab=stores" />
          {loading ? (
            <div className="grid-cards"><Skeleton count={3} height={260} /></div>
          ) : (
            <div className="grid-cards">
              {(data?.stores || []).slice(0, 4).map((store) => <StoreCard key={store.id} store={store} />)}
            </div>
          )}
        </section>

        <section className="section">
          <SectionHead title={t('home.services')} eyebrow={t('home.services_sub')} link="/kasuwa?tab=services" />
          {loading ? (
            <div className="grid-cards"><Skeleton count={3} height={180} /></div>
          ) : (
            <div className="grid-cards">
              {(data?.services || []).map((service) => <ServiceCard key={service.id} service={service} />)}
            </div>
          )}
        </section>

        <section className="section">
          <SectionHead title={t('home.jobs')} eyebrow={t('home.jobs_sub')} link="/ayyuka" />
          <div className="grid-2">
            {(data?.jobs || []).map((job) => <JobCard key={job.id} job={job} />)}
          </div>
        </section>

        <section className="section">
          <div className="grid-2">
            <div className="card card-pad card-green">
              <div className="section-eyebrow" style={{ color: 'var(--gold)' }}>{t('nav.open_store')}</div>
              <h2>{t('home.cta_sell_title')}</h2>
              <p className="small mt-1" style={{ color: 'rgba(255,255,255,.82)' }}>{t('home.cta_sell_body')}</p>
              <Link to="/shiga?role=seller" className="btn btn-gold mt-2">{t('home.cta_sell')}</Link>
            </div>
            <div className="card card-pad card-sand">
              <div className="section-eyebrow">{t('nav.jobs')}</div>
              <h2>{t('home.cta_jobs_title')}</h2>
              <p className="small muted mt-1">{t('home.cta_jobs_body')}</p>
              <Link to="/ayyuka" className="btn btn-primary mt-2">{t('home.cta_jobs')}</Link>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="card card-pad" style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="section-eyebrow">{t('delivery.title')}</div>
              <h3>{t('home.cta_delivery_title')}</h3>
              <p className="small muted mt-1">{t('home.cta_delivery_body')}</p>
            </div>
            <Link to="/isarwa" className="btn btn-primary">{t('home.cta_delivery_btn')}</Link>
          </div>
        </section>

        <section className="section">
          <SectionHead title={t('home.verified')} eyebrow={t('home.verified_sub')} link="/kasuwa?tab=stores&verified=1" />
          <div className="grid-cards">
            {(data?.verified_stores || []).map((store) => <StoreCard key={store.id} store={store} />)}
          </div>
        </section>

        <section className="section">
          <h2 className="mb-2">{t('home.trust_title')}</h2>
          <div className="stat-grid">
            {[
              ['shield', 'home.trust_1', 'home.trust_1_body'],
              ['message', 'home.trust_2', 'home.trust_2_body'],
              ['spark', 'home.trust_3', 'home.trust_3_body']
            ].map(([icon, title, body]) => (
              <div key={title} className="stat">
                <div className="row" style={{ marginBottom: 8 }}>
                  <span style={{ width: 36, height: 36, borderRadius: 11, background: 'var(--green-100)', display: 'grid', placeItems: 'center', color: 'var(--green-700)' }}>
                    <Icon name={icon} size={18} />
                  </span>
                </div>
                <div className="bold">{t(title)}</div>
                <div className="small muted mt-1">{t(body)}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
