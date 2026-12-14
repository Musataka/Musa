# NomaLink Niger

**Kasuwancinka. Ayyukanka. Kusa da kowa.**

NomaLink is a responsive marketplace, services and delivery platform for Niger, built
country-aware from day one so it can expand across Africa. Buyers, small traders, shops,
service providers, farmers, restaurants, couriers (bicycle, motorcycle, car, adaidata) and
job seekers meet in one place, with an admin team moderating the platform.

Hausa is the primary language, French the second. The interface is fully keyed for
translation, so English and Arabic can be added as extra columns.

## What is included

| Area | Status |
| --- | --- |
| Accounts & roles (customer, seller, delivery, admin/support) | Session auth, bcrypt hashing, role-based access |
| Stores | Logo, cover, hours, city/area, category, pickup & delivery, verification request |
| Products & services | Full form, multiple images + short video, stock, condition, variants, draft/publish |
| Media upload | Browser-side image compression, size/type validation, progress bar, cancel, delete |
| Marketplace & search | Text, category, city, area, price range, rating, condition, delivery, verified, open now, sort, pagination |
| Cart & orders | Multi-store cart, pickup or delivery, order states, receipt, review, dispute |
| Seller dashboard | Overview, product list, order acceptance, services, customer messages |
| Delivery network | Zone pricing, open requests, accept/decline, pickup → delivered, proof, earnings |
| Payments | Abstraction layer with cash / bank transfer / mobile money / card **development adapters**, idempotency, signed webhook, refunds |
| Jobs | Post, browse, filter, apply, report, verification badge, moderation |
| Messaging | Customer ↔ store threads with unread counts |
| Admin | Stats, analytics, users, store & courier verification, product moderation, orders, payments, payouts, disputes, reports, categories, banners, platform settings, CSV export, audit log |
| Localization & low-data | Hausa/French switch, compressed images, lazy loading, pagination, skeletons, PWA manifest + service worker |
| Trust & safety | Phone/email verification flags, rate limiting, reports, blocking via suspension, disputes, refund & privacy policy, account deletion, audit log |

Advanced wallet, full accounting, complex AI and multi-country payouts are intentionally
left for a later version.

## Stack

- **Server:** Node 22, Express, `pg` (PostgreSQL 16), `multer` uploads, sessions stored in the database.
- **Client:** React 18 + React Router, Vite. Vite runs in middleware mode inside the Express
  process, so the whole app is served from a single origin on port 3000.
- **Styling:** one design system in `src/styles/app.css` (deep green, warm sand, gold, cream, blue),
  mobile-first with a bottom navigation bar and accessible focus states.

```
server/            Express app, schema, seed, routes/
  schema.sql       country-aware schema (users, stores, products, orders, delivery, payments, jobs, admin…)
  seed.js          demo data for Niger (Niamey, Maradi, Zinder, Tahoua, Dosso…)
  routes/          meta, auth, catalog, seller, orders, delivery, jobs, payments, admin
src/               React app
  i18n/strings.js  Hausa + French side by side — add a column for a new language
  pages/           public pages, seller dashboard, admin dashboard
```

## Run it

```bash
docker compose -f docker-compose.base44.yml up -d --build
```

The stack starts PostgreSQL, installs dependencies once into a shared volume, applies the
schema, seeds demo data, then serves the app at <http://localhost:3000>. Edits to `src/`
hot-reload; edits to `server/` restart the API process.

## Demo accounts

Password for all of them: `Demo1234!`

| Account | Role |
| --- | --- |
| `customer@nomalink.ne` | Customer |
| `amina@nomalink.ne` | Seller (Gidan Abinci Amina) |
| `delivery@nomalink.ne` | Delivery partner (verified) |
| `admin@nomalink.ne` | Admin |

## Notes

- **Payments are demo adapters.** Nothing is charged and no provider is called. Every
  payment screen carries the notice “Demo payment — ba don production ba.” Bank transfers
  stay pending until an admin confirms them; the webhook endpoint verifies an HMAC signature
  and is idempotent.
- **Location starts with country → city → neighbourhood.** No map distance or live tracking
  is shown until a real maps provider is connected; delivery fees use admin-configured zones.
- **Currency and geography come from the database** (`countries`, `cities`), never hard-coded.
- Secrets are never committed. Local database credentials live in the Compose file; real
  provider keys belong in the platform's encrypted secret store.
