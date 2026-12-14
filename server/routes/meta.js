import { Router } from 'express'
import { many, one } from '../db.js'
import { wrap, num } from '../util.js'

const router = Router()

const PUBLIC_SETTINGS = [
  'commission_rate', 'delivery_base_fee', 'delivery_distance_fee', 'peak_fee',
  'partner_share_pct', 'support_phone', 'support_whatsapp', 'featured_store_fee',
  'verification_fee', 'booking_fee', 'seller_subscription_fee', 'transfer_account'
]

router.get('/bootstrap', wrap(async (req, res) => {
  const [countries, cities, neighborhoods, categories, settingsRows, banners] = await Promise.all([
    many('SELECT id, code, name, name_fr, currency_code, currency_symbol, default_locale FROM countries WHERE is_active = true ORDER BY id'),
    many('SELECT id, country_id, name, name_fr FROM cities WHERE is_active = true ORDER BY name'),
    many('SELECT id, city_id, name, name_fr FROM neighborhoods ORDER BY name'),
    many('SELECT id, slug, name_ha, name_fr, icon, kind FROM categories WHERE is_active = true ORDER BY sort, id'),
    many('SELECT key, value FROM platform_settings'),
    many(`SELECT id, title, subtitle, image_url, link FROM banners
           WHERE is_active = true AND (starts_at IS NULL OR starts_at < now()) AND (ends_at IS NULL OR ends_at > now())
           ORDER BY sort`)
  ])

  const settings = {}
  for (const row of settingsRows) settings[row.key] = row.value

  res.json({
    country: countries[0] ?? null,
    countries,
    cities: cities.map((c) => ({
      id: c.id,
      country_id: c.country_id,
      name: c.name,
      name_fr: c.name_fr,
      neighborhoods: neighborhoods.filter((n) => n.city_id === c.id).map((n) => ({ id: n.id, name: n.name, name_fr: n.name_fr }))
    })),
    categories,
    settings: Object.fromEntries(Object.entries(settings).filter(([k]) => PUBLIC_SETTINGS.includes(k))),
    banners,
    locales: ['ha', 'fr'],
    roles: ['customer', 'seller', 'delivery'],
    payment_methods: [
      { id: 'cash', label_ha: 'Kuɗi a hannu', label_fr: 'Paiement à la livraison', demo: true },
      { id: 'bank_transfer', label_ha: 'Canja wurin banki', label_fr: 'Virement bancaire', demo: true },
      { id: 'mobile_money', label_ha: 'Kuɗin waya', label_fr: 'Mobile money', demo: true },
      { id: 'card', label_ha: 'Katin banki', label_fr: 'Carte bancaire', demo: true }
    ],
    demo_payment: true
  })
}))

router.get('/categories', wrap(async (req, res) => {
  const rows = await many(
    `SELECT c.*, (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.status = 'published') AS product_count
       FROM categories c WHERE c.is_active = true ORDER BY c.sort, c.id`
  )
  res.json({ items: rows })
}))

router.get('/zones', wrap(async (req, res) => {
  const cityId = num(req.query.city_id)
  const rows = await many(
    `SELECT z.*, c.name AS city_name FROM delivery_zones z JOIN cities c ON c.id = z.city_id
      WHERE z.is_active = true AND ($1::int IS NULL OR z.city_id = $1) ORDER BY c.name, z.base_fee`,
    [cityId]
  )
  res.json({ items: rows })
}))

export default router
