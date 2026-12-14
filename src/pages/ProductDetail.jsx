import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { get, post } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useFavorites } from '../lib/useFavorites.js'
import { useI18n } from '../i18n/index.jsx'
import { ProductCard } from '../components/cards.jsx'
import { Badge, Empty, Icon, Loading, Price, Rating, Stars, localized } from '../components/ui.jsx'

export default function ProductDetail() {
  const { id } = useParams()
  const { t, locale } = useI18n()
  const { user, setCart, showToast } = useSession()
  const { ids, toggle } = useFavorites()
  const navigate = useNavigate()
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState(0)
  const [qty, setQty] = useState(1)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    setLoading(true)
    get(`/products/${id}`)
      .then((res) => { if (alive) { setProduct(res); setActive(0) } })
      .catch(() => { if (alive) setProduct(null) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [id])

  if (loading) return <Loading />
  if (!product) {
    return (
      <div className="container page">
        <Empty icon="box" title={t('errors.product_not_found')}
          action={<Link className="btn btn-primary" to="/kasuwa">{t('market.title')}</Link>} />
      </div>
    )
  }

  const media = product.media?.length ? product.media : [{ id: 'x', url: product.image || `/api/art/p${product.id}.svg`, media_type: 'image' }]
  const current = media[Math.min(active, media.length - 1)]
  const outOfStock = product.stock <= 0

  const addToCart = async (thenCheckout = false) => {
    if (!user) return navigate('/shiga')
    setBusy(true)
    try {
      const payload = await post('/cart/items', { product_id: product.id, quantity: qty, variant: product.variant_size })
      setCart(payload)
      showToast(t('product.added_to_cart'))
      if (thenCheckout) navigate('/cart')
    } catch (err) {
      showToast(t(`errors.${err.code}`) === `errors.${err.code}` ? t('errors.request_failed') : t(`errors.${err.code}`), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container page">
      <div className="breadcrumb mb-2">
        <Link to="/">{t('nav.home')}</Link> <Icon name="chevron" size={12} />
        <Link to="/kasuwa">{t('nav.market')}</Link> <Icon name="chevron" size={12} />
        <Link to={`/shago/${product.store_slug}`}>{product.store_name}</Link>
      </div>

      <div className="split">
        <div className="stack">
          <div className="gallery">
            <div className="gallery-main">
              {current.media_type === 'video'
                ? <video src={current.url} controls playsInline preload="metadata" />
                : <img src={current.url} alt={product.name} />}
            </div>
            {media.length > 1 && (
              <div className="thumbs">
                {media.map((item, index) => (
                  <button key={item.id} type="button" className={`thumb ${index === active ? 'active' : ''}`}
                    onClick={() => setActive(index)} aria-label={`media ${index + 1}`}>
                    {item.media_type === 'video'
                      ? <span style={{ display: 'grid', placeItems: 'center', height: '100%', background: 'var(--green-100)', color: 'var(--green-700)' }}><Icon name="video" size={20} /></span>
                      : <img src={item.url} alt="" loading="lazy" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h2 className="mb-2">{t('product.description')}</h2>
            <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>
              {localized(locale, product.description, product.description_fr) || '—'}
            </p>
            {product.return_policy && (
              <div className="notice notice-info mt-2">
                <Icon name="shield" size={17} />
                <div><strong>{t('product.return_policy')}:</strong> {product.return_policy}</div>
              </div>
            )}
          </div>

          <div className="card card-pad">
            <div className="row-between mb-2">
              <h2>{t('product.reviews')}</h2>
              <Rating value={product.rating} count={product.rating_count} />
            </div>
            {(product.reviews || []).length === 0 ? (
              <p className="small muted">{t('product.no_reviews')}</p>
            ) : (
              <div className="stack">
                {product.reviews.map((review) => (
                  <div key={review.id} style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
                    <div className="row-between">
                      <strong className="small">{review.author}</strong>
                      <Stars value={review.rating} />
                    </div>
                    {review.comment && <p className="small muted mt-1">{review.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <aside className="sticky-side">
          <div className="card card-pad buy-box">
            <div className="row-wrap">
              {product.store_verification === 'verified' && <Badge tone="green"><Icon name="shield" size={11} /> {t('common.verified')}</Badge>}
              <Badge tone={product.condition === 'used' ? 'muted' : 'blue'}>
                {t(product.condition === 'used' ? 'common.used' : 'common.new')}
              </Badge>
              {product.delivery_available && <Badge tone="blue"><Icon name="truck" size={11} /> {t('product.delivery_available')}</Badge>}
            </div>

            <div>
              <h1 style={{ fontSize: 'clamp(1.35rem, 3vw, 1.9rem)', marginBottom: 6 }}>{product.name}</h1>
              <div className="row-wrap tiny muted">
                <Link to={`/shago/${product.store_slug}`} className="bold" style={{ color: 'var(--green-700)' }}>{product.store_name}</Link>
                <span>· {product.city_name}</span>
                {product.views ? <span>· {product.views} {t('product.views')}</span> : null}
              </div>
            </div>

            <div className="row-between" style={{ alignItems: 'flex-end' }}>
              <div className="buy-price">
                {new Intl.NumberFormat('fr-FR').format(Number(product.price))}
                <span style={{ fontSize: '0.9rem', marginLeft: 6, fontWeight: 600, color: 'var(--muted)' }}>
                  {product.currency === 'XOF' ? 'FCFA' : product.currency}
                </span>
              </div>
              <Rating value={product.rating} count={product.rating_count} size={16} />
            </div>

            <div className="row-wrap">
              {product.variant_size && <Badge>{t('product.size')}: {product.variant_size}</Badge>}
              {product.variant_color && <Badge>{t('product.color')}: {product.variant_color}</Badge>}
              <Badge tone={outOfStock ? 'danger' : 'green'}>
                {outOfStock ? t('product.out_of_stock') : t('product.stock_left', { n: product.stock })}
              </Badge>
            </div>

            {!outOfStock && (
              <div className="row-between">
                <div className="qty">
                  <button type="button" onClick={() => setQty((v) => Math.max(1, v - 1))} aria-label="minus"><Icon name="minus" size={16} /></button>
                  <span>{qty}</span>
                  <button type="button" onClick={() => setQty((v) => Math.min(product.stock, v + 1))} aria-label="plus"><Icon name="plus" size={16} /></button>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => toggle(product)}
                  aria-pressed={ids.has(product.id)} aria-label={t('product.favorite')}>
                  <Icon name="heart" size={20} filled={ids.has(product.id)} stroke={ids.has(product.id) ? 0 : 1.8} />
                </button>
              </div>
            )}

            <button type="button" className="btn btn-primary btn-lg btn-block" disabled={outOfStock || busy}
              onClick={() => addToCart(false)}>
              <Icon name="cart" size={18} /> {outOfStock ? t('product.out_of_stock') : t('product.add_to_cart')}
            </button>
            <button type="button" className="btn btn-gold btn-block" disabled={outOfStock || busy}
              onClick={() => addToCart(true)}>
              {t('product.buy_now')}
            </button>

            <div className="divider" />

            <div className="row-wrap" style={{ gap: 8 }}>
              {product.pickup_available && <span className="badge badge-muted"><Icon name="store" size={12} /> {t('product.pickup_available')}</span>}
              {product.delivery_available && <span className="badge badge-muted"><Icon name="truck" size={12} /> {t('product.delivery_available')}</span>}
            </div>

            <div className="divider" />

            <div className="row">
              <div className="avatar">
                <img src={product.store_logo || `/api/art/store-${product.store_slug}.svg?mono=NL`} alt="" />
              </div>
              <div className="grow">
                <Link to={`/shago/${product.store_slug}`} className="bold small">{product.store_name}</Link>
                <div className="tiny muted">{product.store_rating ? `★ ${Number(product.store_rating).toFixed(1)} (${product.store_rating_count})` : t('common.pending')}</div>
              </div>
              <Link to={`/shago/${product.store_slug}`} className="btn btn-outline btn-sm">{t('product.view_store')}</Link>
            </div>
            <Link to={user ? `/sako?store=${product.store_id}` : '/shiga'} className="btn btn-ghost btn-block btn-sm">
              <Icon name="message" size={16} /> {t('product.message_seller')}
            </Link>
          </div>
        </aside>
      </div>

      {(product.related || []).length > 0 && (
        <section className="section">
          <h2 className="mb-2">{t('product.related')}</h2>
          <div className="grid-cards">
            {product.related.map((item) => (
              <ProductCard key={item.id} product={item} favorite={ids.has(item.id)} onToggleFavorite={toggle} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
