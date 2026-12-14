import { Link } from 'react-router-dom'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { Icon, localized } from '../components/ui.jsx'

export default function Categories() {
  const { categories } = useSession()
  const { t, locale } = useI18n()

  const groups = [
    { kind: 'product', title: t('market.tab_products') },
    { kind: 'service', title: t('market.tab_services') },
    { kind: 'job', title: t('market.tab_jobs') }
  ]

  return (
    <div className="container page">
      <h1 style={{ fontSize: 'clamp(1.7rem, 4vw, 2.4rem)' }}>{t('nav.categories')}</h1>
      <p className="small muted mt-1 mb-3">{t('home.categories_sub')}</p>

      <div className="stack-lg">
        {groups.map((group) => {
          const items = categories.filter((c) => c.kind === group.kind || c.kind === 'both')
          if (!items.length) return null
          return (
            <section key={group.kind}>
              <h2 className="mb-2">{group.title}</h2>
              <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
                {items.map((category) => (
                  <Link key={category.id} to={`/kasuwa?category=${category.slug}${group.kind === 'job' ? '&tab=jobs' : group.kind === 'service' ? '&tab=services' : ''}`}
                    className="card card-hover card-pad row" style={{ color: 'var(--ink)' }}>
                    <span style={{
                      width: 44, height: 44, borderRadius: 13, background: 'var(--sand-soft)',
                      display: 'grid', placeItems: 'center', color: 'var(--green-700)', flex: 'none'
                    }}>
                      <Icon name={category.icon || 'grid'} size={21} />
                    </span>
                    <span className="grow">
                      <span className="bold" style={{ display: 'block' }}>{localized(locale, category.name_ha, category.name_fr)}</span>
                      <span className="tiny muted">{category.product_count ?? 0} {t('market.tab_products').toLowerCase()}</span>
                    </span>
                    <Icon name="chevron" size={16} />
                  </Link>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
