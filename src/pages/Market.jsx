import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { get, qs } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useFavorites } from '../lib/useFavorites.js'
import { useI18n } from '../i18n/index.jsx'
import { JobCard, ProductCard, ServiceCard, StoreCard } from '../components/cards.jsx'
import { Empty, Field, Icon, Pager, Select, Skeleton, Tabs } from '../components/ui.jsx'

const TABS = [
  { id: 'products', key: 'market.tab_products' },
  { id: 'stores', key: 'market.tab_stores' },
  { id: 'services', key: 'market.tab_services' },
  { id: 'jobs', key: 'market.tab_jobs' }
]

export default function Market() {
  const { t, locale } = useI18n()
  const { categories, cities, location } = useSession()
  const { ids, toggle } = useFavorites()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [showFilters, setShowFilters] = useState(false)

  const tab = params.get('tab') || 'products'
  const page = Number(params.get('page') || 1)
  const perPage = 12

  const filters = useMemo(() => ({
    q: params.get('q') || '',
    category: params.get('category') || '',
    city_id: params.get('city_id') || '',
    neighborhood_id: params.get('neighborhood_id') || '',
    min_price: params.get('min_price') || '',
    max_price: params.get('max_price') || '',
    rating: params.get('rating') || '',
    condition: params.get('condition') || '',
    sort: params.get('sort') || '',
    delivery: params.get('delivery') === '1',
    verified: params.get('verified') === '1',
    open_now: params.get('open_now') === '1',
    type: params.get('type') || ''
  }), [params])

  const city = cities.find((c) => String(c.id) === String(filters.city_id))

  const update = (patch, { resetPage = true } = {}) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (value === '' || value === false || value === null || value === undefined) next.delete(key)
      else next.set(key, value === true ? '1' : String(value))
    }
    if (resetPage) next.delete('page')
    setParams(next, { replace: true })
  }

  useEffect(() => {
    let alive = true
    setLoading(true)
    const common = {
      q: filters.q, category: filters.category, city_id: filters.city_id,
      neighborhood_id: filters.neighborhood_id, page, per_page: perPage
    }
    let url = '/products'
    if (tab === 'stores') {
      url = '/stores' + qs({ ...common, verified: filters.verified ? 1 : '', delivery: filters.delivery ? 1 : '', open_now: filters.open_now ? 1 : '', sort: filters.sort, rating: filters.rating })
    } else if (tab === 'services') {
      url = '/services' + qs(common)
    } else if (tab === 'jobs') {
      url = '/jobs' + qs({ q: filters.q, city_id: filters.city_id, category: filters.category, type: filters.type, page, per_page: perPage })
    } else {
      url = '/products' + qs({
        ...common, min_price: filters.min_price, max_price: filters.max_price, rating: filters.rating,
        condition: filters.condition, sort: filters.sort, delivery: filters.delivery ? 1 : '',
        verified: filters.verified ? 1 : '', open_now: filters.open_now ? 1 : ''
      })
    }
    get(url)
      .then((res) => { if (alive) setData(res) })
      .catch(() => { if (alive) setData({ items: [], total: 0 }) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [tab, page, filters])

  const activeCount = ['category', 'city_id', 'neighborhood_id', 'min_price', 'max_price', 'rating', 'condition', 'delivery', 'verified', 'open_now']
    .filter((key) => params.get(key)).length

  return (
    <div className="container page">
      <div className="stack">
        <div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 4vw, 2.4rem)' }}>{t('market.title')}</h1>
          <p className="small muted mt-1">{t('market.distance_note')}</p>
        </div>

        <form
          className="row"
          onSubmit={(e) => { e.preventDefault(); const value = e.currentTarget.elements.q.value; update({ q: value }) }}
          style={{ background: '#fff', border: '1px solid var(--line)', borderRadius: 999, padding: '5px 5px 5px 16px' }}
        >
          <Icon name="search" size={19} />
          <input name="q" defaultValue={filters.q} placeholder={t('market.search_placeholder')}
            aria-label={t('common.search')}
            style={{ border: 0, outline: 'none', flex: 1, minWidth: 0, minHeight: 44, fontSize: '1rem', background: 'transparent' }} />
          <button type="submit" className="btn btn-primary btn-sm">{t('common.search')}</button>
        </form>

        <Tabs items={TABS.map((item) => ({ id: item.id, label: t(item.key) }))} value={tab}
          onChange={(id) => update({ tab: id === 'products' ? '' : id })} />

        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div className="row-wrap">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}>
              <Icon name="filter" size={16} /> {t('common.filters')}{activeCount ? ` (${activeCount})` : ''}
            </button>
            {tab !== 'jobs' && (
              <Select value={filters.sort} onChange={(e) => update({ sort: e.target.value })}
                style={{ width: 'auto', minHeight: 40, padding: '6px 34px 6px 12px' }} aria-label={t('market.sort')}>
                <option value="">{t('market.sort_newest')}</option>
                <option value="price_asc">{t('market.sort_price_asc')}</option>
                <option value="price_desc">{t('market.sort_price_desc')}</option>
                <option value="rating">{t('market.sort_rating')}</option>
                <option value="popular">{t('market.sort_popular')}</option>
              </Select>
            )}
          </div>
          <span className="small muted">{t('market.results')}: <strong>{data.total ?? 0}</strong></span>
        </div>

        <div className="chip-row">
          {filters.city_id && (
            <button type="button" className="chip active" onClick={() => update({ city_id: '', neighborhood_id: '' })}>
              <Icon name="pin" size={14} /> {city?.name} <Icon name="close" size={13} />
            </button>
          )}
          <button type="button" className={`chip ${filters.delivery ? 'active' : ''}`} onClick={() => update({ delivery: !filters.delivery })}>
            <Icon name="truck" size={14} /> {t('market.delivery_only')}
          </button>
          <button type="button" className={`chip ${filters.verified ? 'active' : ''}`} onClick={() => update({ verified: !filters.verified })}>
            <Icon name="shield" size={14} /> {t('market.verified_only')}
          </button>
          <button type="button" className={`chip ${filters.open_now ? 'active' : ''}`} onClick={() => update({ open_now: !filters.open_now })}>
            <Icon name="clock" size={14} /> {t('market.open_only')}
          </button>
          {activeCount > 0 && (
            <button type="button" className="chip" onClick={() => setParams(tab === 'products' ? new URLSearchParams() : new URLSearchParams({ tab }))}>
              {t('common.clear')}
            </button>
          )}
        </div>

        {showFilters && (
          <div className="card card-pad">
            <div className="form-grid cols-2">
              <Field label={t('common.category')}>
                <Select value={filters.category} onChange={(e) => update({ category: e.target.value })}>
                  <option value="">{t('market.all_categories')}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>{locale === 'fr' ? c.name_fr : c.name_ha}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('market.city')}>
                <Select value={filters.city_id} onChange={(e) => update({ city_id: e.target.value, neighborhood_id: '' })}>
                  <option value="">{t('market.all_cities')}</option>
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('market.area')}>
                <Select value={filters.neighborhood_id} onChange={(e) => update({ neighborhood_id: e.target.value })} disabled={!city}>
                  <option value="">{t('market.all_areas')}</option>
                  {(city?.neighborhoods || []).map((n) => (
                    <option key={n.id} value={n.id}>{locale === 'fr' ? n.name_fr : n.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('market.rating_any')}>
                <Select value={filters.rating} onChange={(e) => update({ rating: e.target.value })}>
                  <option value="">{t('market.rating_any')}</option>
                  <option value="3">3+ ★</option>
                  <option value="4">4+ ★</option>
                  <option value="4.5">4.5+ ★</option>
                </Select>
              </Field>
              {tab === 'products' && (
                <>
                  <Field label={t('market.price_min')}>
                    <input className="input" type="number" min="0" inputMode="numeric" value={filters.min_price}
                      onChange={(e) => update({ min_price: e.target.value }, { resetPage: false })} placeholder="0" />
                  </Field>
                  <Field label={t('market.price_max')}>
                    <input className="input" type="number" min="0" inputMode="numeric" value={filters.max_price}
                      onChange={(e) => update({ max_price: e.target.value }, { resetPage: false })} placeholder="50000" />
                  </Field>
                  <Field label={t('market.condition')}>
                    <Select value={filters.condition} onChange={(e) => update({ condition: e.target.value })}>
                      <option value="">{t('common.all')}</option>
                      <option value="new">{t('common.new')}</option>
                      <option value="used">{t('common.used')}</option>
                    </Select>
                  </Field>
                </>
              )}
              {tab === 'jobs' && (
                <Field label={t('jobs.employment_type')}>
                  <Select value={filters.type} onChange={(e) => update({ type: e.target.value })}>
                    <option value="">{t('common.all')}</option>
                    <option value="full_time">{t('jobs.full_time')}</option>
                    <option value="part_time">{t('jobs.part_time')}</option>
                    <option value="contract">{t('jobs.contract')}</option>
                  </Select>
                </Field>
              )}
            </div>
          </div>
        )}

        {loading ? (
          <div className="grid-cards"><Skeleton count={6} height={260} /></div>
        ) : (data.items || []).length === 0 ? (
          <Empty icon="search" title={t('market.no_results')} body={t('market.no_results_hint')}
            action={<button type="button" className="btn btn-outline" onClick={() => setParams(new URLSearchParams())}>{t('common.clear')}</button>} />
        ) : (
          <>
            {tab === 'products' && (
              <div className="grid-cards">
                {data.items.map((product) => (
                  <ProductCard key={product.id} product={product} favorite={ids.has(product.id)} onToggleFavorite={toggle} />
                ))}
              </div>
            )}
            {tab === 'stores' && (
              <div className="grid-cards">
                {data.items.map((store) => <StoreCard key={store.id} store={store} />)}
              </div>
            )}
            {tab === 'services' && (
              <div className="grid-cards">
                {data.items.map((service) => <ServiceCard key={service.id} service={service} />)}
              </div>
            )}
            {tab === 'jobs' && (
              <div className="grid-2">
                {data.items.map((job) => <JobCard key={job.id} job={job} />)}
              </div>
            )}
            <Pager page={page} total={data.total} perPage={perPage} onChange={(next) => update({ page: next }, { resetPage: false })} />
          </>
        )}
      </div>
    </div>
  )
}
