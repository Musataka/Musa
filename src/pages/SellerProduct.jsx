import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { del, get, patch, post } from '../lib/api.js'
import { useSession } from '../lib/session.jsx'
import { useI18n } from '../i18n/index.jsx'
import { MediaUploader } from '../components/MediaUploader.jsx'
import { Badge, ErrorNote, Field, Icon, Loading, Notice, Select } from '../components/ui.jsx'

const EMPTY = {
  name: '', description: '', description_fr: '', category_id: '', kind: 'product',
  price: '', compare_at_price: '', stock: 0, condition: 'new', variant_size: '', variant_color: '',
  return_policy: '', pickup_available: true, delivery_available: true
}

export default function SellerProduct() {
  const { id } = useParams()
  const { t, locale } = useI18n()
  const { categories, showToast, store } = useSession()
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [media, setMedia] = useState([])
  const [status, setStatus] = useState('draft')
  const [loading, setLoading] = useState(Boolean(id))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!id) return
    get(`/seller/products/${id}`)
      .then((data) => {
        setForm({ ...EMPTY, ...data.product })
        setMedia(data.media || [])
        setStatus(data.product.status)
      })
      .catch(() => setError('product_not_found'))
      .finally(() => setLoading(false))
  }, [id])

  const save = async (publish) => {
    setError('')
    setBusy(true)
    try {
      const payload = {
        ...form,
        category_id: form.category_id ? Number(form.category_id) : null,
        price: Number(form.price),
        compare_at_price: form.compare_at_price ? Number(form.compare_at_price) : null,
        stock: Number(form.stock || 0),
        status: publish ? 'published' : 'draft'
      }
      if (id) {
        await patch(`/seller/products/${id}`, payload)
        setStatus(publish ? 'published' : 'draft')
        showToast(t(publish ? 'common.published' : 'seller.draft_saved'))
      } else {
        const result = await post('/seller/products', payload)
        showToast(t(publish ? 'common.published' : 'seller.draft_saved'))
        navigate(`/seller/kaya/${result.product.id}`)
      }
    } catch (err) {
      setError(err.code || 'request_failed')
    } finally {
      setBusy(false)
    }
  }

  if (!store) {
    return (
      <div className="container page">
        <Notice tone="warn" icon="store">{t('seller.store_required_hint')}</Notice>
        <Link to="/seller" className="btn btn-primary mt-2">{t('seller.create_store')}</Link>
      </div>
    )
  }

  if (loading) return <Loading />

  return (
    <div className="container page">
      <div className="breadcrumb mb-2">
        <Link to="/seller?tab=products">{t('seller.products')}</Link> <Icon name="chevron" size={12} />
        <span>{id ? t('seller.edit_product') : t('seller.add_product')}</span>
      </div>

      <div className="split">
        <div className="stack">
          <div className="card card-pad stack">
            <div className="row-between">
              <h2>{id ? t('seller.edit_product') : t('seller.add_product')}</h2>
              {id && <Badge tone={status === 'published' ? 'green' : status === 'pending_review' ? 'gold' : 'muted'}>
                {status === 'published' ? t('common.published') : status === 'pending_review' ? t('common.pending') : t('common.draft')}
              </Badge>}
            </div>

            <Field label={t('seller.product_name')} required>
              <input className="input" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
            </Field>
            <div className="form-grid cols-2">
              <Field label={t('common.category')} required>
                <Select value={form.category_id} onChange={(e) => setForm((p) => ({ ...p, category_id: e.target.value }))} required>
                  <option value="">—</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{locale === 'fr' ? c.name_fr : c.name_ha}</option>)}
                </Select>
              </Field>
              <Field label={t('common.role')}>
                <Select value={form.kind} onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value }))}>
                  <option value="product">{t('market.tab_products')}</option>
                  <option value="service">{t('market.tab_services')}</option>
                </Select>
              </Field>
              <Field label={`${t('seller.price')} (FCFA)`} required>
                <input className="input" type="number" inputMode="numeric" value={form.price}
                  onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))} required />
              </Field>
              <Field label={t('seller.stock')}>
                <input className="input" type="number" inputMode="numeric" value={form.stock}
                  onChange={(e) => setForm((p) => ({ ...p, stock: e.target.value }))} />
              </Field>
              <Field label={t('seller.condition')}>
                <Select value={form.condition} onChange={(e) => setForm((p) => ({ ...p, condition: e.target.value }))}>
                  <option value="new">{t('common.new')}</option>
                  <option value="used">{t('common.used')}</option>
                </Select>
              </Field>
              <Field label={`${t('product.size')} / ${t('product.color')}`}>
                <div className="row" style={{ gap: 8 }}>
                  <input className="input" value={form.variant_size} placeholder={t('product.size')}
                    onChange={(e) => setForm((p) => ({ ...p, variant_size: e.target.value }))} />
                  <input className="input" value={form.variant_color} placeholder={t('product.color')}
                    onChange={(e) => setForm((p) => ({ ...p, variant_color: e.target.value }))} />
                </div>
              </Field>
            </div>

            <Field label={`${t('common.description')} (Hausa)`}>
              <textarea className="textarea" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </Field>
            <Field label={`${t('common.description')} (Français)`}>
              <textarea className="textarea" value={form.description_fr} onChange={(e) => setForm((p) => ({ ...p, description_fr: e.target.value }))} />
            </Field>
            <Field label={t('seller.return_policy')}>
              <input className="input" value={form.return_policy} onChange={(e) => setForm((p) => ({ ...p, return_policy: e.target.value }))} />
            </Field>

            <div className="row-wrap">
              <label className="check grow">
                <input type="checkbox" checked={form.pickup_available} onChange={(e) => setForm((p) => ({ ...p, pickup_available: e.target.checked }))} />
                <span className="small">{t('seller.pickup')}</span>
              </label>
              <label className="check grow">
                <input type="checkbox" checked={form.delivery_available} onChange={(e) => setForm((p) => ({ ...p, delivery_available: e.target.checked }))} />
                <span className="small">{t('seller.delivery')}</span>
              </label>
            </div>

            <ErrorNote code={error} />

            <div className="row-wrap">
              <button type="button" className="btn btn-primary" onClick={() => save(true)} disabled={busy}>
                {t('seller.publish')}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => save(false)} disabled={busy}>
                {t('seller.draft')}
              </button>
              {id && (
                <button type="button" className="btn btn-danger btn-sm" onClick={async () => {
                  await del(`/seller/products/${id}`)
                  navigate('/seller?tab=products')
                }}>
                  {t('seller.delete_product')}
                </button>
              )}
            </div>
          </div>

          <div className="card card-pad stack-sm">
            <h3>{t('seller.images')}</h3>
            {id ? (
              <MediaUploader
                path={`/seller/products/${id}/media`}
                items={media}
                max={6}
                hint={t('seller.media_hint')}
                onUploaded={(result) => setMedia((prev) => [...prev, ...(result.media || [])])}
                onDelete={async (item) => {
                  await del(`/seller/media/${item.id}`)
                  setMedia((prev) => prev.filter((m) => m.id !== item.id))
                }}
              />
            ) : (
              <Notice tone="info" icon="camera">{t('seller.media_hint')}</Notice>
            )}
          </div>
        </div>

        <aside className="sticky-side">
          <div className="card card-pad stack-sm">
            <h4>{t('common.details')}</h4>
            <div className="kv">
              <div className="kv-row"><dt>{t('common.currency')}</dt><dd>XOF (FCFA)</dd></div>
              <div className="kv-row"><dt>{t('seller.stock')}</dt><dd>{form.stock || 0}</dd></div>
              <div className="kv-row"><dt>{t('seller.condition')}</dt><dd>{t(form.condition === 'used' ? 'common.used' : 'common.new')}</dd></div>
            </div>
            <p className="tiny muted">{t('common.demo_payment_notice')}</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
