import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get } from '../lib/api.js'
import { useFavorites } from '../lib/useFavorites.js'
import { useI18n } from '../i18n/index.jsx'
import { ProductCard } from '../components/cards.jsx'
import { Empty, Loading } from '../components/ui.jsx'

export default function Favorites() {
  const { t } = useI18n()
  const { ids, toggle } = useFavorites()
  const [items, setItems] = useState(null)

  useEffect(() => { get('/favorites').then((data) => setItems(data.items)).catch(() => setItems([])) }, [])

  if (!items) return <Loading />

  return (
    <div className="container page">
      <h1 className="mb-3" style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)' }}>{t('favorites.title')}</h1>
      {items.length === 0 ? (
        <Empty icon="heart" title={t('favorites.empty')} body={t('favorites.empty_hint')}
          action={<Link to="/kasuwa" className="btn btn-primary">{t('cart.continue_shopping')}</Link>} />
      ) : (
        <div className="grid-cards">
          {items.map((product) => (
            <ProductCard key={product.id} product={product} favorite={ids.has(product.id)}
              onToggleFavorite={async (item) => { await toggle(item); setItems((prev) => prev.filter((p) => p.id !== item.id)) }} />
          ))}
        </div>
      )}
    </div>
  )
}
