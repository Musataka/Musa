import bcrypt from 'bcryptjs'
import { many, one, query, default as pool } from './db.js'

const art = (seed, extra = '') => `/api/art/${seed}.svg${extra}`

const ROLES = [
  ['customer', 'Mai siye', 'Client', 1],
  ['seller', 'Mai shago', 'Vendeur', 2],
  ['delivery', 'Mai isar da kaya', 'Livreur', 3],
  ['admin', 'Mai gudanarwa', 'Administrateur', 4],
  ['support', 'Taimako', 'Support', 5]
]

const CATEGORIES = [
  ['abinci', 'Abinci da Gargajiya', 'Alimentation', 'food', 'both', 1],
  ['sawa', 'Kayan Sawa', 'Mode & Textile', 'fashion', 'product', 2],
  ['gida', 'Kayan Gida', 'Maison', 'home', 'product', 3],
  ['waya', 'Waya da Lantarki', 'Téléphones & Électronique', 'tech', 'both', 4],
  ['noma', 'Noma da Kiwo', 'Agriculture & Élevage', 'farm', 'product', 5],
  ['sanaa', 'Sana’a da Ayyuka', 'Artisanat & Services', 'tools', 'service', 6],
  ['kyau', 'Lafiya da Kyau', 'Santé & Beauté', 'beauty', 'both', 7],
  ['mota', 'Motoci da Keke', 'Véhicules & Pièces', 'auto', 'product', 8],
  ['makaranta', 'Kayan Makaranta', 'Fournitures scolaires', 'school', 'product', 9],
  ['aiki', 'Ayyukan Yi', 'Emplois', 'work', 'job', 10]
]

const CITIES = {
  Niamey: ['Plateau', 'Yantala', 'Goudel', 'Kouara Kano', 'Lazaret', 'Bobiel', 'Harobanda', 'Saga', 'Talladjé'],
  Maradi: ['Dan Goulbi', 'Zaria', 'Soubrado', 'Bagalam'],
  Zinder: ['Birni', 'Zengou', 'Karkada'],
  Tahoua: ['Toudou', 'Centre', 'Kalgo'],
  Agadez: ['Aérodrome', 'Centre', 'Tchirozérine'],
  Dosso: ['Centre', 'Kouré'],
  Diffa: ['Centre', 'Chétimari'],
  Tillabéri: ['Centre', 'Kollo']
}

const STORES = [
  {
    slug: 'gidan-abinci-amina',
    name: 'Gidan Abinci Amina',
    category: 'abinci',
    city: 'Niamey',
    area: 'Plateau',
    owner: 'amina@nomalink.ne',
    verified: true,
    hours: [[1, '08:00', '22:00'], [2, '08:00', '22:00'], [3, '08:00', '22:00'], [4, '08:00', '22:00'], [5, '08:00', '23:00'], [6, '09:00', '23:00']],
    about: 'Abinci na gida da aka dafa da safe: dambou, fura da nono, kilishi da miya. Muna kai kai tsaye gidanka a Niamey.',
    aboutFr: 'Cuisine maison préparée chaque matin : dambou, fura da nono, kilishi et sauces. Livraison à domicile à Niamey.',
    products: [
      ['Dambou na gida', 'Dambou na ganye da nama, an dafa shi da safe.', 'Dambou aux feuilles et viande, préparé le matin.', 2500, 20, 'new', ['Littar 1', 'Littar 3']],
      ['Fura da Nono', 'Fura mai ɗanɗano tare da nono mai sanyi.', 'Fura traditionnel accompagné de lait frais.', 1000, 40, 'new', ['Kwano 1']],
      ['Riz au gras', 'Shinkafa da nama da kayan yaji na Hausa.', 'Riz au gras à la viande et aux épices.', 2000, 25, 'new', []],
      ['Kilishi na nama', 'Kilishi mai yaji, an gasa shi da rana.', 'Kilishi épicé séché au soleil.', 5000, 12, 'new', ['Karami', 'Babba']]
    ]
  },
  {
    slug: 'sawun-zinder',
    name: 'Sawun Zinder',
    category: 'sawa',
    city: 'Zinder',
    area: 'Birni',
    owner: 'sani@nomalink.ne',
    verified: true,
    hours: [[1, '09:00', '19:00'], [2, '09:00', '19:00'], [3, '09:00', '19:00'], [4, '09:00', '19:00'], [5, '09:00', '19:00'], [6, '09:00', '17:00']],
    about: 'Babban riga, atamfa da kayan sawa na gargajiya daga Zinder. Ana ɗinki bisa ga ma’auni.',
    aboutFr: 'Babban riga, atamfa et vêtements traditionnels de Zinder. Confection sur mesure.',
    products: [
      ['Babban Riga na ɗinki', 'Babban riga mai ɗinki na hannu da zare na zinari.', 'Babban riga brodé main, fil d’or.', 45000, 4, 'new', ['L', 'XL', 'XXL']],
      ['Atamfa na Zinder', 'Atamfa mai launi mai kyau don biki.', 'Atamfa coloré pour les cérémonies.', 18000, 8, 'new', ['M', 'L']],
      ['Takalmin fata', 'Takalmi na fata na gargajiya.', 'Sandales en cuir traditionnelles.', 9500, 15, 'new', ['40', '41', '42', '43']]
    ]
  },
  {
    slug: 'maradi-tech-hub',
    name: 'Maradi Tech Hub',
    category: 'waya',
    city: 'Maradi',
    area: 'Dan Goulbi',
    owner: 'tech@nomalink.ne',
    verified: true,
    hours: [[1, '08:30', '19:30'], [2, '08:30', '19:30'], [3, '08:30', '19:30'], [4, '08:30', '19:30'], [5, '08:30', '19:30'], [6, '09:00', '16:00']],
    about: 'Wayoyi, kayan lantarki da gyaran waya a Maradi. Garanti na wata 3 akan duk waya.',
    aboutFr: 'Téléphones, accessoires et réparation à Maradi. Garantie 3 mois sur chaque appareil.',
    products: [
      ['Tecno Spark 20', 'Wayar zamani mai kyamarar 50MP da baturi mai ƙarfi.', 'Smartphone 50MP, grande autonomie.', 145000, 6, 'new', ['64GB', '128GB']],
      ['Solar power bank 20000mAh', 'Baturin rana mai caji waya sau da yawa.', 'Batterie solaire 20 000 mAh.', 18500, 20, 'new', []],
      ['Kai mai magana (speaker)', 'Kai mai magana mai ƙarfi da Bluetooth.', 'Enceinte Bluetooth puissante.', 12000, 14, 'new', []],
      ['Gyaran fuskar waya', 'Aikin gyaran fuskar waya cikin awa ɗaya.', 'Remplacement d’écran en une heure.', 8000, 50, 'new', []]
    ]
  },
  {
    slug: 'kayan-gida-goudel',
    name: 'Kayan Gida Goudel',
    category: 'gida',
    city: 'Niamey',
    area: 'Goudel',
    owner: 'gida@nomalink.ne',
    verified: false,
    hours: [[1, '08:00', '20:00'], [2, '08:00', '20:00'], [3, '08:00', '20:00'], [4, '08:00', '20:00'], [5, '08:00', '20:00'], [6, '08:00', '18:00']],
    about: 'Kayan gida, tukunya, tabarma da kayan kicin a farashi mai sauƙi.',
    aboutFr: 'Articles ménagers, marmites, nattes et ustensiles de cuisine à prix accessible.',
    products: [
      ['Tabarmar matouki', 'Tabarma mai laushi don falon gida.', 'Tapis matouki pour le salon.', 7500, 18, 'new', ['2m', '3m']],
      ['Set ɗin tukunyar laka', 'Tukunya uku na laka na gargajiya.', 'Lot de trois marmites en terre cuite.', 6000, 22, 'new', []],
      ['Couscoussier na aluminium', 'Babban couscoussier na aluminium.', 'Couscoussier en aluminium.', 15000, 9, 'new', []]
    ]
  },
  {
    slug: 'noma-sahel',
    name: 'Noma Sahel',
    category: 'noma',
    city: 'Tahoua',
    area: 'Centre',
    owner: 'noma@nomalink.ne',
    verified: true,
    hours: [[1, '07:00', '18:00'], [2, '07:00', '18:00'], [3, '07:00', '18:00'], [4, '07:00', '18:00'], [5, '07:00', '18:00'], [6, '07:00', '14:00']],
    about: 'Takin zamani, iri mai inganci da kayan noma ga manoma na Sahel.',
    aboutFr: 'Engrais, semences améliorées et matériel agricole pour les producteurs du Sahel.',
    products: [
      ['Takin NPK (50kg)', 'Takin NPK na jaka 50kg don amfanin gona.', 'Engrais NPK sac de 50 kg.', 27000, 30, 'new', []],
      ['Irin gero mai inganci', 'Irin gero da aka inganta, jaka 5kg.', 'Semences de mil améliorées, 5 kg.', 6500, 40, 'new', []],
      ['Fassarar magani (sprayer)', 'Na’urar fesa magani ta baya.', 'Pulvérisateur à dos.', 22000, 11, 'new', []],
      ['Kayan ban ruwa drip', 'Kayan ban ruwa na drip don lambu.', 'Kit d’irrigation goutte-à-goutte.', 45000, 5, 'new', []]
    ]
  },
  {
    slug: 'gyaran-waya-yantala',
    name: 'Gyaran Waya Yantala',
    category: 'sanaa',
    city: 'Niamey',
    area: 'Yantala',
    owner: 'gyara@nomalink.ne',
    verified: false,
    hours: [[1, '09:00', '20:00'], [2, '09:00', '20:00'], [3, '09:00', '20:00'], [4, '09:00', '20:00'], [5, '09:00', '20:00'], [6, '09:00', '18:00']],
    about: 'Gyaran waya, kwamfuta da talabijin. Muna bincika kyauta kafin gyara.',
    aboutFr: 'Réparation de téléphones, ordinateurs et téléviseurs. Diagnostic gratuit.',
    products: [],
    services: [
      ['Gyaran fuskar waya', 'Sauya fuskar waya cikin awa ɗaya.', 8000, 60],
      ['Binciken kwamfuta', 'Bincike da tsaftace kwamfuta.', 5000, 45],
      ['Gyaran talabijin', 'Gyaran talabijin na kowane iri.', 12000, 120]
    ]
  },
  {
    slug: 'beauty-kouara',
    name: 'Beauty Kouara',
    category: 'kyau',
    city: 'Niamey',
    area: 'Kouara Kano',
    owner: 'beauty@nomalink.ne',
    verified: true,
    hours: [[1, '09:00', '20:00'], [2, '09:00', '20:00'], [3, '09:00', '20:00'], [4, '09:00', '20:00'], [5, '09:00', '21:00'], [6, '10:00', '21:00']],
    about: 'Man shanu na gida, sabulu na gargajiya da ayyukan kyau ga mata da maza.',
    aboutFr: 'Beurre de karité artisanal, savons naturels et soins de beauté.',
    products: [
      ['Man shanu na gida', 'Man shanu na asali don fata.', 'Beurre de karité pur.', 2000, 60, 'new', ['100g', '250g']],
      ['Sabulun gargajiya', 'Sabulu da aka yi da ganye.', 'Savon artisanal aux plantes.', 1500, 80, 'new', []]
    ],
    services: [
      ['Saƙa gashi (braiding)', 'Saƙa gashi na zamani.', 7000, 120],
      ['Kayan amarya', 'Kayan amarya cikakke.', 35000, 180]
    ]
  },
  {
    slug: 'keke-mota-spares',
    name: 'Keke & Mota Spares',
    category: 'mota',
    city: 'Dosso',
    area: 'Centre',
    owner: 'spares@nomalink.ne',
    verified: false,
    hours: [[1, '08:00', '19:00'], [2, '08:00', '19:00'], [3, '08:00', '19:00'], [4, '08:00', '19:00'], [5, '08:00', '19:00'], [6, '08:00', '15:00']],
    about: 'Kayan babur, keke napep da mota. Kayan asali kawai.',
    aboutFr: 'Pièces pour motos, tricycles et voitures. Pièces d’origine uniquement.',
    products: [
      ['Tayar babur', 'Tayar babur mai ƙarfi.', 'Pneu de moto renforcé.', 14000, 24, 'new', []],
      ['Birki na keke napep', 'Kayan birki na keke napep.', 'Plaquettes de frein tricycle.', 8500, 30, 'new', []],
      ['Man inji (4L)', 'Man inji na mota, lita 4.', 'Huile moteur 4 L.', 16000, 18, 'new', []]
    ]
  }
]

const JOBS = [
  ['Mai kai kaya (delivery rider)', 'Livreur à moto', 'sanaa', 'Niamey', 'Plateau', 75000, 120000, 'month', 'full_time', ['babur', 'lasisi', 'sanin hanyoyi'], 'verified'],
  ['Direban adaidaita sahu', 'Chauffeur de tricycle', 'mota', 'Maradi', 'Dan Goulbi', 60000, 90000, 'month', 'full_time', ['lasisi', 'sanin birni'], 'unverified'],
  ['Mataimakin shago', 'Assistant de boutique', 'sawa', 'Zinder', 'Birni', 50000, 70000, 'month', 'part_time', ['kirga kudi', 'Hausa', 'Faransanci'], 'unverified'],
  ['Mai girki', 'Cuisinier', 'abinci', 'Niamey', 'Goudel', 80000, 130000, 'month', 'full_time', ['girki', 'tsafta'], 'verified'],
  ['Maɗinki', 'Couturier / Tailleur', 'sawa', 'Zinder', 'Zengou', 40000, 90000, 'month', 'contract', ['ɗinki', 'babban riga'], 'unverified'],
  ['Mai tsaftace gida', 'Agent d’entretien', 'sanaa', 'Niamey', 'Yantala', 35000, 55000, 'month', 'part_time', ['tsafta'], 'unverified'],
  ['Wanzami', 'Barbier', 'kyau', 'Maradi', 'Zaria', 30000, 60000, 'month', 'part_time', ['aski', 'zanin wanzami'], 'unverified'],
  ['Mai gyaran waya', 'Réparateur de téléphones', 'waya', 'Niamey', 'Yantala', 60000, 110000, 'month', 'full_time', ['gyaran waya', 'lantarki'], 'verified'],
  ['Ma’aikacin gona', 'Ouvrier agricole', 'noma', 'Tahoua', 'Centre', 30000, 45000, 'month', 'contract', ['noma', 'ban ruwa'], 'unverified'],
  ['Mai ɗaukar hoto', 'Photographe', 'sanaa', 'Niamey', 'Plateau', 50000, 150000, 'month', 'contract', ['kyamara', 'gyaran hoto'], 'verified'],
  ['Mai fassara Hausa–Faransanci', 'Traducteur Hausa–Français', 'makaranta', 'Niamey', 'Bobiel', 90000, 160000, 'month', 'part_time', ['Hausa', 'Faransanci', 'rubutu'], 'verified'],
  ['Mai tsaro', 'Agent de sécurité', 'sanaa', 'Niamey', 'Saga', 45000, 65000, 'month', 'full_time', ['tsaro'], 'unverified']
]

async function seed() {
  const passwordHash = await bcrypt.hash('Demo1234!', 10)

  for (const [key, ha, fr, sort] of ROLES) {
    await query(
      `INSERT INTO roles (key, name_ha, name_fr, sort) VALUES ($1,$2,$3,$4)
       ON CONFLICT (key) DO UPDATE SET name_ha = EXCLUDED.name_ha, name_fr = EXCLUDED.name_fr`,
      [key, ha, fr, sort]
    )
  }

  const settings = {
    commission_rate: 7,
    delivery_base_fee: 500,
    delivery_distance_fee: 150,
    peak_fee: 0,
    partner_share_pct: 80,
    product_moderation: false,
    seller_subscription_fee: 0,
    featured_store_fee: 5000,
    verification_fee: 0,
    booking_fee: 0,
    support_phone: '+227 90 00 00 00',
    support_whatsapp: '+227 90 00 00 00',
    currency_note: 'XOF',
    transfer_account: { bank_name: 'Amana', account_number: '+227 91 47 31 13', account_name: '' }
  }
  for (const [key, value] of Object.entries(settings)) {
    await query(
      `INSERT INTO platform_settings (key, value) VALUES ($1,$2)
       ON CONFLICT (key) DO NOTHING`,
      [key, JSON.stringify(value)]
    )
  }

  const existing = await one('SELECT count(*)::int AS n FROM users')
  if (existing.n > 0) {
    console.log('[seed] data already present, skipping demo content')
    return
  }

  const niger = await one(
    `INSERT INTO countries (code, name, name_fr, currency_code, currency_symbol, phone_prefix, default_locale)
     VALUES ('NE','Nijar','Niger','XOF','FCFA','+227','ha') RETURNING *`
  )
  await query(
    `INSERT INTO countries (code, name, name_fr, currency_code, currency_symbol, phone_prefix, default_locale, is_active)
     VALUES ('SN','Senegal','Sénégal','XOF','FCFA','+221','fr', false),
            ('NG','Najeriya','Nigéria','NGN','₦','+234','ha', false)`
  )

  const cityIds = {}
  const areaIds = {}
  for (const [cityName, areas] of Object.entries(CITIES)) {
    const region = await one(
      'INSERT INTO regions (country_id, name, name_fr) VALUES ($1,$2,$2) RETURNING id',
      [niger.id, cityName]
    )
    const city = await one(
      'INSERT INTO cities (country_id, region_id, name, name_fr) VALUES ($1,$2,$3,$3) RETURNING id',
      [niger.id, region.id, cityName]
    )
    cityIds[cityName] = city.id
    areaIds[cityName] = {}
    for (const area of areas) {
      const n = await one('INSERT INTO neighborhoods (city_id, name, name_fr) VALUES ($1,$2,$2) RETURNING id', [city.id, area])
      areaIds[cityName][area] = n.id
    }
  }

  const catIds = {}
  for (const [slug, ha, fr, icon, kind, sort] of CATEGORIES) {
    const c = await one(
      'INSERT INTO categories (slug, name_ha, name_fr, icon, kind, sort) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      [slug, ha, fr, icon, kind, sort]
    )
    catIds[slug] = c.id
  }

  const mkUser = async (name, email, phone, role, city, area, locale = 'ha') => {
    const u = await one(
      `INSERT INTO users (full_name, email, phone, password_hash, role, locale, country_id, city_id, neighborhood_id, phone_verified, email_verified)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,true) RETURNING id`,
      [name, email, phone, passwordHash, role, locale, niger.id, cityIds[city] ?? null, area ? areaIds[city]?.[area] ?? null : null]
    )
    return u.id
  }

  const adminId = await mkUser('Hajiya Ramatu', 'admin@nomalink.ne', '+22790000001', 'admin', 'Niamey', 'Plateau')
  // Platform owner account (admin). Set ADMIN_PASSWORD to override the seeded password.
  await one(
    `INSERT INTO users (full_name, email, phone, password_hash, role, locale, country_id, city_id, neighborhood_id, phone_verified, email_verified)
     VALUES ($1,$2,$3,$4,'admin','ha',$5,$6,$7,true,true) RETURNING id`,
    ['Moussa (Admin)', 'musataka360@gmail.com', '+22790000008',
      await bcrypt.hash(process.env.ADMIN_PASSWORD || 'moussaMTKGW', 10),
      niger.id, cityIds.Niamey, areaIds.Niamey.Plateau]
  )
  await mkUser('Support NomaLink', 'support@nomalink.ne', '+22790000002', 'support', 'Niamey', 'Plateau')
  const customerA = await mkUser('Ibrahim Moussa', 'customer@nomalink.ne', '+22790000003', 'customer', 'Niamey', 'Goudel')
  const customerB = await mkUser('Fatima Oumarou', 'fatima@nomalink.ne', '+22790000004', 'customer', 'Maradi', 'Zaria')

  const storeIds = {}
  let productSeq = 1
  for (const s of STORES) {
    const ownerId = await mkUser(
      s.owner.split('@')[0].replace(/^\w/, (c) => c.toUpperCase()) + ' (mai shago)',
      s.owner,
      '+2279000' + String(1000 + Object.keys(storeIds).length).slice(-4),
      'seller',
      s.city,
      s.area
    )
    const store = await one(
      `INSERT INTO stores (owner_id, name, slug, description, description_fr, category_id, city_id, neighborhood_id, address, phone, whatsapp,
                           logo_url, cover_url, opening_hours, verification_status, rating, rating_count, delivery_available, pickup_available)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11,$12,$13,$14,$15,$16,true,true) RETURNING id`,
      [
        ownerId, s.name, s.slug, s.about, s.aboutFr, catIds[s.category], cityIds[s.city], areaIds[s.city][s.area],
        `${s.area}, ${s.city}`,
        '+227 9' + String(10000000 + Math.floor(Math.random() * 8999999)),
        art(`store-${s.slug}`, '?mono=' + encodeURIComponent(s.name.split(' ').map((w) => w[0]).slice(0, 2).join(''))),
        art(`cover-${s.slug}`, '?w=1200&h=560'),
        JSON.stringify(s.hours.map(([day, open, close]) => ({ day, open, close }))),
        s.verified ? 'verified' : 'pending',
        s.verified ? (4 + Math.random() * 0.9).toFixed(1) : 0,
        s.verified ? 6 + Math.floor(Math.random() * 40) : 0
      ]
    )
    storeIds[s.slug] = store.id
    await query('INSERT INTO store_members (store_id, user_id, member_role) VALUES ($1,$2,$3)', [store.id, ownerId, 'owner'])

    for (const [name, desc, descFr, price, stock, condition, variants] of s.products ?? []) {
      const p = await one(
        `INSERT INTO products (store_id, category_id, name, description, description_fr, price, currency, stock, condition, variant_size, status, rating, rating_count, views)
         VALUES ($1,$2,$3,$4,$5,$6,'XOF',$7,$8,$9,'published',$10,$11,$12) RETURNING id`,
        [store.id, catIds[s.category], name, desc, descFr, price, stock, condition, variants[0] ?? null,
          (4 + Math.random() * 0.9).toFixed(1), 3 + Math.floor(Math.random() * 30), 40 + Math.floor(Math.random() * 400)]
      )
      await query(
        `INSERT INTO product_media (product_id, url, media_type, sort) VALUES ($1,$2,'image',0), ($1,$3,'image',1)`,
        [p.id, art(`p${productSeq}a`), art(`p${productSeq}b`)]
      )
      productSeq += 1
      if (variants.length > 1) {
        for (const v of variants.slice(1)) {
          await query(
            `INSERT INTO products (store_id, category_id, name, description, description_fr, price, currency, stock, condition, variant_size, variant_color, status, rating, rating_count)
             VALUES ($1,$2,$3,$4,$5,$6,'XOF',$7,$8,$9,NULL,'published',4.5,4)`,
            [store.id, catIds[s.category], `${name} — ${v}`, desc, descFr, price, stock, condition, v]
          )
        }
      }
    }

    for (const [name, desc, price, duration] of s.services ?? []) {
      await query(
        `INSERT INTO services (store_id, category_id, name, description, price, duration_min, city_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [store.id, catIds[s.category], name, desc, price, duration, cityIds[s.city]]
      )
    }
  }

  // Reviews
  const storeList = await many('SELECT id FROM stores')
  for (const st of storeList) {
    for (const [author, rating, comment] of [
      [customerA, 5, 'Kyakkyawan aiki, na isar da kaya cikin lokaci.'],
      [customerB, 4, 'Inganci mai kyau, farashi ma karbabbe ne.']
    ]) {
      await query(
        'INSERT INTO reviews (store_id, author_id, rating, comment) VALUES ($1,$2,$3,$4)',
        [st.id, author, rating, comment]
      )
    }
  }

  // Delivery partners
  for (const [name, email, vehicle, city, area, zone, plate] of [
    ['Moussa Adamou', 'delivery@nomalink.ne', 'motorcycle', 'Niamey', 'Goudel', 'Goudel – Saga', 'NL-4821'],
    ['Aichatou Bello', 'aichatou.delivery@nomalink.ne', 'adaidata', 'Maradi', 'Dan Goulbi', 'Maradi centre', 'MD-1190']
  ]) {
    const uid = await mkUser(name, email, '+2279000' + String(2000 + Math.floor(Math.random() * 999)).slice(-4), 'delivery', city, area)
    await query(
      `INSERT INTO delivery_partners (user_id, vehicle_type, vehicle_plate, city_id, zone, is_available, verification_status, rating, rating_count, total_deliveries, earnings_total)
       VALUES ($1,$2,$3,$4,$5,true,'verified',4.8,24,58,182000)`,
      [uid, vehicle, plate, cityIds[city], zone]
    )
  }

  // Delivery zones
  for (const [city, zone, base, perKm] of [
    ['Niamey', 'Plateau – Centre', 500, 150],
    ['Niamey', 'Goudel – Saga', 900, 200],
    ['Niamey', 'Yantala – Lazaret', 700, 180],
    ['Maradi', 'Maradi centre', 500, 150],
    ['Zinder', 'Zinder centre', 500, 150]
  ]) {
    await query(
      'INSERT INTO delivery_zones (city_id, name, base_fee, distance_fee_per_km, partner_share_pct) VALUES ($1,$2,$3,$4,80)',
      [cityIds[city], zone, base, perKm]
    )
  }

  // Jobs
  for (const [title, titleFr, cat, city, area, min, max, period, type, skills, verified] of JOBS) {
    await query(
      `INSERT INTO jobs (posted_by, title, title_fr, description, category_id, city_id, neighborhood_id, pay_min, pay_max, pay_period,
                         employment_type, skills, contact_method, contact_value, verification_status, deadline)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'whatsapp',$13,$14, now() + interval '30 days')`,
      [adminId, title, titleFr, `${title} a ${city}. Ana bukatar mutum mai gaskiya, mai lokaci da iya aiki.`, catIds[cat],
        cityIds[city], areaIds[city]?.[area] ?? null, min, max, period, type, skills, '+227 90 00 00 00', verified]
    )
  }

  // Orders across statuses for dashboards + analytics
  const allProducts = await many('SELECT p.id, p.store_id, p.name, p.price, p.currency FROM products p ORDER BY p.id LIMIT 12')
  let codeSeq = 1
  for (const [idx, status] of ['delivered', 'delivered', 'delivered', 'in_transit', 'accepted', 'pending'].entries()) {
    const items = allProducts.slice(idx * 2, idx * 2 + 2)
    if (!items.length) break
    const subtotal = items.reduce((sum, p) => sum + Number(p.price), 0)
    const fee = status === 'delivered' ? 900 : 700
    const order = await one(
      `INSERT INTO orders (code, customer_id, store_id, fulfillment, status, subtotal, delivery_fee, commission_amount, total, currency,
                           payment_method, payment_status, address_snapshot, created_at, delivered_at)
       VALUES ($1,$2,$3,'delivery',$4,$5,$6,$7,$8,'XOF',$9,$10,$11, now() - ($12 || ' days')::interval, $13) RETURNING *`,
      [
        'NL-' + String(1000 + codeSeq++), idx % 2 ? customerB : customerA, items[0].store_id, status,
        subtotal, fee, Math.round(subtotal * 0.07), subtotal + fee, idx % 2 ? 'cash' : 'bank_transfer',
        status === 'delivered' ? 'paid' : 'pending',
        JSON.stringify({ line1: 'Goudel, Rue 12', city: 'Niamey', recipient: 'Ibrahim Moussa', phone: '+227 90 00 00 03' }),
        String(idx * 4 + 1),
        status === 'delivered' ? new Date().toISOString() : null
      ]
    )
    for (const p of items) {
      await query(
        'INSERT INTO order_items (order_id, product_id, name_snapshot, price, quantity, subtotal) VALUES ($1,$2,$3,$4,1,$4)',
        [order.id, p.id, p.name, p.price]
      )
    }
    await query(
      `INSERT INTO payments (order_id, method, provider, status, amount, currency, idempotency_key, confirmed_at)
       VALUES ($1,$2,'dev',$3,$4,'XOF',$5,$6)`,
      [order.id, idx % 2 ? 'cash' : 'bank_transfer', status === 'delivered' ? 'paid' : 'pending', subtotal + fee,
        'seed-' + order.code, status === 'delivered' ? new Date().toISOString() : null]
    )
    await query(
      `INSERT INTO invoices (order_id, number, amount, currency) VALUES ($1,$2,$3,'XOF')`,
      [order.id, 'INV-' + order.code, subtotal + fee]
    )
    if (status === 'delivered') {
      await query(
        `INSERT INTO commissions (order_id, store_id, rate, amount) VALUES ($1,$2,7,$3)`,
        [order.id, items[0].store_id, Math.round(subtotal * 0.07)]
      )
    }
  }

  await query(
    `INSERT INTO banners (title, subtitle, image_url, link, placement, sort)
     VALUES ('Sayar da kayanka a NomaLink', 'Buɗe shago kyauta a yau', $1, '/buɗe-shago', 'home', 1),
            ('Nemo aiki kusa da kai', 'Ayyuka a Niamey, Maradi da Zinder', $2, '/ayyuka', 'home', 2)`,
    [art('banner-1', '?w=1200&h=420'), art('banner-2', '?w=1200&h=420')]
  )

  console.log('[seed] demo data ready')
}

seed()
  .then(() => pool.end())
  .catch((err) => {
    console.error('[seed] failed:', err)
    process.exit(1)
  })
