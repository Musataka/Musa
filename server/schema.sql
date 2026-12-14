-- NomaLink Niger — core schema
-- Country-aware by design: currency, locale and geography live in tables,
-- never hard-coded. Safe to re-run (idempotent).

CREATE TABLE IF NOT EXISTS roles (
  key       text PRIMARY KEY,
  name_ha   text NOT NULL,
  name_fr   text NOT NULL,
  sort      int  NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS countries (
  id              serial PRIMARY KEY,
  code            char(2) UNIQUE NOT NULL,
  name            text NOT NULL,
  name_fr         text,
  currency_code   char(3) NOT NULL,
  currency_symbol text NOT NULL,
  phone_prefix    text,
  default_locale  text NOT NULL DEFAULT 'ha',
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS regions (
  id         serial PRIMARY KEY,
  country_id int NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
  name       text NOT NULL,
  name_fr    text
);

CREATE TABLE IF NOT EXISTS cities (
  id         serial PRIMARY KEY,
  country_id int NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
  region_id  int REFERENCES regions(id) ON DELETE SET NULL,
  name       text NOT NULL,
  name_fr    text,
  lat        numeric(9,6),
  lng        numeric(9,6),
  is_active  boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS cities_country_idx ON cities(country_id);

CREATE TABLE IF NOT EXISTS neighborhoods (
  id      serial PRIMARY KEY,
  city_id int NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  name    text NOT NULL,
  name_fr text
);
CREATE INDEX IF NOT EXISTS neighborhoods_city_idx ON neighborhoods(city_id);

CREATE TABLE IF NOT EXISTS users (
  id             serial PRIMARY KEY,
  full_name      text NOT NULL,
  email          text,
  phone          text,
  password_hash  text NOT NULL,
  role           text NOT NULL DEFAULT 'customer' REFERENCES roles(key),
  locale         text NOT NULL DEFAULT 'ha',
  country_id     int REFERENCES countries(id),
  city_id        int REFERENCES cities(id),
  neighborhood_id int REFERENCES neighborhoods(id),
  avatar_url     text,
  phone_verified boolean NOT NULL DEFAULT false,
  email_verified boolean NOT NULL DEFAULT false,
  status         text NOT NULL DEFAULT 'active',   -- active | suspended | deleted
  deleted_at     timestamptz,
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_phone_key ON users (phone) WHERE phone IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  id         text PRIMARY KEY,
  user_id    int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS addresses (
  id              serial PRIMARY KEY,
  user_id         int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label           text,
  recipient       text,
  phone           text,
  line1           text NOT NULL,
  city_id         int REFERENCES cities(id),
  neighborhood_id int REFERENCES neighborhoods(id),
  details         text,
  is_default      boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id       serial PRIMARY KEY,
  parent_id int REFERENCES categories(id) ON DELETE SET NULL,
  slug     text UNIQUE NOT NULL,
  name_ha  text NOT NULL,
  name_fr  text NOT NULL,
  icon     text,
  kind     text NOT NULL DEFAULT 'product',  -- product | service | job | both
  sort     int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS stores (
  id                  serial PRIMARY KEY,
  owner_id            int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                text NOT NULL,
  slug                text UNIQUE NOT NULL,
  description         text,
  description_fr      text,
  category_id         int REFERENCES categories(id),
  city_id             int REFERENCES cities(id),
  neighborhood_id     int REFERENCES neighborhoods(id),
  address             text,
  phone               text,
  whatsapp            text,
  logo_url            text,
  cover_url           text,
  opening_hours       jsonb NOT NULL DEFAULT '[]'::jsonb,
  rating              numeric(2,1) NOT NULL DEFAULT 0,
  rating_count        int NOT NULL DEFAULT 0,
  verification_status text NOT NULL DEFAULT 'pending',  -- pending | verified | rejected
  verification_note   text,
  pickup_available    boolean NOT NULL DEFAULT true,
  delivery_available  boolean NOT NULL DEFAULT true,
  delivery_fee        numeric(12,2) NOT NULL DEFAULT 0,
  featured_until      timestamptz,
  status              text NOT NULL DEFAULT 'active',   -- active | suspended | deleted
  created_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz
);
CREATE INDEX IF NOT EXISTS stores_owner_idx ON stores(owner_id);
CREATE INDEX IF NOT EXISTS stores_city_idx ON stores(city_id);
CREATE INDEX IF NOT EXISTS stores_category_idx ON stores(category_id);
CREATE INDEX IF NOT EXISTS stores_status_idx ON stores(status);

-- Receiving account shown to buyers who choose bank transfer.
ALTER TABLE stores ADD COLUMN IF NOT EXISTS bank_name text;
ALTER TABLE stores ADD COLUMN IF NOT EXISTS account_number text;
ALTER TABLE stores ADD COLUMN IF NOT EXISTS account_name text;

CREATE TABLE IF NOT EXISTS store_members (
  id         serial PRIMARY KEY,
  store_id   int NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id    int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_role text NOT NULL DEFAULT 'staff',  -- owner | staff
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, user_id)
);

CREATE TABLE IF NOT EXISTS products (
  id                serial PRIMARY KEY,
  store_id          int NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_id       int REFERENCES categories(id),
  name              text NOT NULL,
  description       text,
  description_fr    text,
  kind              text NOT NULL DEFAULT 'product',   -- product | service
  price             numeric(12,2) NOT NULL,
  currency          char(3) NOT NULL DEFAULT 'XOF',
  compare_at_price  numeric(12,2),
  stock             int NOT NULL DEFAULT 0,
  sku               text,
  condition         text NOT NULL DEFAULT 'new',       -- new | used
  variant_size      text,
  variant_color     text,
  variant_label     text,
  pickup_available  boolean NOT NULL DEFAULT true,
  delivery_available boolean NOT NULL DEFAULT true,
  return_policy     text,
  status            text NOT NULL DEFAULT 'draft',     -- draft | pending_review | published | rejected | archived
  moderation_note   text,
  rating            numeric(2,1) NOT NULL DEFAULT 0,
  rating_count      int NOT NULL DEFAULT 0,
  views             int NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz
);
CREATE INDEX IF NOT EXISTS products_store_idx ON products(store_id);
CREATE INDEX IF NOT EXISTS products_category_idx ON products(category_id);
CREATE INDEX IF NOT EXISTS products_status_idx ON products(status);
CREATE INDEX IF NOT EXISTS products_created_idx ON products(created_at DESC);

CREATE TABLE IF NOT EXISTS product_media (
  id          serial PRIMARY KEY,
  product_id  int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url         text NOT NULL,
  media_type  text NOT NULL DEFAULT 'image',  -- image | video
  thumb_url   text,
  size_bytes  int,
  sort        int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_media_product_idx ON product_media(product_id);

CREATE TABLE IF NOT EXISTS services (
  id            serial PRIMARY KEY,
  store_id      int NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_id   int REFERENCES categories(id),
  name          text NOT NULL,
  description   text,
  price         numeric(12,2),
  price_note    text,
  duration_min  int,
  city_id       int REFERENCES cities(id),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS services_store_idx ON services(store_id);

CREATE TABLE IF NOT EXISTS inventory (
  id          serial PRIMARY KEY,
  product_id  int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  delta       int NOT NULL,
  reason      text,
  actor_id    int REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS carts (
  id         serial PRIMARY KEY,
  user_id    int UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cart_items (
  id         serial PRIMARY KEY,
  cart_id    int NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity   int NOT NULL DEFAULT 1,
  variant    text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, product_id, variant)
);

CREATE TABLE IF NOT EXISTS orders (
  id               serial PRIMARY KEY,
  code             text UNIQUE NOT NULL,
  customer_id      int NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  store_id         int NOT NULL REFERENCES stores(id) ON DELETE RESTRICT,
  fulfillment      text NOT NULL DEFAULT 'delivery',  -- pickup | delivery
  status           text NOT NULL DEFAULT 'pending',
                   -- pending | accepted | preparing | in_transit | delivered | cancelled | refunded | disputed
  subtotal         numeric(12,2) NOT NULL DEFAULT 0,
  delivery_fee     numeric(12,2) NOT NULL DEFAULT 0,
  commission_amount numeric(12,2) NOT NULL DEFAULT 0,
  total            numeric(12,2) NOT NULL DEFAULT 0,
  currency         char(3) NOT NULL DEFAULT 'XOF',
  payment_method   text NOT NULL DEFAULT 'cash',      -- cash | bank_transfer | mobile_money | card
  payment_status   text NOT NULL DEFAULT 'pending',   -- pending | paid | failed | refunded
  address_id       int REFERENCES addresses(id) ON DELETE SET NULL,
  address_snapshot jsonb,
  notes            text,
  delivery_partner_id int REFERENCES users(id) ON DELETE SET NULL,
  accepted_at      timestamptz,
  delivered_at     timestamptz,
  cancelled_at     timestamptz,
  cancel_reason    text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_store_idx ON orders(store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status);

CREATE TABLE IF NOT EXISTS order_items (
  id             serial PRIMARY KEY,
  order_id       int NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id     int REFERENCES products(id) ON DELETE SET NULL,
  name_snapshot  text NOT NULL,
  price          numeric(12,2) NOT NULL,
  quantity       int NOT NULL DEFAULT 1,
  variant        text,
  subtotal       numeric(12,2) NOT NULL
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items(order_id);

CREATE TABLE IF NOT EXISTS delivery_zones (
  id              serial PRIMARY KEY,
  city_id         int NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  name            text NOT NULL,
  base_fee        numeric(12,2) NOT NULL DEFAULT 500,
  distance_fee_per_km numeric(12,2) NOT NULL DEFAULT 150,
  peak_fee        numeric(12,2) NOT NULL DEFAULT 0,
  partner_share_pct numeric(5,2) NOT NULL DEFAULT 80,
  is_active       boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS delivery_partners (
  id                  serial PRIMARY KEY,
  user_id             int UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_type        text NOT NULL DEFAULT 'motorcycle', -- bicycle | motorcycle | car | adaidata
  vehicle_model       text,
  vehicle_plate       text,
  city_id             int REFERENCES cities(id),
  zone                text,
  is_available        boolean NOT NULL DEFAULT false,
  verification_status text NOT NULL DEFAULT 'pending',    -- pending | verified | rejected
  verification_note   text,
  rating              numeric(2,1) NOT NULL DEFAULT 0,
  rating_count        int NOT NULL DEFAULT 0,
  total_deliveries    int NOT NULL DEFAULT 0,
  earnings_total      numeric(12,2) NOT NULL DEFAULT 0,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS delivery_requests (
  id             serial PRIMARY KEY,
  order_id       int NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  partner_id     int REFERENCES users(id) ON DELETE SET NULL,
  zone_id        int REFERENCES delivery_zones(id) ON DELETE SET NULL,
  city_id        int REFERENCES cities(id),
  distance_km    numeric(6,2) NOT NULL DEFAULT 0,
  estimated_fee  numeric(12,2) NOT NULL DEFAULT 0,
  partner_share  numeric(12,2) NOT NULL DEFAULT 0,
  platform_share numeric(12,2) NOT NULL DEFAULT 0,
  status         text NOT NULL DEFAULT 'open',  -- open | accepted | picked_up | delivered | declined | cancelled
  proof_url      text,
  proof_note     text,
  accepted_at    timestamptz,
  delivered_at   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS delivery_requests_status_idx ON delivery_requests(status);
CREATE INDEX IF NOT EXISTS delivery_requests_partner_idx ON delivery_requests(partner_id);

CREATE TABLE IF NOT EXISTS payments (
  id              serial PRIMARY KEY,
  order_id        int NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  method          text NOT NULL,          -- cash | bank_transfer | mobile_money | card
  provider        text NOT NULL DEFAULT 'dev',
  status          text NOT NULL DEFAULT 'pending',  -- pending | paid | failed | refunded
  amount          numeric(12,2) NOT NULL,
  currency        char(3) NOT NULL DEFAULT 'XOF',
  reference       text,
  payer_ref       text,
  idempotency_key text UNIQUE NOT NULL,
  is_demo         boolean NOT NULL DEFAULT true,
  confirmed_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_order_idx ON payments(order_id);

CREATE TABLE IF NOT EXISTS payment_events (
  id         serial PRIMARY KEY,
  payment_id int NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  payload    jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoices (
  id         serial PRIMARY KEY,
  order_id   int NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  number     text UNIQUE NOT NULL,
  amount     numeric(12,2) NOT NULL,
  currency   char(3) NOT NULL DEFAULT 'XOF',
  issued_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payouts (
  id          serial PRIMARY KEY,
  store_id    int REFERENCES stores(id) ON DELETE CASCADE,
  partner_id  int REFERENCES users(id) ON DELETE CASCADE,
  amount      numeric(12,2) NOT NULL,
  status      text NOT NULL DEFAULT 'pending',  -- pending | paid | rejected
  period_start date,
  period_end   date,
  reference    text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  paid_at      timestamptz
);

CREATE TABLE IF NOT EXISTS commissions (
  id         serial PRIMARY KEY,
  order_id   int NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  store_id   int REFERENCES stores(id) ON DELETE SET NULL,
  rate       numeric(5,2) NOT NULL,
  amount     numeric(12,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS refunds (
  id         serial PRIMARY KEY,
  order_id   int NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  payment_id int REFERENCES payments(id) ON DELETE SET NULL,
  amount     numeric(12,2) NOT NULL,
  reason     text,
  status     text NOT NULL DEFAULT 'pending',  -- pending | approved | rejected | paid
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reviews (
  id         serial PRIMARY KEY,
  order_id   int REFERENCES orders(id) ON DELETE SET NULL,
  product_id int REFERENCES products(id) ON DELETE CASCADE,
  store_id   int REFERENCES stores(id) ON DELETE CASCADE,
  author_id  int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating     int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    text,
  status     text NOT NULL DEFAULT 'published',  -- published | hidden
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_store_idx ON reviews(store_id);
CREATE INDEX IF NOT EXISTS reviews_product_idx ON reviews(product_id);

CREATE TABLE IF NOT EXISTS favorites (
  user_id    int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id int NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id          serial PRIMARY KEY,
  store_id    int NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_id   int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body        text NOT NULL,
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_thread_idx ON messages(store_id, customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id         serial PRIMARY KEY,
  user_id    int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       text NOT NULL,
  title      text NOT NULL,
  body       text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS jobs (
  id                  serial PRIMARY KEY,
  posted_by           int REFERENCES users(id) ON DELETE SET NULL,
  title               text NOT NULL,
  title_fr            text,
  description         text,
  category_id         int REFERENCES categories(id),
  city_id             int REFERENCES cities(id),
  neighborhood_id     int REFERENCES neighborhoods(id),
  pay_min             numeric(12,2),
  pay_max             numeric(12,2),
  pay_period          text NOT NULL DEFAULT 'month',  -- hour | day | week | month
  employment_type     text NOT NULL DEFAULT 'full_time', -- full_time | part_time | contract
  skills              text[] NOT NULL DEFAULT '{}',
  contact_method      text NOT NULL DEFAULT 'phone',  -- phone | whatsapp | email | in_app
  contact_value       text,
  verification_status text NOT NULL DEFAULT 'unverified', -- unverified | verified
  deadline            date,
  status              text NOT NULL DEFAULT 'published',  -- published | closed | removed
  created_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz
);
CREATE INDEX IF NOT EXISTS jobs_city_idx ON jobs(city_id);
CREATE INDEX IF NOT EXISTS jobs_status_idx ON jobs(status);

CREATE TABLE IF NOT EXISTS job_applications (
  id         serial PRIMARY KEY,
  job_id     int NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  user_id    int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message    text,
  status     text NOT NULL DEFAULT 'sent',  -- sent | viewed | shortlisted | rejected
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, user_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id           serial PRIMARY KEY,
  reporter_id  int REFERENCES users(id) ON DELETE SET NULL,
  target_type  text NOT NULL,  -- user | store | product | job | order | message
  target_id    int NOT NULL,
  reason       text NOT NULL,
  details      text,
  status       text NOT NULL DEFAULT 'open',  -- open | reviewing | resolved | dismissed
  resolution_note text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reports_status_idx ON reports(status);

CREATE TABLE IF NOT EXISTS verification_documents (
  id          serial PRIMARY KEY,
  user_id     int REFERENCES users(id) ON DELETE CASCADE,
  store_id    int REFERENCES stores(id) ON DELETE CASCADE,
  partner_id  int REFERENCES users(id) ON DELETE CASCADE,
  doc_type    text NOT NULL,
  file_url    text,
  status      text NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  note        text,
  reviewed_by int REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id          serial PRIMARY KEY,
  actor_id    int REFERENCES users(id) ON DELETE SET NULL,
  action      text NOT NULL,
  entity_type text,
  entity_id   int,
  meta        jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS platform_settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS banners (
  id         serial PRIMARY KEY,
  title      text NOT NULL,
  subtitle   text,
  image_url  text,
  link       text,
  placement  text NOT NULL DEFAULT 'home',
  city_id    int REFERENCES cities(id) ON DELETE SET NULL,
  is_active  boolean NOT NULL DEFAULT true,
  sort       int NOT NULL DEFAULT 0,
  starts_at  timestamptz,
  ends_at    timestamptz
);
