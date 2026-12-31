-- Teajia D1 Schema (SQLite)
-- Converted from Postgres db_setup.sql
--
-- Multi-account: every tenant-scoped table below has an `account_id TEXT`
-- column (added by migration 017). See migration 017_multi_account_patched.sql for
-- the full list of scoped tables and the accounts/account_members tables.

-- TODO: Migrate existing Matcha and Flower products to Herbal
-- UPDATE products SET type = 'Herbal' WHERE type IN ('Matcha', 'Flower');

-- 0. Accounts (multi-tenant root — see migration 017)
CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    legal_name TEXT,
    tagline TEXT,
    description TEXT,
    logo_url TEXT,
    cover_image_url TEXT,
    location_city TEXT,
    location_country TEXT,
    timezone TEXT DEFAULT 'UTC',
    currency_default TEXT DEFAULT 'USD',
    whatsapp_number TEXT,
    order_whatsapp_notifications_enabled INTEGER NOT NULL DEFAULT 0,
    contact_email TEXT,
    public_enabled INTEGER DEFAULT 1,
    public_shop_path TEXT,
    invoice_prefix TEXT,
    invoice_seq INTEGER NOT NULL DEFAULT 0,
    owner_user_id TEXT,
    personal_inventory_user_id TEXT REFERENCES users(id),
    status TEXT DEFAULT 'active',
    trust_tier TEXT DEFAULT 'basic',
    kind TEXT NOT NULL DEFAULT 'location',
    is_platform_owner INTEGER DEFAULT 0,
    host_contributor_id TEXT,
    ships_to_countries TEXT DEFAULT '[]',
    -- Freight, quoted in the currency it is paid in and converted to USD live.
    -- NULL means this shop has never set one and the code fallback applies; see
    -- worker/src/shippingRate.ts and migration 0009.
    default_shipping_rate_per_kg REAL,
    default_shipping_rate_currency TEXT,
    default_freight_service_id TEXT,
    -- BYOK: per-account OpenAI API key. Encrypted with AES-GCM in the worker
    -- via KEY_ENCRYPTION_SECRET (see migration 065). Plaintext is never stored.
    openai_api_key_encrypted TEXT,
    openai_api_key_last4 TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_accounts_host_contributor
  ON accounts(host_contributor_id) WHERE host_contributor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_accounts_kind ON accounts(kind);
CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_personal_inventory_user ON accounts(personal_inventory_user_id);

CREATE TABLE IF NOT EXISTS account_members (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,               -- owner | staff | viewer
    permissions TEXT NOT NULL DEFAULT '{}', -- JSON: per-member feature flags e.g. '{"ai_wisdom": true}'
    invited_by_user_id TEXT,
    invited_at TEXT,
    joined_at TEXT DEFAULT (datetime('now')),
    status TEXT DEFAULT 'active',
    UNIQUE(account_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_account_members_user ON account_members(user_id);
CREATE INDEX IF NOT EXISTS idx_account_members_account ON account_members(account_id);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_account_members_user_account
  ON account_members(user_id, account_id);

-- Network-wide tea reviews (cross-account, keyed by tea_key)
CREATE TABLE IF NOT EXISTS tea_reviews (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    tea_key TEXT NOT NULL,
    product_id TEXT,
    product_account_id TEXT,
    author_user_id TEXT NOT NULL,
    author_account_id TEXT NOT NULL,
    visibility TEXT DEFAULT 'network',  -- network | private | account
    session_date TEXT,
    rating INTEGER,
    notes TEXT,
    tasting TEXT,
    brew_params TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tea_reviews_key ON tea_reviews(tea_key);
CREATE INDEX IF NOT EXISTS idx_tea_reviews_author ON tea_reviews(author_user_id);
CREATE INDEX IF NOT EXISTS idx_tea_reviews_product ON tea_reviews(product_id);

-- 1. Products Table (scoped by account_id)
CREATE TABLE IF NOT EXISTS products (
    account_id TEXT, -- Nullable in migration 0000; this reference must describe the ledger
    tea_key TEXT,                                 -- Shared fingerprint across accounts
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    type TEXT NOT NULL,
    classification TEXT,
    cultivar TEXT,
    plant_kind TEXT CHECK (plant_kind IS NULL OR plant_kind IN ('mother_tree', 'single_bush', 'old_tree', 'wild', 'garden')),
    plant_kind_source TEXT CHECK (plant_kind_source IS NULL OR plant_kind_source IN ('seller', 'checked')),
    plant_age_years INTEGER CHECK (plant_age_years IS NULL OR plant_age_years > 0),
    plant_age_source TEXT CHECK (plant_age_source IS NULL OR plant_age_source IN ('seller', 'checked')),
    place_mountain TEXT,
    place_mountain_source TEXT CHECK (place_mountain_source IS NULL OR place_mountain_source IN ('seller', 'checked')),
    form TEXT,
    given_name TEXT,
    chinese_name TEXT,
    product_name TEXT NOT NULL,
    year INTEGER,
    origin_country TEXT,
    origin_region TEXT,
    description TEXT,
    tasting_notes TEXT DEFAULT '[]', -- JSON array stored as text
    image_url TEXT,
    status TEXT DEFAULT 'Active',
    vendor TEXT,
    stock_grams INTEGER DEFAULT 0,
    stock_movement_guard TEXT,
    personal_offer_source_id TEXT REFERENCES products(id),
    personal_offer_pack_price_usd REAL,
    personal_offer_price_amount REAL,
    personal_offer_price_currency TEXT,
    personal_offer_withdrawn_at TEXT,
    cost_amount REAL, -- migration 0018: no default. 0 here is a free tea, not an unrecorded one
    cost_currency TEXT DEFAULT 'USD',
    cost_currency_source TEXT, -- migration 0014: NULL = nobody ever stated the currency, so the DEFAULT above may be a guess
    shipping_rate_per_kg REAL, -- migration 0018: no default. NULL = unentered, takes the shop rate; 0 = Adrian said free
    freight_service_id TEXT REFERENCES logistics_services(id), -- migration 0148: NULL = shop rate; a service prices freight from its shipments or quote
    quantity_purchased INTEGER,
    session_reserve_grams INTEGER,
    low_stock_threshold INTEGER DEFAULT 100,
    recheck_stock INTEGER DEFAULT 0,
    markup_multiplier REAL, -- migration 0018: no default. NULL = follows SHOP_MARKUP_MULTIPLIER
    fixed_retail_price_usd REAL,
    is_personal INTEGER DEFAULT 0,
    can_reorder INTEGER DEFAULT 0,
    is_public INTEGER DEFAULT 1,
    is_featured INTEGER DEFAULT 0,
    is_curated INTEGER DEFAULT 0,
    lore TEXT,
    is_custom_wisdom INTEGER DEFAULT 0,
    show_wisdom INTEGER DEFAULT 1,
    processing_notes TEXT,
    terroir TEXT,
    mood TEXT,
    experience TEXT,
    material TEXT,           -- Teaware: e.g. "Yixing clay", "porcelain", "silver"
    capacity_ml INTEGER,     -- Teaware: vessel capacity in ml
    teaware_category TEXT,   -- Teaware: "pot" | "cup" | "tray" | "storage" | "accessory" | "decorative"
    additional_images TEXT DEFAULT '[]', -- JSON array of extra image URLs
    quantity_units INTEGER,  -- Teaware: count of items (instead of grams)
    vendor_id TEXT,                -- FK to customers table (vendor contact)
    is_sample INTEGER DEFAULT 0,                    -- Sample/trial tea not yet committed to inventory
    inventory_purpose TEXT CHECK (inventory_purpose IN ('working', 'sample', 'personal')),
    stock_known_at TEXT,
    in_transit INTEGER DEFAULT 0,                   -- Stock ordered but not yet physically arrived
    in_transit_grams INTEGER,
    in_transit_eta TEXT,
    bag_photo_url TEXT,
    tasting TEXT DEFAULT '{}',                    -- Structured tasting taxonomy JSON
    tasting_source TEXT,                          -- 'owner' | 'community' | NULL; NULL falls back to style baseline
    sold_out_at TEXT,                             -- When product auto-archived due to zero stock
    stock_verified_at TEXT,                        -- Last time stock was physically verified
    source_compass_entry_id TEXT,                  -- FK to tea_compass_entries(id) — which field note sourced this product
    owner_user_id TEXT,                          -- NULL = owned by the location; set = owned by a specific member/person (stock spine step 1)
    shown_in_shop INTEGER NOT NULL DEFAULT 1,
    sourced_by TEXT,
    roasted_by TEXT,
    vouched_by TEXT,
    slug TEXT,                                  -- Public web address. See 132_product_slugs.sql
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT,  -- Tracks admin edits for smart export; no default in migration 0000
    last_synced_at TEXT                         -- Last time markdown sync touched this row
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_open_personal_offer
  ON products(account_id, personal_offer_source_id)
  WHERE personal_offer_source_id IS NOT NULL AND personal_offer_withdrawn_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_account_compass_identity
  ON products(account_id, source_compass_entry_id,
    (CASE WHEN inventory_purpose IS NOT NULL THEN inventory_purpose = 'sample' ELSE COALESCE(is_sample, 0) = 1 END))
  WHERE source_compass_entry_id IS NOT NULL;

-- 1b. Customers Table (scoped by account_id)
CREATE TABLE IF NOT EXISTS customers (
    account_id TEXT NOT NULL,
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    name TEXT NOT NULL,
    chinese_name TEXT,
    company TEXT,
    email TEXT,
    phone TEXT,
    whatsapp TEXT,
    address TEXT,
    city TEXT,
    country TEXT,
    preferred_currency TEXT DEFAULT 'USD',
    tags TEXT DEFAULT '[]',        -- JSON array e.g. ["wholesale","vendor","vip"]
    notes TEXT,
    source TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_customers_id_account
  ON customers(id, account_id);

-- Global public-person identity. `account_id` is the editorial steward;
-- contributor_accounts below carries the person's many public store ties.
CREATE TABLE IF NOT EXISTS contributors (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id),
    user_id TEXT REFERENCES users(id),
    face_of_account_id TEXT REFERENCES accounts(id),
    contact_customer_id TEXT,
    display_name TEXT NOT NULL,
    business_name TEXT,
    chinese_name TEXT,
    role TEXT,
    pronouns TEXT,
    location_line TEXT,
    active_since TEXT,
    languages TEXT NOT NULL DEFAULT '[]',
    beginnings TEXT,
    now_text TEXT,
    now_stamp TEXT,
    now_updated_at TEXT,
    inspirations TEXT,
    closing TEXT,
    avatar_url TEXT,
    portrait_url TEXT,
    portrait_caption TEXT,
    -- CSS object-position, "50% 30%"; NULL is the centre. Migration 0024.
    portrait_focus TEXT,
    avatar_focus TEXT,
    voice_clip_url TEXT,
    voice_clip_caption TEXT,
    pouring_today_product_id TEXT,
    pouring_today_note TEXT,
    where_to_find_text TEXT,
    -- {platform, value, qr_image_url?}[]; platform is one of wechat, instagram,
    -- website, other. Migration 0021 rewrote the old {label, url}[] rows.
    links TEXT NOT NULL DEFAULT '[]',
    is_published INTEGER NOT NULL DEFAULT 0,
    unpublished_at TEXT,
    -- 'family' | 'creator' | 'master'; NULL is a page from before the family. Migration 0074.
    page_tier TEXT,
    -- The people list. founding_member = 1 is the owner's pick for "Founding
    -- members"; list_pinned_at is when he pinned them to the top of their group.
    -- Migration 0077.
    founding_member INTEGER NOT NULL DEFAULT 0,
    list_pinned_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_contributors_account ON contributors(account_id);
CREATE INDEX IF NOT EXISTS idx_contributors_published ON contributors(is_published, account_id);
CREATE INDEX IF NOT EXISTS idx_contributors_user ON contributors(user_id);
CREATE TABLE IF NOT EXISTS contributor_user_link_conflicts (
  contributor_id TEXT PRIMARY KEY REFERENCES contributors(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  kept_contributor_id TEXT NOT NULL REFERENCES contributors(id),
  discovered_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_contributors_linked_user ON contributors(user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_contributors_face_of_account ON contributors(face_of_account_id) WHERE face_of_account_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS seasonal_calendar (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  region TEXT NOT NULL,
  month_start INTEGER NOT NULL,
  month_end INTEGER NOT NULL,
  day_start INTEGER,
  day_end INTEGER,
  line TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seasonal_calendar_region ON seasonal_calendar(region, account_id);

-- 2. Exchange Rates Table
CREATE TABLE IF NOT EXISTS exchange_rates (
    currency TEXT PRIMARY KEY,
    rate_to_usd REAL NOT NULL,
    last_updated TEXT DEFAULT (datetime('now'))
);

-- Insert Default Rates
INSERT OR IGNORE INTO exchange_rates (currency, rate_to_usd) VALUES
('USD', 1.0),
('NT', 32.3),
('Yuan', 7.2),
('IDR', 16210),
('JPY', 150.0),
('MYR', 4.7),
('HKD', 7.8),
('AUD', 1.52);

-- 3. Invoices Table (scoped by account_id)
CREATE TABLE IF NOT EXISTS invoices (
    account_id TEXT NOT NULL,
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    invoice_number TEXT NOT NULL,
    create_idempotency_key TEXT,
    create_fingerprint TEXT,
    customer_name TEXT,
    customer_whatsapp TEXT,
    customer_id TEXT,              -- FK to customers table
    display_currency TEXT,
    shipping_cost_usd REAL DEFAULT 0,
    shipping_destination TEXT,
    delivery_address TEXT,
    checkout_shipping_grams INTEGER,
    order_payment_deadline TEXT,
    fulfillment_method TEXT CHECK (fulfillment_method IS NULL OR fulfillment_method IN ('bali_pickup', 'us_shipping')),
    shipping_quote_status TEXT CHECK (shipping_quote_status IS NULL OR shipping_quote_status IN ('requested', 'confirmed')),
    shipping_quote_revision INTEGER NOT NULL DEFAULT 0,
    bali_method TEXT CHECK (bali_method IS NULL OR bali_method IN ('gosend','pickup')),
    bali_rate REAL CHECK (bali_rate > 0),
    bali_subtotal_idr INTEGER CHECK (bali_subtotal_idr > 0),
    bali_fare_idr INTEGER CHECK (bali_fare_idr >= 0),
    bali_unavailable INTEGER NOT NULL DEFAULT 0 CHECK (bali_unavailable IN (0,1)),
    tracking_number TEXT,
    stock_exception TEXT,
    source_inquiry_id TEXT,
    cancelled_at TEXT,
    refund_required INTEGER NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'Draft',
    inventory_deducted INTEGER DEFAULT 0,
    deleted_at TEXT,                          -- Soft-delete timestamp
    notes TEXT,                              -- Free-text notes on the invoice
    source_event_id TEXT,                    -- FK to events table (sale attributed to an event)
    source_collection_id TEXT,               -- FK to collections table (draft created from a collection share)
    source_publication_id TEXT,              -- FK to collection_publications table (the specific share link)
    payment_status TEXT DEFAULT 'unpaid',    -- unpaid | partial | paid
    payment_date TEXT,
    payment_method TEXT,
    fulfilled_at TEXT,
    buyer_received_at TEXT,                  -- the buyer's own word that it arrived
    fulfillment_claim_token TEXT,
    fulfillment_claimed_at TEXT,
    sold_by_user_id TEXT REFERENCES users(id),
    payment_recipient_user_id TEXT REFERENCES users(id),
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pay_invoice_keeps (
    id TEXT NOT NULL UNIQUE,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (account_id, invoice_id)
);
CREATE INDEX IF NOT EXISTS idx_pay_invoice_keeps_user ON pay_invoice_keeps(user_id);

-- 4. Invoice Line Items Table
CREATE TABLE IF NOT EXISTS order_whatsapp_outbox (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  order_ref TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_contact TEXT,
  delivery_location TEXT,
  order_summary TEXT,
  invoice_url TEXT NOT NULL,
  message_purpose TEXT NOT NULL DEFAULT 'owner_notification',
  recipient_number TEXT,
  consent_at TEXT,
  state TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  lease_token TEXT,
  lease_expires_at TEXT,
  provider_message_id TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(account_id, invoice_id)
);
CREATE INDEX IF NOT EXISTS idx_order_whatsapp_outbox_due ON order_whatsapp_outbox(state, next_attempt_at);

-- 4. Invoice Line Items Table
CREATE TABLE IF NOT EXISTS invoice_line_items (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    account_id TEXT,
    invoice_id TEXT REFERENCES invoices(id),
    product_id TEXT REFERENCES products(id),
    custom_name TEXT,
    quantity INTEGER NOT NULL,
    price_at_sale REAL NOT NULL,
    stock_owner_user_id TEXT REFERENCES users(id),
    sales_grant_id TEXT REFERENCES sales_grants(id),
    owner_share_type TEXT NOT NULL DEFAULT 'percent' CHECK(owner_share_type IN ('percent','fixed')),
    owner_share_value REAL NOT NULL DEFAULT 100
);

-- Money gets its own records.
--
-- Before this table the system knew only a status word on the invoice, which
-- could say "partial" without storing how much, and could never hold a
-- customer's report of a transfer separately from money actually seen. One row
-- per payment fixes both and gives a payment history for free.
--
-- The whole boundary of the feature lives in two columns. `claimed_by` says who
-- put the row there, `status` says whether it is money. A customer writes
-- ('customer','claimed') and that changes nothing about what the order is owed.
-- Only a ('*','confirmed') row counts toward paid, and only an operator can
-- move a row into that state.
CREATE TABLE IF NOT EXISTS invoice_payments (
  id                  TEXT PRIMARY KEY,
  invoice_id          TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  account_id          TEXT NOT NULL REFERENCES accounts(id),
  amount_usd          REAL NOT NULL CHECK (amount_usd > 0),
  amount_original     REAL,
  currency            TEXT,
  payment_method_id   TEXT REFERENCES payment_methods(id),
  method_label        TEXT,
  reference           TEXT,
  note                TEXT,
  status              TEXT NOT NULL DEFAULT 'claimed'
                        CHECK (status IN ('claimed','confirmed','rejected')),
  claimed_by          TEXT NOT NULL CHECK (claimed_by IN ('customer','operator')),
  claimed_at          TEXT NOT NULL DEFAULT (datetime('now')),
  confirmed_by_user_id TEXT REFERENCES users(id),
  confirmed_at        TEXT,
  request_id          TEXT,
  created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoice_payment_request_once
  ON invoice_payments(account_id, invoice_id, request_id) WHERE request_id IS NOT NULL;
-- The protected invoice link, the operator and agent tools all use this ledger.
-- One payment is for the full confirmed local price. Repeated request IDs are
-- handled by the existing unique index. Never let two confirmations race.
CREATE TRIGGER IF NOT EXISTS bali_transfer_on_insert
BEFORE INSERT ON invoice_payments
WHEN EXISTS (
  SELECT 1 FROM invoices i WHERE i.id=NEW.invoice_id AND i.bali_method IS NOT NULL
    AND (i.account_id<>NEW.account_id OR i.status<>'Pending' OR i.deleted_at IS NOT NULL
      OR i.fulfillment_claim_token IS NOT NULL OR i.bali_fare_idr IS NULL OR NEW.currency IS NOT 'IDR'
      OR NEW.amount_original IS NOT (i.bali_subtotal_idr + i.bali_fare_idr)
      OR NEW.amount_usd IS NOT ROUND(i.shipping_cost_usd + (
           SELECT SUM(l.quantity*l.price_at_sale) FROM invoice_line_items l
           WHERE l.invoice_id=i.id AND l.account_id=i.account_id), 2)
      OR NOT (julianday(i.order_payment_deadline)>julianday('now'))
      OR i.order_payment_deadline IS NULL
      OR EXISTS (SELECT 1 FROM invoice_payments p WHERE p.invoice_id=i.id
        AND p.status IN ('claimed','confirmed') AND (NEW.request_id IS NULL OR p.request_id IS NOT NEW.request_id)))
)
BEGIN SELECT RAISE(ABORT, 'bali_transfer_conflict'); END;

CREATE TRIGGER IF NOT EXISTS bali_transfer_on_confirmation
BEFORE UPDATE OF status ON invoice_payments
WHEN NEW.status='confirmed' AND OLD.status<>'confirmed' AND EXISTS (
  SELECT 1 FROM invoices i WHERE i.id=NEW.invoice_id AND i.bali_method IS NOT NULL
    AND (i.status<>'Pending' OR i.deleted_at IS NOT NULL OR i.bali_fare_idr IS NULL
      OR NEW.currency IS NOT 'IDR' OR NEW.amount_original IS NOT (i.bali_subtotal_idr + i.bali_fare_idr)
      OR EXISTS (SELECT 1 FROM invoice_payments p WHERE p.invoice_id=i.id AND p.id<>NEW.id AND p.status='confirmed'))
)
BEGIN SELECT RAISE(ABORT, 'bali_transfer_conflict'); END;

CREATE TRIGGER IF NOT EXISTS invoice_payment_no_confirmed_on_void_insert
BEFORE INSERT ON invoice_payments
WHEN NEW.status='confirmed' AND EXISTS (SELECT 1 FROM invoices WHERE id=NEW.invoice_id AND account_id=NEW.account_id AND status='Void')
BEGIN SELECT RAISE(ABORT, 'confirmed_payment_on_void_invoice'); END;
CREATE TRIGGER IF NOT EXISTS invoice_payment_no_confirmed_on_void_update
BEFORE UPDATE OF status ON invoice_payments
WHEN NEW.status='confirmed' AND EXISTS (SELECT 1 FROM invoices WHERE id=NEW.invoice_id AND account_id=NEW.account_id AND status='Void')
BEGIN SELECT RAISE(ABORT, 'confirmed_payment_on_void_invoice'); END;
CREATE TRIGGER IF NOT EXISTS invoice_no_paid_legacy_void
BEFORE UPDATE OF status ON invoices
WHEN NEW.status='Void' AND OLD.status!='Void' AND COALESCE(NEW.refund_required,0)=0
  AND EXISTS (SELECT 1 FROM invoice_payments WHERE invoice_id=OLD.id AND account_id=OLD.account_id AND status='confirmed')
BEGIN SELECT RAISE(ABORT, 'paid_invoice_requires_refund_flag'); END;

-- Two reads exist and these are them.
--
-- 1. "What has been paid on these invoices" — the aggregate every invoice-shaped
--    response now runs once per page, keyed by invoice with the status in the
--    index so the conditional sums never touch the table.
CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice
  ON invoice_payments(invoice_id, status);

-- 2. "Which reports are still waiting on me" — the admin lists pending claims
--    across every order in the account, so account plus status leads.
CREATE INDEX IF NOT EXISTS idx_invoice_payments_account_status
  ON invoice_payments(account_id, status, claimed_at DESC);

CREATE TABLE IF NOT EXISTS stock_holds (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  held_grams REAL NOT NULL DEFAULT 0,
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_stock_holds_invoice ON stock_holds(account_id, invoice_id);
CREATE INDEX IF NOT EXISTS idx_stock_holds_product ON stock_holds(account_id, product_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_account_invoice_number_active
  ON invoices(account_id, invoice_number)
  WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_account_create_key
  ON invoices(account_id, create_idempotency_key)
  WHERE create_idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_fulfillment_claim
  ON invoices(account_id, fulfillment_claim_token);
CREATE TRIGGER IF NOT EXISTS trg_products_nonnegative_stock
BEFORE UPDATE OF stock_grams ON products
FOR EACH ROW WHEN NEW.stock_grams < 0
BEGIN
  SELECT RAISE(ABORT, 'stock_grams cannot be negative');
END;

-- 5. Users Table
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    email TEXT UNIQUE NOT NULL,
    username TEXT,
    name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',  -- legacy: 'owner', 'admin', 'user'
    platform_role TEXT DEFAULT NULL,    -- NULL | 'platform_admin' | 'platform_owner' (one platform_owner max)
    session_version INTEGER NOT NULL DEFAULT 0,
    email_verified_at TEXT,
    admin_request_status TEXT NOT NULL DEFAULT 'none',  -- 'none', 'pending', 'approved', 'denied'
    admin_requested_at TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

-- An explicitly linked, existing Google subject can use one canonical profile.
-- Provisioned by a trusted operation. No public registration path writes here.
CREATE TABLE IF NOT EXISTS user_google_login_aliases (
    google_subject TEXT PRIMARY KEY NOT NULL,
    source_user_id TEXT UNIQUE NOT NULL REFERENCES users(id),
    profile_user_id TEXT NOT NULL REFERENCES users(id),
    CHECK (source_user_id <> profile_user_id)
);
CREATE INDEX IF NOT EXISTS idx_user_google_login_aliases_profile ON user_google_login_aliases(profile_user_id);

CREATE TABLE IF NOT EXISTS sales_grants (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  seller_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_by_user_id TEXT NOT NULL REFERENCES users(id),
  price_floor REAL,
  owner_share_type TEXT NOT NULL DEFAULT 'percent' CHECK(owner_share_type IN ('percent','fixed')),
  owner_share_value REAL NOT NULL DEFAULT 100,
  quantity_limit REAL,
  starts_at TEXT,
  expires_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sales_settlements (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  line_item_id TEXT NOT NULL REFERENCES invoice_line_items(id),
  product_id TEXT REFERENCES products(id),
  stock_owner_user_id TEXT REFERENCES users(id),
  seller_user_id TEXT NOT NULL REFERENCES users(id),
  grant_id TEXT REFERENCES sales_grants(id),
  gross_amount REAL NOT NULL,
  owner_amount REAL NOT NULL,
  seller_amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'owed' CHECK(status IN ('owed','paid','reversed')),
  reversed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(account_id, line_item_id)
);
CREATE INDEX IF NOT EXISTS idx_sales_grants_account_product_seller
  ON sales_grants(account_id, product_id, seller_user_id);
CREATE INDEX IF NOT EXISTS idx_sales_grants_account_seller_active
  ON sales_grants(account_id, seller_user_id, revoked_at, starts_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_sales_settlements_account_status
  ON sales_settlements(account_id, status);
CREATE INDEX IF NOT EXISTS idx_sales_settlements_account_seller
  ON sales_settlements(account_id, seller_user_id);
CREATE INDEX IF NOT EXISTS idx_sales_settlements_account_owner
  ON sales_settlements(account_id, stock_owner_user_id);
CREATE TRIGGER IF NOT EXISTS trg_stock_holds_available_quantity
BEFORE INSERT ON stock_holds
FOR EACH ROW WHEN NEW.held_grams < 0
BEGIN
  SELECT RAISE(ABORT, 'insufficient available stock');
END;

CREATE TABLE IF NOT EXISTS private_recordings (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    object_key TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    transcript TEXT,
    last_error_code TEXT,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_private_recordings_owner ON private_recordings(account_id, user_id, created_at);

CREATE TABLE IF NOT EXISTS identity_email_verifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email_normalized TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose = 'signup-email'),
    code_hash TEXT NOT NULL,
    client_nonce_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    consumed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_identity_email_verifications_user ON identity_email_verifications(user_id, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS provider_jobs (
    account_id TEXT NOT NULL,
    operation TEXT NOT NULL,
    owner_user_id TEXT NOT NULL,
    lock_token TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (account_id, operation)
);

CREATE TABLE IF NOT EXISTS mcp_confirmation_tickets (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  token_id TEXT,                          -- issuing mcp_tokens.id (migration 088); NULL = legacy ticket
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE INDEX IF NOT EXISTS idx_mcp_confirmation_tickets_account_active
  ON mcp_confirmation_tickets(account_id, consumed_at, expires_at);

-- Platform-level audit log (cross-account admin actions)
CREATE TABLE IF NOT EXISTS platform_audit_log (
  id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  action      TEXT NOT NULL,
  actor_id    TEXT,
  actor_email TEXT,
  target_type TEXT,
  target_id   TEXT,
  details     TEXT DEFAULT '{}',
  created_at  TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_platform_audit_created ON platform_audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_audit_actor   ON platform_audit_log(actor_id);
CREATE INDEX IF NOT EXISTS idx_platform_audit_target  ON platform_audit_log(target_id);

-- Account-level feature flags (platform owner enables per account)
CREATE TABLE IF NOT EXISTS account_features (
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  feature     TEXT NOT NULL,  -- e.g. 'ai_wisdom_generation'
  enabled     INTEGER NOT NULL DEFAULT 0,
  enabled_by  TEXT REFERENCES users(id),
  enabled_at  TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, feature)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username) WHERE username IS NOT NULL;

-- Canonical tea identity and per-account listing mirror (migrations 048, 051,
-- 090, 092, and 103). Profiles must precede listings because listings carry a
-- required profile reference.
CREATE TABLE IF NOT EXISTS tea_profiles (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  slug TEXT UNIQUE NOT NULL,
  originated_by_account_id TEXT NOT NULL REFERENCES accounts(id),
  curated_by_account_id TEXT NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL,
  chinese_name TEXT,
  type TEXT,
  form TEXT,
  origin_country TEXT,
  origin_region TEXT,
  varietal TEXT,
  harvest_year TEXT,
  description TEXT,
  lore TEXT,
  processing_notes TEXT,
  terroir TEXT,
  mood TEXT,
  experience TEXT,
  tasting_notes TEXT DEFAULT '[]',
  image_url TEXT,
  canonical_photos TEXT DEFAULT '[]',
  flavor_tags TEXT DEFAULT '[]',
  mood_tags TEXT DEFAULT '[]',
  wholesale_margin_pct INTEGER,
  network_visible INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'published',
  suggested_for_network_at TEXT,
  suggested_for_network_by_user_id TEXT REFERENCES users(id),
  suggested_for_network_note TEXT,
  adoption_decision TEXT,
  adoption_decided_at TEXT,
  adoption_decided_by_user_id TEXT REFERENCES users(id),
  adoption_decline_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_profiles_originated ON tea_profiles(originated_by_account_id);
CREATE INDEX IF NOT EXISTS idx_profiles_curated ON tea_profiles(curated_by_account_id);
CREATE INDEX IF NOT EXISTS idx_profiles_network ON tea_profiles(network_visible, status);
CREATE INDEX IF NOT EXISTS idx_profiles_type ON tea_profiles(type);
CREATE INDEX IF NOT EXISTS idx_profiles_adoption_pending
  ON tea_profiles(adoption_decision, suggested_for_network_at)
  WHERE adoption_decision = 'pending';

CREATE TABLE IF NOT EXISTS product_listings (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  profile_id TEXT NOT NULL REFERENCES tea_profiles(id),
  stock_grams INTEGER DEFAULT 0,
  low_stock_threshold INTEGER DEFAULT 100,
  recheck_stock INTEGER DEFAULT 0,
  fixed_retail_price_usd REAL,
  markup_multiplier REAL, -- migration 0018: no default. NULL = follows SHOP_MARKUP_MULTIPLIER
  vendor TEXT,
  vendor_id TEXT,
  cost_amount REAL, -- migration 0018: no default. 0 here is a free tea, not an unrecorded one
  cost_currency TEXT DEFAULT 'USD',
  cost_currency_source TEXT, -- migration 0014: NULL = nobody ever stated the currency, so the DEFAULT above may be a guess
  shipping_rate_per_kg REAL, -- migration 0018: no default. NULL = unentered, takes the shop rate; 0 = Adrian said free
  quantity_purchased INTEGER,
  source_compass_entry_id TEXT,
  stock_verified_at TEXT,
  store_note TEXT,
  listing_photos TEXT DEFAULT '[]',
  hide_canonical_photos INTEGER NOT NULL DEFAULT 0,
  is_personal INTEGER DEFAULT 0,
  can_reorder INTEGER DEFAULT 0,
  is_public INTEGER DEFAULT 1,
  is_featured INTEGER DEFAULT 0,
  is_curated INTEGER DEFAULT 0,
  is_sample INTEGER DEFAULT 0,
  in_transit INTEGER DEFAULT 0,
  show_wisdom INTEGER DEFAULT 1,
  is_custom_wisdom INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active', -- draft | active | archived
  archived_at TEXT,
  archived_reason TEXT,
  sold_out_at TEXT,
  tasting TEXT DEFAULT '{}',
  tasting_source TEXT,
  legacy_product_id TEXT,
  owner_user_id TEXT,
  shown_in_shop INTEGER NOT NULL DEFAULT 1,
  inventory_purpose TEXT CHECK (inventory_purpose IN ('working', 'sample', 'personal')),
  stock_known_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(account_id, profile_id)
);
CREATE INDEX IF NOT EXISTS idx_listings_account ON product_listings(account_id);
CREATE INDEX IF NOT EXISTS idx_listings_profile ON product_listings(profile_id);
CREATE INDEX IF NOT EXISTS idx_listings_account_status ON product_listings(account_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_legacy ON product_listings(legacy_product_id);
CREATE INDEX IF NOT EXISTS idx_listings_account_owner ON product_listings(account_id, owner_user_id);

CREATE TABLE IF NOT EXISTS contributor_accounts (
  contributor_id TEXT NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  public_role TEXT,
  is_host INTEGER NOT NULL DEFAULT 0 CHECK (is_host IN (0, 1)),
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (contributor_id, account_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_contributor_accounts_host ON contributor_accounts(account_id) WHERE is_host = 1;
CREATE INDEX IF NOT EXISTS idx_contributor_accounts_account ON contributor_accounts(account_id, display_order, contributor_id);

CREATE TABLE IF NOT EXISTS contributor_profile_drafts (
  contributor_id TEXT PRIMARY KEY REFERENCES contributors(id) ON DELETE CASCADE,
  payload TEXT NOT NULL DEFAULT '{}',
  approval_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending','approved','changes_requested')),
  submitted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  reviewer_note TEXT CHECK (reviewer_note IS NULL OR length(reviewer_note) <= 1000),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS profile_favorites (
  contributor_id TEXT NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  tea_profile_id TEXT NOT NULL REFERENCES tea_profiles(id) ON DELETE CASCADE,
  source_account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  source_product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  source_listing_id TEXT REFERENCES product_listings(id) ON DELETE SET NULL,
  note TEXT CHECK (note IS NULL OR length(note) <= 280),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (contributor_id, tea_profile_id),
  CHECK (source_product_id IS NULL OR source_listing_id IS NULL),
  CHECK ((source_product_id IS NULL AND source_listing_id IS NULL) OR source_account_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_profile_favorites_public ON profile_favorites(contributor_id, is_public, position);

-- Photos of a tea master at work, not a headshot. One row per image, same
-- shape as profile_favorites and payment_methods above, so adding or
-- removing one picture never rewrites the whole set. 3 to 5 images is the
-- editorial ceiling; the admin editor enforces that, not this table.
CREATE TABLE IF NOT EXISTS contributor_gallery_images (
  id TEXT PRIMARY KEY,
  contributor_id TEXT NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT CHECK (caption IS NULL OR length(caption) <= 280),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- CSS object-position, "50% 30%"; NULL is the centre. Migration 0024.
  focus TEXT
);
CREATE INDEX IF NOT EXISTS idx_contributor_gallery_images_contributor
  ON contributor_gallery_images(contributor_id, position);

CREATE TABLE IF NOT EXISTS payment_methods (
  id TEXT PRIMARY KEY,
  contributor_id TEXT NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
  method_type TEXT NOT NULL CHECK (method_type IN ('bank_transfer','payment_link','provider_qr','other')),
  label TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 80),
  recipient_name TEXT NOT NULL CHECK (length(trim(recipient_name)) BETWEEN 1 AND 120),
  account_identifier TEXT CHECK (account_identifier IS NULL OR length(account_identifier) <= 240),
  instructions TEXT CHECK (instructions IS NULL OR length(instructions) <= 1000),
  external_url TEXT,
  qr_image_url TEXT,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_published INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_payment_methods_contributor ON payment_methods(contributor_id, account_id, is_published, position);

CREATE TABLE IF NOT EXISTS payment_method_audit_events (
  id TEXT PRIMARY KEY,
  contributor_id TEXT NOT NULL,
  payment_method_id TEXT NOT NULL,
  actor_user_id TEXT,
  action TEXT NOT NULL CHECK (action IN ('created','updated','deleted')),
  changed_fields TEXT NOT NULL DEFAULT '[]',
  redacted_snapshot TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_payment_method_audit_contributor
  ON payment_method_audit_events(contributor_id, created_at, id);
CREATE TRIGGER IF NOT EXISTS payment_method_audit_events_immutable_update
BEFORE UPDATE ON payment_method_audit_events BEGIN
  SELECT RAISE(ABORT, 'payment audit events are immutable');
END;
CREATE TRIGGER IF NOT EXISTS payment_method_audit_events_immutable_delete
BEFORE DELETE ON payment_method_audit_events BEGIN
  SELECT RAISE(ABORT, 'payment audit events are immutable');
END;

-- Pay is private, and approval is permanent (migration 0022). Who may open a
-- contributor's pay sheet: an ACCOUNT they approved (payment_access_grants,
-- no revoke, no expiry) or a LINK they handed out (payment_share_links, one
-- per invoice or one open link per contributor; the token is the capability).
CREATE TABLE IF NOT EXISTS payment_access_grants (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  contributor_id TEXT NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  grantee_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_via TEXT NOT NULL CHECK (granted_via IN ('request', 'link')),
  invoice_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (contributor_id, grantee_user_id)
);
CREATE INDEX IF NOT EXISTS idx_payment_access_grants_contributor
  ON payment_access_grants(contributor_id, status, requested_at);
CREATE INDEX IF NOT EXISTS idx_payment_access_grants_grantee
  ON payment_access_grants(grantee_user_id, contributor_id);

CREATE TABLE IF NOT EXISTS payment_share_links (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  contributor_id TEXT NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  invoice_id TEXT,
  token TEXT NOT NULL UNIQUE,
  created_by_user_id TEXT,
  open_count INTEGER NOT NULL DEFAULT 0 CHECK (open_count >= 0),
  last_opened_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_payment_share_links_invoice
  ON payment_share_links(invoice_id) WHERE invoice_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_payment_share_links_contributor_open
  ON payment_share_links(contributor_id) WHERE invoice_id IS NULL;

-- A Read story is published or taken down from the story itself (migration
-- 0030). One row per /read path; a row overrides ARTICLE_LIVE in both
-- directions, no row means the map decides.
CREATE TABLE IF NOT EXISTS read_publish_state (
  path TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('live', 'draft')),
  changed_by TEXT,
  changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_read_publish_state_account
  ON read_publish_state(account_id);

-- 5b. Password Reset Tokens Table
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
);

-- 6. Activity Logs Table
CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    user_email TEXT,
    action TEXT,
    details TEXT,
    entity_type TEXT,             -- product, invoice, customer, etc.
    entity_id TEXT,               -- ID of affected entity
    account_id TEXT,              -- tenant scope (added for multi-account)
    created_at TEXT DEFAULT (datetime('now'))
);

-- 6b. Expected inventory receipts. Define these before stock_ledger so a fresh
-- schema never creates a ledger foreign key against a not-yet-declared table.
CREATE TABLE IF NOT EXISTS inventory_receipts (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    state TEXT NOT NULL DEFAULT 'planned' CHECK (state IN ('planned','ordered','in_transit','partially_received','received','cancelled')),
    vendor_name TEXT,
    source_kind TEXT NOT NULL,
    source_ref TEXT,
    eta TEXT,
    created_by_user_id TEXT NOT NULL REFERENCES users(id),
    idempotency_key TEXT NOT NULL,
    request_fingerprint TEXT NOT NULL,
    transport_mode TEXT CHECK (transport_mode IS NULL OR transport_mode IN ('air', 'sea', 'land', 'courier')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(account_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_inventory_receipts_account_state ON inventory_receipts(account_id, state, created_at);

CREATE TABLE IF NOT EXISTS inventory_receipt_lines (
    id TEXT PRIMARY KEY,
    receipt_id TEXT NOT NULL REFERENCES inventory_receipts(id) ON DELETE CASCADE,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    expected_quantity REAL NOT NULL CHECK (expected_quantity > 0),
    received_quantity REAL NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
    cancelled_quantity REAL NOT NULL DEFAULT 0 CHECK (cancelled_quantity >= 0),
    unit TEXT NOT NULL CHECK (unit IN ('g','unit')),
    intended_purpose TEXT NOT NULL CHECK (intended_purpose IN ('working','sample','personal')),
    source_kind TEXT NOT NULL,
    source_ref TEXT,
    intake_batch_id TEXT REFERENCES batches(id) ON DELETE SET NULL,
    original_cost_amount REAL,
    original_cost_currency TEXT,
    original_unit_cost REAL,
    pack_count REAL,
    original_cost_amount_exact TEXT,
    original_unit_cost_exact TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (received_quantity + cancelled_quantity <= expected_quantity)
);
CREATE INDEX IF NOT EXISTS idx_inventory_receipt_lines_receipt ON inventory_receipt_lines(account_id, receipt_id);

-- 6c. Stock Ledger Table (audit trail for stock changes)
CREATE TABLE IF NOT EXISTS stock_ledger (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    product_id TEXT NOT NULL REFERENCES products(id),
    delta INTEGER NOT NULL,           -- Change amount (+100, -50, etc.)
    balance_after INTEGER NOT NULL,   -- Stock after the change
    reason TEXT NOT NULL,             -- MANUAL_ADJUST, FULFILLMENT, VOID, MANUAL_INCREMENT
    source_invoice_id TEXT,           -- FK to invoices (if change was from invoice)
    source_invoice_number TEXT,       -- Denormalized for easy display
    user_email TEXT,
    note TEXT,                        -- Human-readable description
    batch_id TEXT,                    -- FK to batches: which intake shipment/session this arrival belonged to
    receipt_proposal_id TEXT REFERENCES curate_receipt_proposals(id) ON DELETE SET NULL,
    inventory_receipt_line_id TEXT REFERENCES inventory_receipt_lines(id) ON DELETE SET NULL,
    movement_unit TEXT CHECK (movement_unit IS NULL OR movement_unit IN ('gram', 'unit')),
    movement_type TEXT CHECK (movement_type IS NULL OR movement_type IN ('receipt','sale','sample_use','gift','waste','return','recount','transfer')),
    idempotency_key TEXT,
    source_compass_entry_id TEXT REFERENCES tea_compass_entries(id) ON DELETE SET NULL,
    movement_fingerprint TEXT,
    account_id TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS curate_receipt_proposals (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    compass_entry_id TEXT REFERENCES tea_compass_entries(id) ON DELETE SET NULL,
    import_id TEXT REFERENCES curate_import_batches(id) ON DELETE SET NULL,
    import_item_id TEXT REFERENCES curate_import_items(id) ON DELETE SET NULL,
    product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
    batch_id TEXT REFERENCES batches(id) ON DELETE SET NULL,
    product_name TEXT,
    product_type TEXT,
    purpose TEXT NOT NULL CHECK (purpose IN ('working', 'sample', 'personal')),
    quantity REAL NOT NULL CHECK (quantity > 0),
    unit TEXT NOT NULL CHECK (unit IN ('g', 'unit')),
    acquisition_kind TEXT NOT NULL CHECK (acquisition_kind IN ('purchase', 'free_sample', 'gift', 'transfer', 'other')),
    -- Ordered, on the way, or already here (migration 0044). NULL means nobody
    -- said; the order rows written before the column existed are honestly NULL.
    acquisition_state TEXT CHECK (acquisition_state IS NULL OR acquisition_state IN ('ordered', 'in_transit', 'received')),
    -- The parcel's number, for a tea bought outside an order (migration 0201).
    tracking_number TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    idempotency_key TEXT NOT NULL,
    ledger_id TEXT REFERENCES stock_ledger(id) ON DELETE SET NULL,
    proposed_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(account_id, idempotency_key), UNIQUE(ledger_id)
);
CREATE INDEX IF NOT EXISTS idx_receipt_proposals_account_status ON curate_receipt_proposals(account_id, status, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_ledger_receipt_proposal ON stock_ledger(receipt_proposal_id) WHERE receipt_proposal_id IS NOT NULL;

-- 6c. Intake Batches (group stock arrivals into named shipments / sessions)
CREATE TABLE IF NOT EXISTS batches (
    id          TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    account_id  TEXT NOT NULL,
    label       TEXT NOT NULL,
    intake_date TEXT,                 -- real-world acquisition date the operator asserts (nullable)
    vendor      TEXT,
    note        TEXT,
    created_at  TEXT DEFAULT (datetime('now'))
);

-- 7. Teaware Collection Table (personal collection, organised by category)
CREATE TABLE IF NOT EXISTS teaware_collection (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    name TEXT NOT NULL,
    chinese_name TEXT,
    category TEXT NOT NULL,          -- pot, cup, gaiwan, tray, storage, accessory, decorative, chaxi
    material TEXT,                   -- Yixing clay, porcelain, silver, bamboo, glass, etc.
    capacity_ml INTEGER,
    origin TEXT,                     -- Where it's from (region/country)
    artist TEXT,                     -- Artisan or maker
    year_acquired TEXT,
    purchase_price REAL,
    purchase_currency TEXT DEFAULT 'USD',
    description TEXT,
    condition TEXT DEFAULT 'excellent',  -- excellent, good, fair, worn
    is_favorite INTEGER DEFAULT 0,
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- 8. Teaware Photos Table (multiple photos per collection item)
CREATE TABLE IF NOT EXISTS teaware_photos (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    teaware_id TEXT NOT NULL REFERENCES teaware_collection(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    caption TEXT,
    is_primary INTEGER DEFAULT 0,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_teaware_collection_category ON teaware_collection(category);
CREATE INDEX IF NOT EXISTS idx_teaware_photos_teaware_id ON teaware_photos(teaware_id);

-- 9. Tea Compass Entries (localStorage-first, synced to D1)
CREATE TABLE IF NOT EXISTS tea_compass_entries (
  given_name TEXT,
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'admin',
  account_id TEXT,
  name TEXT,
  chinese_name TEXT,
  type TEXT,
  form TEXT,
  year INTEGER,
  season TEXT,
  storage TEXT,
  origin_country TEXT,
  origin_region TEXT,
  classification TEXT,
  cultivar TEXT,
  description TEXT,
  tea_key TEXT,
  price_amount REAL,
  price_currency TEXT DEFAULT 'NT',
  price_per_unit_grams REAL,
  category TEXT DEFAULT 'tea',
  teaware_category TEXT,
  material TEXT,
  capacity_ml INTEGER,
  quantity INTEGER DEFAULT 1,
  era TEXT,
  vendor_id TEXT,
  vendor_name TEXT,
  linked_customer_id TEXT,
  notes TEXT,
  tasting TEXT,
  photos TEXT,
  audio_clips TEXT,
  status TEXT DEFAULT 'logged',
  buy_quantity_grams REAL,
  buy_quantity_units INTEGER,
  buy_total REAL,
  draft_product_id TEXT,
  source_entry_id TEXT,
  session_id TEXT,
  verdict TEXT,
  decision TEXT CHECK (decision IS NULL OR decision IN ('considering', 'selected', 'passed_on')),
  sample_state TEXT CHECK (sample_state IS NULL OR sample_state IN ('requested', 'received', 'tasted')),
  sample_set_id TEXT REFERENCES tea_sample_sets(id),
  age_quoted TEXT,
  grade TEXT,
  pack_size_grams REAL CHECK (pack_size_grams IS NULL OR pack_size_grams > 0),
  pack_size_label TEXT,
  vendor_item_number TEXT,
  discount_percent REAL CHECK (discount_percent IS NULL OR discount_percent BETWEEN 0 AND 100),
  quote_id TEXT REFERENCES curate_quotes(id),
  route_quotes TEXT,
  plant_kind TEXT CHECK (plant_kind IS NULL OR plant_kind IN ('mother_tree', 'single_bush', 'old_tree', 'wild', 'garden')),
  plant_kind_source TEXT CHECK (plant_kind_source IS NULL OR plant_kind_source IN ('seller', 'checked')),
  plant_age_years INTEGER CHECK (plant_age_years IS NULL OR plant_age_years > 0),
  plant_age_source TEXT CHECK (plant_age_source IS NULL OR plant_age_source IN ('seller', 'checked')),
  place_mountain TEXT,
  place_mountain_source TEXT CHECK (place_mountain_source IS NULL OR place_mountain_source IN ('seller', 'checked')),
  photo_roles TEXT,
  journey_id TEXT,
  visit_id TEXT,
  import_item_id TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_compass_user_id ON tea_compass_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_compass_status ON tea_compass_entries(status);
CREATE INDEX IF NOT EXISTS idx_compass_entries_source ON tea_compass_entries(source_entry_id);
CREATE INDEX IF NOT EXISTS idx_compass_entries_session ON tea_compass_entries(session_id);
CREATE INDEX IF NOT EXISTS idx_compass_entries_verdict ON tea_compass_entries(verdict);
CREATE INDEX IF NOT EXISTS idx_compass_account_decision ON tea_compass_entries(account_id, decision);
CREATE INDEX IF NOT EXISTS idx_compass_account_sample_state ON tea_compass_entries(account_id, sample_state);
CREATE INDEX IF NOT EXISTS idx_compass_account_sample_set ON tea_compass_entries(account_id, sample_set_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_compass_import_item ON tea_compass_entries(account_id, user_id, import_item_id) WHERE import_item_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_compass_cultivar ON tea_compass_entries(cultivar);

-- Operational sample workflow (migrations 0007, 017, and 021). Sets precede
-- samples, and samples precede tastings, matching their dependency chain.
CREATE TABLE IF NOT EXISTS tea_sample_sets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  source_id TEXT,
  source_name TEXT,
  purpose TEXT NOT NULL DEFAULT 'sourcing',
  notes TEXT,
  shared_with TEXT DEFAULT '[]',
  account_id TEXT,
  panel_account_ids TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  user_id TEXT
);

CREATE TABLE IF NOT EXISTS tea_samples (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  chinese_name TEXT,
  type TEXT,
  form TEXT,
  year INTEGER,
  origin_region TEXT,
  source_id TEXT,
  source_name TEXT,
  source_contact TEXT,
  product_id TEXT,
  compass_entry_id TEXT,
  set_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'untasted',
  grams REAL NOT NULL DEFAULT 10,
  grams_known INTEGER NOT NULL DEFAULT 1 CHECK (grams_known IN (0,1)),
  notes TEXT,
  photos TEXT DEFAULT '[]',
  account_id TEXT,
  tea_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_by TEXT NOT NULL DEFAULT 'admin',
  user_id TEXT,
  archived_at TEXT
);

CREATE TABLE IF NOT EXISTS tea_sample_tastings (
  id TEXT PRIMARY KEY,
  sample_id TEXT NOT NULL,
  taster_id TEXT NOT NULL DEFAULT 'admin',
  taster_name TEXT,
  tasting TEXT NOT NULL DEFAULT '{}',
  rating INTEGER,
  verdict TEXT NOT NULL DEFAULT 'neutral',
  would_buy INTEGER NOT NULL DEFAULT 0,
  personal_note TEXT,
  account_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (sample_id) REFERENCES tea_samples(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_samples_set_id ON tea_samples(set_id);
CREATE INDEX IF NOT EXISTS idx_samples_status ON tea_samples(status);
CREATE INDEX IF NOT EXISTS idx_samples_source_id ON tea_samples(source_id);
CREATE INDEX IF NOT EXISTS idx_tea_samples_tea_key ON tea_samples(tea_key);
CREATE INDEX IF NOT EXISTS idx_sample_tastings_sample_id ON tea_sample_tastings(sample_id);
CREATE INDEX IF NOT EXISTS idx_sample_sets_purpose ON tea_sample_sets(purpose);

CREATE TABLE IF NOT EXISTS curate_journeys (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  season TEXT,
  year INTEGER,
  started_at TEXT,
  ended_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_curate_journeys_account ON curate_journeys(account_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS curate_visits (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  journey_id TEXT,
  vendor_id TEXT,
  vendor_name TEXT,
  place TEXT,
  visited_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (journey_id) REFERENCES curate_journeys(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_curate_visits_account ON curate_visits(account_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_curate_visits_journey ON curate_visits(account_id, journey_id);
CREATE INDEX IF NOT EXISTS idx_compass_entries_journey ON tea_compass_entries(account_id, journey_id);
CREATE INDEX IF NOT EXISTS idx_compass_entries_visit ON tea_compass_entries(account_id, visit_id);

CREATE TABLE IF NOT EXISTS curate_import_batches (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  review_state TEXT NOT NULL DEFAULT 'pending' CHECK (review_state IN ('pending', 'reviewing', 'completed', 'abandoned')),
  journey_id TEXT,
  visit_id TEXT,
  client_idempotency_key TEXT,
  request_fingerprint TEXT,
  analysis_state TEXT NOT NULL DEFAULT 'not_started' CHECK (analysis_state IN ('not_started','analyzing','complete','failed')),
  analysis_overview TEXT,
  analysis_language TEXT,
  analysis_version INTEGER NOT NULL DEFAULT 0,
  analysis_model TEXT,
  analysis_error TEXT,
  analysis_annotations_json TEXT,
  analysis_attempt_token TEXT,
  finalize_idempotency_key TEXT,
  finalize_result_json TEXT,
  shipping_rate_per_kg REAL NOT NULL DEFAULT 12.0, -- the shop default, see worker/src/shippingRate.ts
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_curate_import_batches_account ON curate_import_batches(account_id, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_curate_import_batch_idempotency
  ON curate_import_batches(account_id, client_idempotency_key)
  WHERE client_idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS curate_import_sources (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('wechat', 'invoice', 'vendor_list', 'photo', 'file', 'paste')),
  pasted_text TEXT,
  r2_object_key TEXT,
  client_evidence_id TEXT,
  client_idempotency_key TEXT,
  request_fingerprint TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  analysis_status TEXT NOT NULL DEFAULT 'pending' CHECK (analysis_status IN ('pending','analyzed','reference_only','failed')),
  analysis_error TEXT,
  reference_metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (pasted_text IS NOT NULL OR r2_object_key IS NOT NULL),
  FOREIGN KEY (batch_id) REFERENCES curate_import_batches(id) ON DELETE CASCADE,
  UNIQUE (account_id, batch_id, client_evidence_id)
);
CREATE INDEX IF NOT EXISTS idx_curate_import_sources_batch ON curate_import_sources(account_id, batch_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_curate_import_source_idempotency
  ON curate_import_sources(account_id, client_idempotency_key)
  WHERE client_idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS curate_import_items (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  source_id TEXT,
  account_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  category TEXT NOT NULL DEFAULT 'tea' CHECK (category IN ('tea', 'teaware')),
  name TEXT,
  raw_text TEXT,
  parsed_data_json TEXT NOT NULL DEFAULT '{}',
  confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  uncertainty_json TEXT NOT NULL DEFAULT '{}',
  review_state TEXT NOT NULL DEFAULT 'pending' CHECK (review_state IN ('pending', 'reviewing', 'accepted', 'merged', 'abandoned')),
  compass_entry_id TEXT,
  reserved_compass_entry_id TEXT NOT NULL,
  vendor_group_id TEXT REFERENCES curate_import_vendor_groups(id) ON DELETE SET NULL,
  transport_mode TEXT CHECK (transport_mode IN ('air','sea','land','courier','unknown')),
  version INTEGER NOT NULL DEFAULT 1,
  manually_corrected_fields_json TEXT NOT NULL DEFAULT '[]',
  reviewed_by_user_id TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (batch_id) REFERENCES curate_import_batches(id) ON DELETE CASCADE,
  FOREIGN KEY (source_id) REFERENCES curate_import_sources(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_curate_import_items_batch ON curate_import_items(account_id, batch_id, position);
CREATE TABLE IF NOT EXISTS curate_import_chat_messages (
  id            TEXT PRIMARY KEY,
  import_id     TEXT NOT NULL REFERENCES curate_import_batches(id) ON DELETE CASCADE,
  item_id       TEXT REFERENCES curate_import_items(id) ON DELETE CASCADE,
  role          TEXT NOT NULL CHECK (role IN ('system','agent','operator','assistant')),
  body          TEXT NOT NULL,
  asks_field    TEXT,
  answers_field TEXT,
  answer_value  TEXT,   -- JSON-encoded scalar
  answer_kind   TEXT CHECK (answer_kind IN ('value','unknown','skip')),
  origin        TEXT NOT NULL CHECK (origin IN ('web','agent','system')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  created_by    TEXT
);
CREATE INDEX IF NOT EXISTS idx_curate_chat_import ON curate_import_chat_messages(import_id, created_at);
CREATE INDEX IF NOT EXISTS idx_curate_chat_item   ON curate_import_chat_messages(item_id, created_at);
CREATE INDEX IF NOT EXISTS idx_curate_import_items_compass ON curate_import_items(account_id, compass_entry_id);

CREATE TABLE IF NOT EXISTS curate_import_vendor_groups (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES curate_import_batches(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  group_key TEXT NOT NULL,
  proposed_vendor_name TEXT,
  resolved_vendor_customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  vendor_confidence REAL CHECK (vendor_confidence IS NULL OR (vendor_confidence >= 0 AND vendor_confidence <= 1)),
  uncertainty_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, batch_id, group_key)
);
CREATE INDEX IF NOT EXISTS idx_curate_import_vendor_groups_batch ON curate_import_vendor_groups(account_id, batch_id, position);

CREATE TABLE IF NOT EXISTS curate_import_receipts (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES curate_import_batches(id) ON DELETE CASCADE,
  vendor_group_id TEXT NOT NULL REFERENCES curate_import_vendor_groups(id) ON DELETE RESTRICT,
  inventory_receipt_id TEXT NOT NULL REFERENCES inventory_receipts(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, vendor_group_id),
  UNIQUE (account_id, inventory_receipt_id)
);
CREATE INDEX IF NOT EXISTS idx_curate_import_receipts_batch ON curate_import_receipts(account_id, batch_id);

CREATE TABLE IF NOT EXISTS compass_shares (
  id TEXT PRIMARY KEY,
  source_entry_id TEXT NOT NULL,
  source_account_id TEXT NOT NULL,
  source_user_id TEXT NOT NULL,
  source_user_name TEXT,
  source_account_name TEXT,
  tea_key TEXT,
  shared_metadata TEXT,             -- JSON snapshot of the entry
  target_account_id TEXT,           -- set for direct pushes
  invite_token TEXT UNIQUE,         -- set for invite links
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | accepted | declined
  claimed_by_user_id TEXT,
  claimed_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_compass_shares_target ON compass_shares(target_account_id, status);
CREATE INDEX IF NOT EXISTS idx_compass_shares_token ON compass_shares(invite_token);

-- Newsletter Subscribers Table
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  account_id TEXT NOT NULL,
  subscribed_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'active'
);

-- Public cart inquiries. Tracking links carry a high-entropy bearer token;
-- only its SHA-256 hash is persisted.
CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  name TEXT,
  email TEXT,
  phone TEXT,
  items TEXT NOT NULL DEFAULT '[]',
  total_usd REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  message TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  ref_number TEXT,
  source TEXT NOT NULL DEFAULT 'cart',
  tracking_token_hash TEXT,
  request_fingerprint TEXT,
  converted_invoice_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_inquiries_ref_number ON inquiries(ref_number);
CREATE INDEX IF NOT EXISTS idx_inquiries_converted_invoice
  ON inquiries(converted_invoice_id) WHERE converted_invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inquiries_account_source ON inquiries(account_id, source, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_inquiries_tracking_token_hash
  ON inquiries(tracking_token_hash) WHERE tracking_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inquiries_account_ref ON inquiries(account_id, ref_number, created_at DESC);

-- Performance indices for common query patterns
CREATE INDEX IF NOT EXISTS idx_products_account_status ON products(account_id, status);
CREATE INDEX IF NOT EXISTS idx_products_cultivar ON products(cultivar);
CREATE INDEX IF NOT EXISTS idx_products_account_owner ON products(account_id, owner_user_id);
CREATE INDEX IF NOT EXISTS idx_products_account_shown ON products(account_id, shown_in_shop);
CREATE INDEX IF NOT EXISTS idx_products_sourced_by ON products(sourced_by) WHERE sourced_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_roasted_by ON products(roasted_by) WHERE roasted_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_vouched_by ON products(vouched_by) WHERE vouched_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_account_status ON invoices(account_id, status);
CREATE INDEX IF NOT EXISTS idx_customers_account_name ON customers(account_id, name);
CREATE INDEX IF NOT EXISTS idx_activity_logs_account_created ON activity_logs(account_id, created_at);
-- Inventory & attribution lookups (migration 086, audit H7/M8)
CREATE INDEX IF NOT EXISTS idx_stock_ledger_product ON stock_ledger(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_account ON stock_ledger(account_id);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_source_invoice ON stock_ledger(source_invoice_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_ledger_account_idempotency ON stock_ledger(account_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stock_ledger_compass_entry ON stock_ledger(account_id, source_compass_entry_id);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_receipt_line ON stock_ledger(inventory_receipt_line_id);
CREATE INDEX IF NOT EXISTS idx_invoices_account_customer ON invoices(account_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_source_event ON invoices(source_event_id);
CREATE INDEX IF NOT EXISTS idx_invoices_source_collection ON invoices(source_collection_id);
CREATE INDEX IF NOT EXISTS idx_invoices_source_publication ON invoices(source_publication_id);
CREATE INDEX IF NOT EXISTS idx_account_members_user_status ON account_members(user_id, status);

-- Relationship-aware people model. One customer row can carry multiple
-- relationship meanings: buyer, vendor/source, event guest, recipient,
-- contributor, or personal connection.
CREATE TABLE IF NOT EXISTS contact_relationships (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  account_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN (
    'buyer',
    'vendor',
    'event_guest',
    'collection_recipient',
    'contributor',
    'personal_connection'
  )),
  source TEXT NOT NULL DEFAULT 'manual',
  source_entity_type TEXT,
  source_entity_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(account_id, customer_id, kind)
);
CREATE INDEX IF NOT EXISTS idx_contact_relationships_account_kind
  ON contact_relationships(account_id, kind);
CREATE INDEX IF NOT EXISTS idx_contact_relationships_customer
  ON contact_relationships(account_id, customer_id);

-- Owner-only private contact notes. Operational relationship labels can be
-- shared across admin tools; the actual private note body must stay owner-tier.
CREATE TABLE IF NOT EXISTS contact_private_notes (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  account_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_by_user_id TEXT,
  updated_by_user_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(account_id, customer_id)
);
CREATE INDEX IF NOT EXISTS idx_contact_private_notes_customer
  ON contact_private_notes(account_id, customer_id);

-- 8. Collections — persistent curator-driven product sets published to audiences.
-- Phase 1 ships Person audience; target_type accommodates future store/event/shop.
CREATE TABLE IF NOT EXISTS collections (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    title TEXT NOT NULL,
    note TEXT,
    hero_image_url TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
    created_by_user_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS collection_items (
    id TEXT PRIMARY KEY,
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    item_note TEXT,
    recommended_quantity TEXT,   -- grams (loose-leaf) or unit count (cake/teaware), as a string; null = no suggestion
    recommended_price_usd REAL,  -- total USD price for the recommended quantity; null = use catalog price
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (collection_id, product_id)
);

CREATE TABLE IF NOT EXISTS collection_publications (
    id TEXT PRIMARY KEY,
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL DEFAULT 'person' CHECK (target_type IN ('person','store','event','shop','tag')),
    target_id TEXT,
    slug TEXT NOT NULL UNIQUE,
    recipients_json TEXT,
    published_at TEXT NOT NULL DEFAULT (datetime('now')),
    unpublished_at TEXT,
    view_count INTEGER NOT NULL DEFAULT 0,
    created_by_user_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_collections_account_status ON collections(account_id, status);
CREATE INDEX IF NOT EXISTS idx_collection_items_collection ON collection_items(collection_id, position);
CREATE INDEX IF NOT EXISTS idx_collection_items_product ON collection_items(product_id);
CREATE INDEX IF NOT EXISTS idx_collection_publications_collection ON collection_publications(collection_id);
CREATE INDEX IF NOT EXISTS idx_collection_publications_slug ON collection_publications(slug);

-- 9. MCP tokens (migration 066) — voice/agent control of this account's inventory.
CREATE TABLE IF NOT EXISTS mcp_tokens (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    account_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    user_email TEXT NOT NULL,
    label TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    token_prefix TEXT NOT NULL,
    scopes TEXT NOT NULL DEFAULT '["inventory:read","stock:write","customers:read","sales:write"]',
    created_at TEXT DEFAULT (datetime('now')),
    last_used_at TEXT,
    revoked_at TEXT,
    expires_at INTEGER,                  -- unix seconds (migration 087); NULL = legacy non-expiring
    creator_tier TEXT NOT NULL DEFAULT 'account_owner'
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_tokens_hash ON mcp_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_mcp_tokens_account ON mcp_tokens(account_id, revoked_at);

-- 10. OAuth 2.1 + dynamic client registration (migration 067)
CREATE TABLE IF NOT EXISTS oauth_clients (
    id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
    client_name TEXT NOT NULL,
    redirect_uris TEXT NOT NULL,
    grant_types TEXT NOT NULL DEFAULT '["authorization_code"]',
    response_types TEXT NOT NULL DEFAULT '["code"]',
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS oauth_codes (
    code TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    user_id TEXT NOT NULL,
    user_email TEXT NOT NULL,
    account_id TEXT NOT NULL,
    code_challenge TEXT NOT NULL,
    code_challenge_method TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    scopes TEXT,                           -- JSON array of consented MCP scopes (migration 082)
    creator_tier TEXT,                     -- approver tier, gates owner-tier scopes (migration 082)
    created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_oauth_codes_expires ON oauth_codes(expires_at);

-- Pending OAuth authorize requests (migration 082). Persisted so the consent
-- URL can pass a single opaque id in the PATH rather than the full query string
-- (Claude mobile's in-app browser dropped query strings on the 302).
CREATE TABLE IF NOT EXISTS oauth_authorize_requests (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    response_type TEXT,
    code_challenge TEXT NOT NULL,
    code_challenge_method TEXT NOT NULL,
    state TEXT,
    scope TEXT,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX IF NOT EXISTS idx_oauth_authorize_requests_expires ON oauth_authorize_requests(expires_at);
CREATE TABLE IF NOT EXISTS invoice_line_repairs (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  line_item_id TEXT NOT NULL REFERENCES invoice_line_items(id),
  repair_key TEXT NOT NULL UNIQUE,
  old_price_at_sale REAL NOT NULL,
  new_price_at_sale REAL NOT NULL,
  old_line_total REAL NOT NULL,
  new_line_total REAL NOT NULL,
  repaired_by TEXT NOT NULL REFERENCES users(id),
  repaired_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_invoice_line_repairs_account_invoice
  ON invoice_line_repairs(account_id, invoice_id);

CREATE TABLE IF NOT EXISTS verification_challenges (
  id TEXT PRIMARY KEY,
  contact_normalized TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('signin', 'event')),
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  delivered_at TEXT,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_verification_challenges_contact_purpose
  ON verification_challenges(contact_normalized, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS customer_tasting_journal (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  user_id TEXT NOT NULL,
  product_id TEXT,
  product_name TEXT,
  product_type TEXT,
  product_image TEXT,
  tasting TEXT DEFAULT '{}',
  personal_note TEXT,
  rating INTEGER,
  event_id TEXT,
  event_title TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  source_type TEXT,
  note TEXT,
  tastings TEXT,
  archived INTEGER DEFAULT 0,
  session_id TEXT,
  session_title TEXT,
  compass_entry_id TEXT -- migration 0012: optional source link, no foreign key or default
);
CREATE INDEX IF NOT EXISTS idx_customer_tasting_journal_user ON customer_tasting_journal(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_tasting_journal_user_product ON customer_tasting_journal(user_id, product_id);
CREATE INDEX IF NOT EXISTS idx_ctj_session ON customer_tasting_journal(session_id);

CREATE TABLE IF NOT EXISTS tasting_note_candidates (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  journal_entry_id TEXT NOT NULL REFERENCES customer_tasting_journal(id),
  note_key TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id),
  author_user_id TEXT NOT NULL REFERENCES users(id),
  source_text TEXT NOT NULL,
  source_tasting TEXT,
  status TEXT NOT NULL DEFAULT 'starred' CHECK (status IN ('starred', 'promoted', 'dismissed')),
  edited_text TEXT,
  attribution_name TEXT,
  attribution_detail TEXT,
  promoted_at TEXT,
  promoted_by TEXT REFERENCES users(id),
  dismissed_at TEXT,
  dismissed_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  offered_at TEXT,
  UNIQUE (author_user_id, journal_entry_id, note_key)
);
CREATE INDEX IF NOT EXISTS idx_tasting_note_candidates_account_status_created ON tasting_note_candidates(account_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasting_note_candidates_account_product ON tasting_note_candidates(account_id, product_id);

CREATE TABLE IF NOT EXISTS product_impressions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  candidate_id TEXT NOT NULL UNIQUE REFERENCES tasting_note_candidates(id),
  text TEXT NOT NULL,
  attribution_name TEXT NOT NULL,
  attribution_detail TEXT,
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  published_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  show_on_listing INTEGER NOT NULL DEFAULT 0 CHECK (show_on_listing IN (0, 1)),
  show_on_main_page INTEGER NOT NULL DEFAULT 0 CHECK (show_on_main_page IN (0, 1))
);
CREATE INDEX IF NOT EXISTS idx_product_impressions_account_product_published ON product_impressions(account_id, product_id, published_at DESC);

-- Events: legacy-compatible participation plus Release 1 trust and identity.
CREATE TABLE IF NOT EXISTS saved_locations (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  map_link TEXT,
  guidelines TEXT,
  venue_guide TEXT,
  account_id TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_saved_locations_name ON saved_locations(name);

CREATE TABLE IF NOT EXISTS venues (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  map_link TEXT,
  area_hint TEXT,
  arrival_notes TEXT,
  photos TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  website TEXT,
  instagram TEXT
);

CREATE TABLE IF NOT EXISTS venue_spaces (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  venue_id TEXT NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 10,
  description TEXT,
  photos TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  tea_styles TEXT
);
CREATE INDEX IF NOT EXISTS idx_venues_account ON venues(account_id);
CREATE INDEX IF NOT EXISTS idx_venue_spaces_venue ON venue_spaces(venue_id);
CREATE INDEX IF NOT EXISTS idx_venue_spaces_account ON venue_spaces(account_id);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  description TEXT,
  flyer_image_url TEXT,
  event_date TEXT NOT NULL,
  event_end_date TEXT,
  location_name TEXT,
  address_text TEXT,
  map_link TEXT,
  guidelines_text TEXT,
  venue_guide TEXT,
  total_capacity INTEGER NOT NULL DEFAULT 12,
  claim_window_minutes INTEGER DEFAULT 60,
  timezone TEXT DEFAULT 'Asia/Taipei',
  status TEXT DEFAULT 'draft' CHECK(status IN ('draft', 'active', 'closed', 'archived')),
  session_flow TEXT,
  playlist_url TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  briefing_cards TEXT,
  interested_list TEXT,
  area_hint TEXT,
  mood_hints TEXT,
  location_id TEXT REFERENCES saved_locations(id),
  account_id TEXT,
  venue_id TEXT REFERENCES venues(id),
  active_space_ids TEXT,
  event_format TEXT NOT NULL DEFAULT 'private_tasting',
  gathering_type TEXT DEFAULT 'private',
  requires_approval INTEGER NOT NULL DEFAULT 1,
  lifecycle_status TEXT NOT NULL DEFAULT 'draft'
    CHECK(lifecycle_status IN ('draft','published','registration_closed','completed','cancelled','archived')),
  public_visibility TEXT NOT NULL DEFAULT 'public'
    CHECK(public_visibility IN ('public','unlisted','private')),
  network_discovery INTEGER NOT NULL DEFAULT 1
    CHECK(network_discovery IN (0, 1)),
  recap_status TEXT NOT NULL DEFAULT 'draft'
    CHECK(recap_status IN ('draft','published'))
);
CREATE INDEX IF NOT EXISTS idx_events_slug ON events(slug);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
CREATE INDEX IF NOT EXISTS idx_events_account ON events(account_id);
CREATE INDEX IF NOT EXISTS idx_events_venue ON events(venue_id);
CREATE INDEX IF NOT EXISTS idx_events_account_lifecycle_date
  ON events(account_id, lifecycle_status, event_date);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_events_id_account
  ON events(id, account_id);

CREATE TABLE IF NOT EXISTS event_attendees (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  event_id TEXT NOT NULL REFERENCES events(id),
  customer_id TEXT REFERENCES customers(id),
  full_name TEXT NOT NULL,
  phone_number TEXT,
  email TEXT,
  plus_one INTEGER DEFAULT 0,
  plus_one_name TEXT,
  access_tier TEXT DEFAULT 'standard' CHECK(access_tier IN ('standard', 'golden')),
  status TEXT DEFAULT 'confirmed'
    CHECK(status IN ('confirmed', 'waitlist', 'cancelled', 'requested', 'denied')),
  magic_token TEXT UNIQUE NOT NULL,
  photo_consent INTEGER DEFAULT 0,
  notes TEXT,
  tea_preference TEXT,
  bringing_tea TEXT,
  waitlist_position INTEGER,
  claimed_at TEXT,
  claim_expires_at TEXT,
  attended INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  guest_requests TEXT,
  first_visit_briefed INTEGER DEFAULT 0,
  cancellation_note TEXT,
  source TEXT DEFAULT 'direct',
  contact_method TEXT DEFAULT 'whatsapp',
  denial_message TEXT,
  account_id TEXT,
  user_id TEXT REFERENCES users(id),
  -- DEAD COLUMN, not the live record: nothing in the worker reads or writes
  -- this. Event money runs through EVT- invoices instead (see
  -- `invoiceDomain.ts`); this column's only reference anywhere is the CHECK
  -- constraint test below. It was already read once as though it were the
  -- live record of what an attendee owes, which sent a piece of unrelated
  -- work chasing a problem that did not exist. Kept (not dropped, which
  -- would be a migration) so the CHECK constraint and its test still hold;
  -- do not start reading or writing it without first confirming the EVT-
  -- invoice path has actually changed.
  payment_status TEXT NOT NULL DEFAULT 'not_required'
    CHECK(payment_status IN ('not_required','pending','paid','waived','refunded')),
  UNIQUE(event_id, phone_number)
);
CREATE INDEX IF NOT EXISTS idx_attendees_event ON event_attendees(event_id);
CREATE INDEX IF NOT EXISTS idx_attendees_token ON event_attendees(magic_token);
CREATE INDEX IF NOT EXISTS idx_attendees_status ON event_attendees(event_id, status);
CREATE INDEX IF NOT EXISTS idx_attendees_phone ON event_attendees(event_id, phone_number);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_event_attendees_id_event_account
  ON event_attendees(id, event_id, account_id);

CREATE TABLE IF NOT EXISTS event_tea_menu (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  event_id TEXT NOT NULL REFERENCES events(id),
  product_id TEXT REFERENCES products(id),
  custom_name TEXT,
  custom_description TEXT,
  reveal_date TEXT,
  brew_order INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  account_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_tea_menu_event ON event_tea_menu(event_id);

CREATE TABLE IF NOT EXISTS event_tasting_notes (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  event_id TEXT NOT NULL REFERENCES events(id),
  attendee_id TEXT NOT NULL REFERENCES event_attendees(id),
  tea_menu_id TEXT REFERENCES event_tea_menu(id),
  rating INTEGER CHECK(rating BETWEEN 1 AND 5),
  impression TEXT,
  is_favorite INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  account_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_tasting_notes_event ON event_tasting_notes(event_id);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_event_tasting_notes_attendee_menu
  ON event_tasting_notes(attendee_id, tea_menu_id)
  WHERE tea_menu_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_event_tasting_notes_attendee_null_menu
  ON event_tasting_notes(attendee_id)
  WHERE tea_menu_id IS NULL;

CREATE TABLE IF NOT EXISTS event_tasting_note_history (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  original_note_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  original_account_id TEXT,
  event_id TEXT NOT NULL,
  attendee_id TEXT NOT NULL,
  tea_menu_id TEXT,
  rating INTEGER,
  impression TEXT,
  is_favorite INTEGER,
  created_at TEXT,
  archive_reason TEXT NOT NULL
    CHECK(archive_reason IN ('superseded_during_migration_129')),
  archived_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(event_id, account_id)
    REFERENCES events(id, account_id),
  FOREIGN KEY(attendee_id, event_id, account_id)
    REFERENCES event_attendees(id, event_id, account_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_event_tasting_note_history_original
  ON event_tasting_note_history(original_note_id);
CREATE INDEX IF NOT EXISTS idx_event_tasting_note_history_account_event
  ON event_tasting_note_history(account_id, event_id, archived_at);

CREATE TABLE IF NOT EXISTS event_notifications (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  event_id TEXT NOT NULL REFERENCES events(id),
  attendee_id TEXT REFERENCES event_attendees(id),
  type TEXT NOT NULL
    CHECK(type IN ('checkin_reminder', 'waitlist_promotion', 'spot_claimed', 'event_update')),
  message_template TEXT,
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'sent', 'failed')),
  created_at TEXT DEFAULT (datetime('now')),
  sent_at TEXT,
  account_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_notifications_event ON event_notifications(event_id);

CREATE TABLE IF NOT EXISTS guest_invites (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  event_id TEXT NOT NULL REFERENCES events(id),
  parent_attendee_id TEXT NOT NULL REFERENCES event_attendees(id),
  invite_token TEXT UNIQUE NOT NULL,
  name_hint TEXT,
  claimed_by_name TEXT,
  claimed_by_phone TEXT,
  claimed_by_email TEXT,
  claimed_attendee_id TEXT REFERENCES event_attendees(id),
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'claimed', 'expired')),
  account_id TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  claimed_at TEXT,
  contact TEXT
);
CREATE INDEX IF NOT EXISTS idx_guest_invites_event ON guest_invites(event_id);
CREATE INDEX IF NOT EXISTS idx_guest_invites_token ON guest_invites(invite_token);
CREATE INDEX IF NOT EXISTS idx_guest_invites_parent ON guest_invites(parent_attendee_id);

CREATE TABLE IF NOT EXISTS interest_signups (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  event_id TEXT REFERENCES events(id),
  customer_id TEXT REFERENCES customers(id),
  name TEXT,
  phone TEXT,
  email TEXT,
  account_id TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  converted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_interest_event ON interest_signups(event_id);

CREATE TABLE IF NOT EXISTS stock_holds (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  invoice_id TEXT,
  product_id TEXT,
  held_grams REAL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_stock_holds_invoice ON stock_holds(invoice_id);
CREATE INDEX IF NOT EXISTS idx_stock_holds_product ON stock_holds(product_id);

CREATE TABLE IF NOT EXISTS event_party_members (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  event_id TEXT NOT NULL,
  participation_id TEXT NOT NULL,
  user_id TEXT REFERENCES users(id),
  customer_id TEXT REFERENCES customers(id),
  full_name TEXT,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN (0, 1)),
  invitation_id TEXT,
  seat_status TEXT NOT NULL
    CHECK(seat_status IN ('requested','held','confirmed','cancelled','expired')),
  attendance_status TEXT
    CHECK(attendance_status IN ('checked_in','attended','no_show')),
  checked_in_at TEXT,
  attended_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(event_id, account_id)
    REFERENCES events(id, account_id),
  FOREIGN KEY(participation_id, event_id, account_id)
    REFERENCES event_attendees(id, event_id, account_id),
  FOREIGN KEY(customer_id, account_id)
    REFERENCES customers(id, account_id)
);
CREATE INDEX IF NOT EXISTS idx_event_party_members_event_seat
  ON event_party_members(event_id, seat_status);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_event_party_members_primary
  ON event_party_members(participation_id)
  WHERE is_primary = 1;

CREATE TABLE IF NOT EXISTS event_contributors (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  event_id TEXT NOT NULL,
  contributor_id TEXT NOT NULL,
  role TEXT NOT NULL
    CHECK(role IN ('lead_host','co_host','guest_host','photographer','author')),
  is_public INTEGER NOT NULL DEFAULT 1 CHECK(is_public IN (0, 1)),
  display_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(event_id, contributor_id, role),
  FOREIGN KEY(event_id, account_id)
    REFERENCES events(id, account_id),
  FOREIGN KEY(contributor_id, account_id)
    REFERENCES contributor_accounts(contributor_id, account_id)
);
CREATE INDEX IF NOT EXISTS idx_event_contributors_event_order
  ON event_contributors(event_id, display_order);

CREATE TABLE IF NOT EXISTS event_team_assignments (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  event_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL
    CHECK(role IN ('coordinator','service','assistant','inventory','communications','photographer')),
  UNIQUE(event_id, user_id, role),
  FOREIGN KEY(event_id, account_id)
    REFERENCES events(id, account_id),
  FOREIGN KEY(user_id, account_id)
    REFERENCES account_members(user_id, account_id)
);
CREATE INDEX IF NOT EXISTS idx_event_team_assignments_event_user
  ON event_team_assignments(event_id, user_id);

CREATE TABLE IF NOT EXISTS event_consents (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  event_id TEXT NOT NULL,
  attendee_id TEXT NOT NULL,
  photography INTEGER NOT NULL DEFAULT 0 CHECK(photography IN (0, 1)),
  public_quote INTEGER NOT NULL DEFAULT 0 CHECK(public_quote IN (0, 1)),
  review_publication INTEGER NOT NULL DEFAULT 0 CHECK(review_publication IN (0, 1)),
  contact_exchange INTEGER NOT NULL DEFAULT 0 CHECK(contact_exchange IN (0, 1)),
  operational_messages INTEGER NOT NULL DEFAULT 1 CHECK(operational_messages IN (0, 1)),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(event_id, attendee_id),
  FOREIGN KEY(event_id, account_id)
    REFERENCES events(id, account_id),
  FOREIGN KEY(attendee_id, event_id, account_id)
    REFERENCES event_attendees(id, event_id, account_id)
);

-- Event post-session editorial source and ordinary article drafts.
CREATE TABLE IF NOT EXISTS event_attendee_recaps (
  event_id TEXT PRIMARY KEY NOT NULL REFERENCES events(id),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  session_notes TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event_post_session (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  account_id TEXT,
  event_id TEXT UNIQUE NOT NULL REFERENCES events(id),
  tea_ledger TEXT,
  playlist_url TEXT,
  gallery_images TEXT,
  session_notes TEXT,
  host_notes TEXT,
  energy TEXT,
  host_changes TEXT,
  shared_tasting_notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL DEFAULT 'acc_teajia_bali',
  title TEXT NOT NULL,
  subtitle TEXT,
  author_id TEXT,
  slug TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  category TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  cover_image_url TEXT,
  blocks TEXT NOT NULL DEFAULT '[]',
  layout_template TEXT,
  reading_time_mins INTEGER,
  published_at TEXT,
  source_event_id TEXT,
  subject_ids TEXT NOT NULL DEFAULT '[]',
  pull_quote TEXT,
  pull_quote_subject TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  publication_generation INTEGER NOT NULL DEFAULT 0,
  approved_source_revision_id TEXT REFERENCES wordforge_article_revisions(id),
  read_issue_slot TEXT,
  editorial_receipt_id TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_articles_slug ON articles(slug);
CREATE INDEX IF NOT EXISTS idx_articles_account_status ON articles(account_id, status);
CREATE INDEX IF NOT EXISTS idx_articles_published_at ON articles(published_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_articles_account_source_event ON articles(account_id, source_event_id) WHERE source_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_articles_pull_quote_subject ON articles(pull_quote_subject) WHERE pull_quote_subject IS NOT NULL;

CREATE TABLE IF NOT EXISTS article_wisdom_claim_uses (
  id INTEGER PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  block_index INTEGER NOT NULL,
  claim_id TEXT NOT NULL,
  rev_used INTEGER NOT NULL,
  use_kind TEXT NOT NULL CHECK (use_kind IN ('prose', 'live_block')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (article_id, block_index, claim_id)
);

CREATE INDEX IF NOT EXISTS idx_article_wisdom_claim_uses_claim
  ON article_wisdom_claim_uses (account_id, claim_id);

CREATE TABLE IF NOT EXISTS article_external_sources (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  source_system TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_revision INTEGER NOT NULL CHECK (source_revision > 0),
  content_hash TEXT NOT NULL,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  last_synced_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_article_external_sources_source
  ON article_external_sources(account_id, source_system, source_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_article_external_sources_article
  ON article_external_sources(account_id, article_id);

CREATE TABLE IF NOT EXISTS article_products (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  article_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_article_products_unique ON article_products(article_id, product_id);
CREATE INDEX IF NOT EXISTS idx_article_products_article ON article_products(article_id);
CREATE INDEX IF NOT EXISTS idx_article_products_product ON article_products(product_id);

CREATE TABLE IF NOT EXISTS wisdom_node_overrides (
  node_type TEXT NOT NULL,
  node_id TEXT NOT NULL,
  editorial_status TEXT NOT NULL DEFAULT 'draft' CHECK (editorial_status IN ('draft','review','approved')),
  public_state TEXT NOT NULL DEFAULT 'inherit' CHECK (public_state IN ('inherit','public','hidden')),
  editor_note TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (node_type, node_id)
);

CREATE TABLE IF NOT EXISTS wisdom_relations (
  id TEXT PRIMARY KEY,
  node_type TEXT NOT NULL,
  node_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('article','tea_profile','wisdom_node','product_tasting','promoted_tasting_note')),
  target_id TEXT NOT NULL,
  target_subtype TEXT,
  relationship_kind TEXT NOT NULL CHECK (relationship_kind IN ('supports','illustrates','mentions','is_example_of')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','exact_backfill','inferred')),
  review_status TEXT NOT NULL DEFAULT 'proposed' CHECK (review_status IN ('proposed','approved','rejected')),
  account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((target_type = 'wisdom_node' AND target_subtype IS NOT NULL) OR
         (target_type != 'wisdom_node' AND target_subtype IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_wisdom_relations_identity
  ON wisdom_relations(ifnull(account_id, '__global__'), node_type, node_id, target_type, target_id, ifnull(target_subtype, ''), relationship_kind);
CREATE INDEX IF NOT EXISTS idx_wisdom_relations_node ON wisdom_relations(node_type, node_id, review_status);
CREATE INDEX IF NOT EXISTS idx_wisdom_relations_target ON wisdom_relations(target_type, target_id, review_status);

-- Deduplicated operational failures for AI-assisted diagnosis and verified repair.
CREATE TABLE IF NOT EXISTS incident_ledger (
  id TEXT PRIMARY KEY,
  signature TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('network', 'configuration', 'server', 'auth', 'authorization', 'workflow', 'client')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'repairing', 'observing', 'resolved')),
  first_seen TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT NOT NULL DEFAULT (datetime('now')),
  occurrence_count INTEGER NOT NULL DEFAULT 1,
  route TEXT,
  method TEXT,
  http_status INTEGER,
  error_code TEXT NOT NULL,
  safe_message TEXT NOT NULL,
  deployment TEXT,
  account_id TEXT,
  user_id TEXT,
  sample_json TEXT NOT NULL DEFAULT '{}',
  resolved_at TEXT,
  resolution_ref TEXT
);
CREATE INDEX IF NOT EXISTS idx_incident_ledger_status_severity_last_seen
  ON incident_ledger(status, severity, last_seen DESC);

-- Telegram alerts sent about ledger problems; counted per UTC day for the cap.
CREATE TABLE IF NOT EXISTS problem_alerts (
  id TEXT PRIMARY KEY,
  incident_id TEXT,
  signature TEXT,
  kind TEXT,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  ok INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_problem_alerts_sent_at ON problem_alerts(sent_at);

-- Head-admin revision flags for canonical public Tea Reference sections.
-- Page metadata and the public snapshot are derived server-side; exact private
-- evidence remains in the local provenance package and never enters D1.
CREATE TABLE IF NOT EXISTS tea_reference_issues (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  page_id TEXT NOT NULL,
  page_slug TEXT NOT NULL,
  route TEXT NOT NULL,
  section_key TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'incorrect_information',
    'translation',
    'unclear_writing',
    'wrong_source',
    'geography_or_hierarchy',
    'missing_information'
  )),
  note TEXT NOT NULL CHECK (length(trim(note)) > 0),
  normalized_note TEXT NOT NULL CHECK (length(normalized_note) > 0),
  public_text_snapshot TEXT NOT NULL,
  source_ids_json TEXT NOT NULL DEFAULT '[]'
    CHECK (json_valid(source_ids_json) AND json_type(source_ids_json) = 'array'),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_by_user_id TEXT REFERENCES users(id),
  resolved_at TEXT,
  CHECK (
    (status = 'open' AND resolved_by_user_id IS NULL AND resolved_at IS NULL)
    OR
    (status = 'resolved' AND resolved_by_user_id IS NOT NULL AND resolved_at IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_tea_reference_issues_open_account_page
  ON tea_reference_issues(account_id, page_id, section_key, created_at, id)
  WHERE status = 'open';
CREATE UNIQUE INDEX IF NOT EXISTS idx_tea_reference_issues_open_duplicate
  ON tea_reference_issues(account_id, page_id, section_key, category, normalized_note)
  WHERE status = 'open';

-- ---------------------------------------------------------------------------
-- Caught up with production, 2026-08-31.
--
-- This file is the baseline every worker test runs against (tests/helpers/
-- sqliteD1.ts loads it), and build-plan.md requires each migration to be
-- reflected here. That had slipped: production had 32 tables and 35 columns
-- this file did not, so any query touching them could only be tested against
-- a hand-written fake that answers by matching SQL text. A fake will happily
-- answer a question naming a column that does not exist, which is how four
-- customer pages shipped broken and stayed broken.
--
-- The definitions below are production's own, read back from its schema.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS account_applications (
  id                    TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  applicant_email       TEXT NOT NULL,
  applicant_name        TEXT,
  proposed_account_kind TEXT NOT NULL,        
  note                  TEXT,
  status                TEXT NOT NULL DEFAULT 'pending',
                                              
  decided_by_user_id    TEXT REFERENCES users(id),
  decided_at            TEXT,
  decision_note         TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS account_wholesale_overrides (
  profile_id          TEXT NOT NULL REFERENCES tea_profiles(id),
  buyer_account_id    TEXT NOT NULL REFERENCES accounts(id),
  margin_pct_override INTEGER NOT NULL,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (profile_id, buyer_account_id)
);

CREATE TABLE IF NOT EXISTS anonymous_verdicts (
  id TEXT PRIMARY KEY,
  browser_token TEXT NOT NULL,
  table_token TEXT NOT NULL,
  source_entry_id TEXT,
  verdict TEXT NOT NULL,
  notes TEXT,
  tasting_data TEXT,
  claimed_by_user_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS connection_invites (
  id TEXT PRIMARY KEY,
  from_user_id TEXT NOT NULL,
  to_user_id TEXT NOT NULL,
  pending_share_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS customer_tags (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    tag TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_tea_discovery (
  user_id          TEXT PRIMARY KEY,          
  account_id       TEXT,                       
  answers          TEXT NOT NULL DEFAULT '{}', 
  level            TEXT,                       
  disposition_id   TEXT,
  disposition_name TEXT,
  completed_at     TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS d1_migrations(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS feature_status (
  feature_id   TEXT PRIMARY KEY,           

  
  stage        TEXT NOT NULL DEFAULT 'needs_testing',

  
  works        TEXT NOT NULL DEFAULT 'unknown',

  
  tested       INTEGER NOT NULL DEFAULT 0,

  
  visual       TEXT NOT NULL DEFAULT 'unknown',

  
  notes        TEXT NOT NULL DEFAULT '',

  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS member_connections (
  id TEXT PRIMARY KEY,
  user_id_a TEXT NOT NULL,
  user_id_b TEXT NOT NULL,
  source TEXT NOT NULL,
  source_ref TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(user_id_a, user_id_b)
);

CREATE TABLE IF NOT EXISTS note_sessions (
  id           TEXT PRIMARY KEY,
  account_id   TEXT NOT NULL REFERENCES accounts(id),
  title        TEXT,                        
  session_date TEXT NOT NULL,              
  location     TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notes (
  id               TEXT PRIMARY KEY,
  account_id       TEXT NOT NULL REFERENCES accounts(id),

  
  tea_key          TEXT,            
  compass_entry_id TEXT,            
  session_id       TEXT REFERENCES note_sessions(id),

  
  text             TEXT NOT NULL,
  source_type      TEXT NOT NULL DEFAULT 'manual',  
  tasting_id       TEXT,                             
  tasting_snapshot TEXT,                             

  
  author_id        TEXT NOT NULL,
  author_name      TEXT NOT NULL,

  
  visibility       TEXT NOT NULL DEFAULT 'private',  

  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
, deleted INTEGER DEFAULT 0,
  -- When its words went into the tea's writing (0199); empty while it waits.
  used_at          TEXT,
  -- 1 asks for something to be done, 0 is words about the tea, empty is unsorted (0200).
  practical        INTEGER,
  -- A subject these words belong to, and Claude's short point they support (0211).
  subject          TEXT,
  subject_point    TEXT);

CREATE TABLE IF NOT EXISTS personal_cellar_items (
  id                TEXT PRIMARY KEY,
  owner_user_id     TEXT NOT NULL,            
  name              TEXT NOT NULL,
  type              TEXT,                      
  year              INTEGER,
  origin            TEXT,
  notes             TEXT,
  grams             REAL NOT NULL DEFAULT 0,   
  image_url         TEXT,

  
  
  
  
  placement_status      TEXT NOT NULL DEFAULT 'private',
  placement_account_id  TEXT,                  
  linked_product_id     TEXT,                  

  
  shelf_published   INTEGER NOT NULL DEFAULT 0,
  shelf_offer_name   TEXT,
  shelf_offer_grams  REAL,
  shelf_offer_type   TEXT,
  shelf_offer_year   INTEGER,
  shelf_offer_origin TEXT,
  chest_label        TEXT,
  chest_cost_amount REAL,
  chest_cost_currency TEXT,
  shelf_offer_price_amount REAL,
  shelf_offer_price_currency TEXT,

  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS profile_suggestion_fields (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  suggestion_id TEXT NOT NULL REFERENCES profile_suggestions(id) ON DELETE CASCADE,
  -- Which canonical field. Whitelisted in the worker, not in SQL.
  -- See PROFILE_SUGGESTABLE_FIELDS in worker/src/index.ts.
  field_name TEXT NOT NULL,
  -- Snapshot of the canonical value at suggestion time so the curator can
  -- see "current vs proposed" even if canonical drifts before review.
  current_value TEXT,
  proposed_value TEXT NOT NULL,
  -- Per-field decision. status='pending' until the curator decides.
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | accepted | rejected
  -- Optional curator note shown back to the partner when the decision lands.
  -- No rationale on the partner side (the change is the argument), but the
  -- curator can leave a note explaining a rejection if they want.
  reject_note TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS profile_suggestions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  -- Which profile is being suggested against
  profile_id TEXT NOT NULL REFERENCES tea_profiles(id),
  -- Who suggested (account-level + user-level for attribution)
  suggested_by_account_id TEXT NOT NULL REFERENCES accounts(id),
  suggested_by_user_id TEXT NOT NULL REFERENCES users(id),
  -- Bundle status. Per-field decisions live in profile_suggestion_fields;
  -- this rolls up the overall verdict.
  --   pending             — no fields decided yet
  --   partial             — some fields decided, others still pending
  --   resolved            — every field has a decision (accepted or rejected)
  --   withdrawn           — partner withdrew before any decision
  status TEXT NOT NULL DEFAULT 'pending',
  -- Curator review timestamps + actor (when the bundle becomes resolved)
  reviewed_by_user_id TEXT REFERENCES users(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  create_request_key TEXT,
  create_request_fingerprint TEXT,
  vendor_name TEXT,
  vendor_id TEXT,
  vendor_contact TEXT,
  items_json TEXT NOT NULL DEFAULT '[]',
  total_usd REAL,
  display_currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'pending',
  message_text TEXT,
  notes TEXT,
  freight_estimate_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  -- 0043: the route it travels by, and the carrier tracking number.
  ship_mode TEXT CHECK (ship_mode IS NULL OR ship_mode IN ('air', 'sea')),
  tracking_number TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS purchase_orders_account_create_request_key
  ON purchase_orders(account_id, create_request_key)
  WHERE create_request_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS intake_commit_operations (
  id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  batch_id TEXT,
  request_fingerprint TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  PRIMARY KEY (account_id, id)
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token TEXT UNIQUE,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS saved_collections (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  via_slug      TEXT,                       -- publication slug they arrived through
  source        TEXT NOT NULL DEFAULT 'saved', -- 'received' | 'saved'
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  UNIQUE (user_id, collection_id)
);

CREATE TABLE IF NOT EXISTS story_content (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL DEFAULT 'acc_teajia_bali',
  story_slug TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'published',   -- 'published' | 'draft'
  content TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS story_content_versions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL DEFAULT 'acc_teajia_bali',
  story_slug TEXT NOT NULL,
  content TEXT NOT NULL,
  label TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS story_photos (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL DEFAULT 'acc_teajia_bali',
  story_slug TEXT NOT NULL,
  frame_slot TEXT NOT NULL,
  image_url TEXT NOT NULL,
  crop TEXT NOT NULL DEFAULT '{"scale":1,"x":0.5,"y":0.5}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS table_share_tokens (
  id TEXT PRIMARY KEY,
  token TEXT UNIQUE NOT NULL,
  source_entry_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasting_join_codes (
  code TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES tasting_sessions(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  created_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  redemption_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tasting_session_members (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES tasting_sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  user_name TEXT,
  joined_at TEXT NOT NULL,
  UNIQUE(session_id, user_id)
);

CREATE TABLE IF NOT EXISTS tasting_session_teas (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES tasting_sessions(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products(id),
  compass_entry_id TEXT,
  tea_name TEXT,
  tea_key TEXT,
  tea_metadata TEXT,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tasting_session_verdicts (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES tasting_sessions(id) ON DELETE CASCADE,
  session_tea_id TEXT NOT NULL REFERENCES tasting_session_teas(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  verdict TEXT,
  tasting_data TEXT,
  notes TEXT,
  submitted_at TEXT NOT NULL,
  UNIQUE(session_tea_id, user_id)
);

CREATE TABLE IF NOT EXISTS tasting_sessions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  created_by_user_id TEXT NOT NULL,
  title TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  invite_token TEXT UNIQUE,
  max_participants INTEGER NOT NULL DEFAULT 8,
  created_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS user_favorites (
  user_id TEXT NOT NULL,
  account_id TEXT,
  item_id TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(user_id, account_id, item_id)
);

CREATE TABLE IF NOT EXISTS user_taste_profile (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  verdict_counts TEXT NOT NULL DEFAULT '{}',
  total_tastings INTEGER NOT NULL DEFAULT 0,
  last_updated TEXT NOT NULL,
  UNIQUE(user_id, account_id)
);

CREATE TABLE IF NOT EXISTS wholesale_margin_defaults (
  trust_tier TEXT PRIMARY KEY,        -- 'basic' | 'verified' | 'partner' | 'tea_master'
  default_margin_pct INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wholesale_order_items (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  order_id TEXT NOT NULL REFERENCES wholesale_orders(id) ON DELETE CASCADE,

  -- The supplier's listing being purchased. We carry profile_id as a
  -- denormalization so the buyer can see what tea this is even after the
  -- supplier archives their listing or changes its content.
  supplier_listing_id TEXT NOT NULL REFERENCES product_listings(id),
  profile_id          TEXT NOT NULL REFERENCES tea_profiles(id),

  -- The buyer's matching listing (optional). NULL when they don't yet carry
  -- this profile. Set on receive — that's when stock lands in their inventory,
  -- which means we either find an existing listing or create one.
  buyer_listing_id TEXT REFERENCES product_listings(id),

  -- Quantity and snapshotted pricing. unit_price_amount is per-gram in
  -- unit_price_currency at submit time; line_total = grams * unit_price_amount.
  grams              REAL NOT NULL,
  unit_price_amount  REAL NOT NULL,
  unit_price_currency TEXT NOT NULL,
  line_total         REAL NOT NULL,

  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wholesale_orders (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),

  -- Parties
  supplier_account_id TEXT NOT NULL REFERENCES accounts(id),
  buyer_account_id    TEXT NOT NULL REFERENCES accounts(id),

  -- Lifecycle
  status TEXT NOT NULL DEFAULT 'draft',
  -- draft | submitted | replied | confirmed | shipped | received | cancelled

  -- Currency: the buyer's display currency, locked at draft creation.
  -- Per-line snapshots in wholesale_order_items.unit_price_currency may differ
  -- (e.g. supplier prices in IDR but the buyer agreed in AUD); the order's
  -- summary currency is what totals roll up to and what invoices are issued in.
  currency TEXT NOT NULL DEFAULT 'USD',

  -- Money. NULL until first item is added. shipping_amount NULL until
  -- supplier confirms (they set the freight quote then).
  subtotal_amount REAL,
  shipping_amount REAL,
  total_amount    REAL,

  -- Logistics
  shipping_address TEXT,         -- buyer's drop-off address (free-form)
  tracking_number  TEXT,         -- set by supplier on ship
  carrier          TEXT,         -- e.g. 'Pos Indonesia', 'DHL', 'Toll'

  -- Notes from each side. Buyer's note is set on submit; supplier's note on
  -- confirm or reply.
  buyer_notes      TEXT,
  supplier_notes   TEXT,

  -- Side-effect side: invoice ids generated on receive. Both sides get one.
  -- These are FK-style references but we don't enforce REFERENCES because
  -- invoices is in a different scoping context (account-scoped per row).
  invoice_id_supplier TEXT,
  invoice_id_buyer    TEXT,

  -- Audit timestamps for each transition. NULL until that transition fires.
  -- Used by the timeline (Surface 9) to render the diary-entry log.
  submitted_at TEXT,
  replied_at   TEXT,
  confirmed_at TEXT,
  shipped_at   TEXT,
  received_at  TEXT,
  cancelled_at TEXT,
  cancelled_by_account_id TEXT REFERENCES accounts(id),
  cancel_reason TEXT,

  -- Nudge tracking (per Surface 9 stuck-state handling).
  -- last_nudge_at + nudge_count let us throttle "send a nudge" actions so
  -- a buyer can't spam-nudge the supplier.
  last_nudge_at TEXT,
  nudge_count   INTEGER NOT NULL DEFAULT 0,

  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wisdom_entry_verifications (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  entry_kind TEXT NOT NULL CHECK (entry_kind IN ('cultivar', 'region', 'producer', 'style', 'mark', 'namedTea')),
  entry_id TEXT NOT NULL,
  content_hash TEXT NOT NULL CHECK (
    length(content_hash) = 64
    AND content_hash NOT GLOB '*[^0-9a-f]*'
  ),
  verified_by_user_id TEXT NOT NULL,
  verified_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, entry_kind, entry_id)
);

-- Columns production added to tables this file already defined.
ALTER TABLE collection_publications ADD COLUMN recipient_seen_at TEXT;
ALTER TABLE collections ADD COLUMN curator_user_id TEXT;
ALTER TABLE collections ADD COLUMN curator_display_name TEXT;
ALTER TABLE collections ADD COLUMN is_featured_collection INTEGER;
ALTER TABLE customers ADD COLUMN contact_preference TEXT;
ALTER TABLE customers ADD COLUMN notification_prefs TEXT;
ALTER TABLE customers ADD COLUMN tea_preferences TEXT;
ALTER TABLE customers ADD COLUMN verification_code TEXT;
ALTER TABLE customers ADD COLUMN verification_expires TEXT;
ALTER TABLE customers ADD COLUMN type TEXT;
ALTER TABLE customers ADD COLUMN user_id TEXT;
ALTER TABLE customers ADD COLUMN user_linked_at TEXT;
ALTER TABLE customers ADD COLUMN contacts TEXT;
ALTER TABLE customers ADD COLUMN business_card_photo TEXT;
ALTER TABLE customers ADD COLUMN storefront_photo TEXT;
ALTER TABLE customers ADD COLUMN face_photo TEXT;
ALTER TABLE customers ADD COLUMN latitude REAL;
ALTER TABLE customers ADD COLUMN longitude REAL;
ALTER TABLE customers ADD COLUMN line TEXT;
ALTER TABLE newsletter_subscribers ADD COLUMN source TEXT;
ALTER TABLE platform_audit_log ADD COLUMN account_id TEXT;
ALTER TABLE platform_audit_log ADD COLUMN actor_account_id TEXT;
ALTER TABLE products ADD COLUMN liquor_color TEXT;
ALTER TABLE products ADD COLUMN wholesale_price REAL;
ALTER TABLE products ADD COLUMN catalog_visible INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN imported_from_product_id TEXT;
ALTER TABLE products ADD COLUMN imported_via_publication_id TEXT;
ALTER TABLE products ADD COLUMN piece_weight_g INTEGER;
-- Whether that piece is the only way the tea is sold. See migration 0006 and
-- worker/src/shippingRate.ts's neighbour, sellUnitOf, for what it decides.
ALTER TABLE products ADD COLUMN sold_in_whole_units INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tea_reviews ADD COLUMN profile_id TEXT;
ALTER TABLE teaware_collection ADD COLUMN account_id TEXT;
ALTER TABLE teaware_photos ADD COLUMN account_id TEXT;
ALTER TABLE users ADD COLUMN google_id TEXT;
ALTER TABLE users ADD COLUMN phone TEXT;
ALTER TABLE users ADD COLUMN can_create_collections INTEGER;
ALTER TABLE users ADD COLUMN shelf_enabled INTEGER;
ALTER TABLE users ADD COLUMN shelf_slug TEXT;
ALTER TABLE users ADD COLUMN shelf_title TEXT;
ALTER TABLE users ADD COLUMN shelf_whatsapp TEXT;

-- The tea-review columns the routes write and read. See migration
-- 0005_tea_review_fields.sql.
ALTER TABLE tea_reviews ADD COLUMN voice_notes TEXT;
ALTER TABLE tea_reviews ADD COLUMN source_sample_id TEXT;
ALTER TABLE tea_reviews ADD COLUMN verdict TEXT;
ALTER TABLE tea_reviews ADD COLUMN would_buy INTEGER DEFAULT 0;
ALTER TABLE tea_reviews ADD COLUMN status TEXT DEFAULT 'submitted';

-- Whether an RSVP wants their first name on the public guest list. Written by
-- the public RSVP insert, read by the public event page. See migration
-- 0004_event_guest_list_flag.sql.
ALTER TABLE event_attendees ADD COLUMN show_in_guest_list INTEGER DEFAULT 0;

-- Indexes belonging to the tables added above.
CREATE INDEX IF NOT EXISTS idx_user_favorites_user ON user_favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_note_sessions_account ON note_sessions(account_id);
CREATE INDEX IF NOT EXISTS idx_note_sessions_date    ON note_sessions(account_id, session_date);
CREATE INDEX IF NOT EXISTS idx_notes_account        ON notes(account_id);
CREATE INDEX IF NOT EXISTS idx_notes_tea_key        ON notes(tea_key);
CREATE INDEX IF NOT EXISTS idx_notes_compass_entry  ON notes(compass_entry_id);
CREATE INDEX IF NOT EXISTS idx_notes_session        ON notes(session_id);
CREATE INDEX IF NOT EXISTS idx_notes_tasting        ON notes(tasting_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_tags_unique
    ON customer_tags(account_id, customer_id, tag);
CREATE INDEX IF NOT EXISTS idx_customer_tags_tag
    ON customer_tags(account_id, tag);
CREATE INDEX IF NOT EXISTS idx_suggestions_profile  ON profile_suggestions(profile_id);
CREATE INDEX IF NOT EXISTS idx_suggestions_status   ON profile_suggestions(status);
CREATE INDEX IF NOT EXISTS idx_suggestions_account  ON profile_suggestions(suggested_by_account_id);
CREATE INDEX IF NOT EXISTS idx_suggestion_fields_suggestion ON profile_suggestion_fields(suggestion_id);
CREATE INDEX IF NOT EXISTS idx_suggestion_fields_status     ON profile_suggestion_fields(status);
CREATE INDEX IF NOT EXISTS idx_wholesale_orders_supplier ON wholesale_orders(supplier_account_id, status);
CREATE INDEX IF NOT EXISTS idx_wholesale_orders_buyer    ON wholesale_orders(buyer_account_id, status);
CREATE INDEX IF NOT EXISTS idx_wholesale_orders_status   ON wholesale_orders(status);
CREATE INDEX IF NOT EXISTS idx_wholesale_items_order    ON wholesale_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_wholesale_items_supplier ON wholesale_order_items(supplier_listing_id);
CREATE INDEX IF NOT EXISTS idx_wholesale_items_profile  ON wholesale_order_items(profile_id);
CREATE INDEX IF NOT EXISTS idx_account_applications_status ON account_applications(status);
CREATE INDEX IF NOT EXISTS idx_account_applications_email  ON account_applications(applicant_email);
CREATE INDEX IF NOT EXISTS idx_join_codes_session ON tasting_join_codes(session_id);
CREATE INDEX IF NOT EXISTS idx_join_codes_active ON tasting_join_codes(session_id, expires_at, revoked_at);
CREATE INDEX IF NOT EXISTS idx_tasting_sessions_account ON tasting_sessions(account_id);
CREATE INDEX IF NOT EXISTS idx_tasting_sessions_status ON tasting_sessions(status);
CREATE INDEX IF NOT EXISTS idx_session_teas_session ON tasting_session_teas(session_id);
CREATE INDEX IF NOT EXISTS idx_session_teas_product ON tasting_session_teas(product_id);
CREATE INDEX IF NOT EXISTS idx_session_members_session ON tasting_session_members(session_id);
CREATE INDEX IF NOT EXISTS idx_session_verdicts_session ON tasting_session_verdicts(session_id);
CREATE INDEX IF NOT EXISTS idx_user_taste_profile_user ON user_taste_profile(user_id);
CREATE INDEX IF NOT EXISTS idx_user_taste_profile_account ON user_taste_profile(account_id);
CREATE INDEX IF NOT EXISTS idx_table_share_tokens_token ON table_share_tokens(token);
CREATE INDEX IF NOT EXISTS idx_table_share_tokens_entry ON table_share_tokens(source_entry_id);
CREATE INDEX IF NOT EXISTS idx_anonymous_verdicts_browser ON anonymous_verdicts(browser_token);
CREATE INDEX IF NOT EXISTS idx_anonymous_verdicts_table ON anonymous_verdicts(table_token);
CREATE INDEX IF NOT EXISTS idx_member_connections_a ON member_connections(user_id_a);
CREATE INDEX IF NOT EXISTS idx_member_connections_b ON member_connections(user_id_b);
CREATE INDEX IF NOT EXISTS idx_connection_invites_from ON connection_invites(from_user_id);
CREATE INDEX IF NOT EXISTS idx_connection_invites_to ON connection_invites(to_user_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_account ON purchase_orders(account_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_collections_user ON saved_collections(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_saved_collections_collection ON saved_collections(collection_id);
CREATE INDEX IF NOT EXISTS idx_customer_tea_discovery_account
  ON customer_tea_discovery(account_id);
CREATE INDEX IF NOT EXISTS idx_cellar_owner ON personal_cellar_items(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_cellar_placement ON personal_cellar_items(placement_account_id, placement_status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_story_photos_slug_slot
  ON story_photos(account_id, story_slug, frame_slot);
CREATE UNIQUE INDEX IF NOT EXISTS idx_story_content_slug_state
  ON story_content(account_id, story_slug, state);
CREATE INDEX IF NOT EXISTS idx_story_versions_slug
  ON story_content_versions(account_id, story_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wisdom_verifications_account_entry
  ON wisdom_entry_verifications(account_id, entry_kind, entry_id);

-- Migration 0031: agent suggestions waiting for Adrian's tick, and Curate to-dos.
CREATE TABLE IF NOT EXISTS curate_suggestions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  -- One delivery from one agent: "GrokBot read wangtea.cn" is one batch.
  batch_id TEXT NOT NULL,
  from_agent TEXT,
  from_url TEXT,
  from_vendor_name TEXT,
  from_contact TEXT,
  from_note TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('tea', 'teaware')),
  fields_json TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'picked', 'dropped')),
  compass_entry_id TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_curate_suggestions_waiting
  ON curate_suggestions(account_id, state, created_at);

CREATE TABLE IF NOT EXISTS curate_todos (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  text TEXT NOT NULL,
  compass_entry_id TEXT,
  vendor_id TEXT,
  from_agent TEXT,
  done_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_curate_todos_open
  ON curate_todos(account_id, done_at, created_at);

-- Migration 0032: vendor knowledge, freight legs, and two Curate tea facts.
ALTER TABLE tea_compass_entries ADD COLUMN shop_name TEXT;
ALTER TABLE tea_compass_entries ADD COLUMN transport_mode TEXT;

CREATE TABLE IF NOT EXISTS curate_vendor_profiles (
  vendor_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  price_currency TEXT,
  storage TEXT,
  story TEXT,
  ships_from TEXT,
  route TEXT,
  lead_time_days INTEGER,
  vendor_code TEXT,
  contact_people TEXT,
  addresses TEXT,
  updated_by_agent TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_curate_vendor_profiles_account
  ON curate_vendor_profiles(account_id);

CREATE TABLE IF NOT EXISTS curate_freight_costs (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  vendor_id TEXT,
  leg TEXT NOT NULL,
  mode TEXT CHECK (mode IS NULL OR mode IN ('air', 'sea', 'land', 'courier')),
  total_amount REAL NOT NULL CHECK (total_amount >= 0),
  currency TEXT NOT NULL,
  weight_kg REAL NOT NULL CHECK (weight_kg > 0),
  transit_days INTEGER,
  observed_on TEXT NOT NULL,
  note TEXT,
  from_agent TEXT,
  created_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_curate_freight_costs_leg
  ON curate_freight_costs(account_id, vendor_id, leg, observed_on);

CREATE TABLE IF NOT EXISTS curate_drive_links (
  account_id TEXT PRIMARY KEY,
  connected_by_user_id TEXT NOT NULL,
  google_email TEXT,
  refresh_token_encrypted TEXT NOT NULL,
  root_folder_id TEXT,
  last_error TEXT,
  connected_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS curate_drive_folders (
  account_id TEXT NOT NULL,
  folder_key TEXT NOT NULL,
  folder_id TEXT NOT NULL,
  name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, folder_key)
);

CREATE TABLE IF NOT EXISTS curate_drive_files (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  compass_entry_id TEXT,
  photo_url TEXT NOT NULL,
  drive_file_id TEXT NOT NULL,
  web_view_link TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, compass_entry_id, photo_url)
);
CREATE INDEX IF NOT EXISTS idx_curate_drive_files_entry ON curate_drive_files(account_id, compass_entry_id);

CREATE TABLE IF NOT EXISTS curate_quotes (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  vendor_id TEXT NOT NULL REFERENCES customers(id),
  reference TEXT,
  issued_to TEXT,
  quote_date TEXT,
  validity_days INTEGER CHECK (validity_days IS NULL OR validity_days >= 0),
  valid_until TEXT,
  minimum_order_amount REAL CHECK (minimum_order_amount IS NULL OR minimum_order_amount >= 0),
  currency TEXT,
  payment_terms TEXT,
  discount_percent REAL CHECK (discount_percent IS NULL OR discount_percent BETWEEN 0 AND 100),
  discount_condition_type TEXT CHECK (discount_condition_type IS NULL OR discount_condition_type IN ('none','min_order_amount','min_order_weight','min_quantity','unknown')),
  discount_min_amount REAL CHECK (discount_min_amount IS NULL OR discount_min_amount > 0),
  discount_min_currency TEXT CHECK ((discount_min_amount IS NULL) = (discount_min_currency IS NULL)),
  discount_min_weight_grams REAL CHECK (discount_min_weight_grams IS NULL OR discount_min_weight_grams > 0),
  discount_min_quantity INTEGER CHECK (discount_min_quantity IS NULL OR (discount_min_quantity > 0 AND discount_min_quantity = CAST(discount_min_quantity AS INTEGER))),
  created_by_user_id TEXT NOT NULL,
  created_by_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  archived_at TEXT,
  CHECK ((minimum_order_amount IS NULL) = (currency IS NULL))
);
CREATE INDEX idx_curate_quotes_vendor ON curate_quotes(account_id, vendor_id, archived_at);
CREATE TABLE IF NOT EXISTS curate_quote_lines (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  quote_id TEXT NOT NULL REFERENCES curate_quotes(id),
  compass_entry_id TEXT NOT NULL REFERENCES tea_compass_entries(id),
  vendor_item_number TEXT,
  price_amount REAL CHECK (price_amount IS NULL OR price_amount >= 0),
  price_currency TEXT,
  price_per_unit_grams REAL CHECK (price_per_unit_grams IS NULL OR price_per_unit_grams > 0),
  discount_percent REAL CHECK (discount_percent IS NULL OR discount_percent BETWEEN 0 AND 100),
  route_quotes TEXT,
  archived_at TEXT,
  CHECK ((price_amount IS NULL) = (price_currency IS NULL))
);
CREATE INDEX idx_curate_quote_lines_quote ON curate_quote_lines(account_id, quote_id);

-- Private evidence. Nothing here copies business documents into public media.
CREATE TABLE IF NOT EXISTS curate_media_assets (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'attached',
  created_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT,
  UNIQUE(account_id, id)
);
CREATE TABLE IF NOT EXISTS curate_attachments (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  asset_id TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK(entity_type IN ('tea','vendor','arrival','quote')),
  entity_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('leaf','liquor','wrapper','label','pricelist','businesscard','source_document')),
  position INTEGER NOT NULL DEFAULT 0,
  created_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT,
  FOREIGN KEY(account_id, asset_id) REFERENCES curate_media_assets(account_id, id)
);
CREATE INDEX IF NOT EXISTS idx_curate_attachment_entity ON curate_attachments(account_id,entity_type,entity_id,deleted_at);

-- Correcting a Curate record never destroys its provenance or physical holdings.
ALTER TABLE tea_compass_entries ADD COLUMN archived_at TEXT;
ALTER TABLE tea_compass_entries ADD COLUMN deleted_at TEXT;
ALTER TABLE tea_compass_entries ADD COLUMN merged_into_id TEXT;
ALTER TABLE customers ADD COLUMN archived_at TEXT;
ALTER TABLE customers ADD COLUMN deleted_at TEXT;
ALTER TABLE customers ADD COLUMN merged_into_id TEXT;
ALTER TABLE curate_todos ADD COLUMN deleted_at TEXT;
-- The merge-family walk and the shelf page in worker/src/curateHoldings.ts, which
-- every search pays for. `merged_into_id` leads deliberately; the shelf order is
-- indexed as the expressions the query sorts by. See
-- 0050_compass_merge_family_index.sql for the measured reason.
CREATE INDEX IF NOT EXISTS idx_compass_merged_into ON tea_compass_entries(merged_into_id, account_id);
CREATE INDEX IF NOT EXISTS idx_compass_account_shelf_order ON tea_compass_entries(account_id, COALESCE(vendor_name,''), COALESCE(name,''), id);
CREATE TABLE curate_mutations (
 id TEXT PRIMARY KEY, account_id TEXT NOT NULL, command_type TEXT NOT NULL,
 actor_user_id TEXT NOT NULL, actor_token_id TEXT, agent_name TEXT,
 confirmed_at TEXT NOT NULL, undo_of TEXT, idempotency_key TEXT NOT NULL,
 guards_json TEXT NOT NULL DEFAULT '[]',
 UNIQUE(account_id, idempotency_key)
);
CREATE TABLE curate_mutation_records (
 mutation_id TEXT NOT NULL REFERENCES curate_mutations(id), account_id TEXT NOT NULL,
 entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
 before_json TEXT NOT NULL, after_json TEXT NOT NULL,
 PRIMARY KEY(mutation_id, entity_type, entity_id)
);
CREATE INDEX idx_curate_mutations_history ON curate_mutations(account_id, confirmed_at DESC);
CREATE INDEX idx_curate_mutation_records_entity ON curate_mutation_records(account_id, entity_type, entity_id);
CREATE INDEX idx_curate_mutation_records_history ON curate_mutation_records(account_id, mutation_id);
CREATE INDEX idx_curate_mutations_undo ON curate_mutations(account_id, undo_of, confirmed_at DESC);
CREATE INDEX idx_curate_records_tea_before ON curate_mutation_records(account_id, json_extract(before_json, '$.compass_entry_id'));
CREATE INDEX idx_curate_records_tea_after ON curate_mutation_records(account_id, json_extract(after_json, '$.compass_entry_id'));

-- External Drive changes have their own durable audit, never a local Curate undo.
CREATE TABLE IF NOT EXISTS curate_drive_photo_operations (
 id TEXT PRIMARY KEY, account_id TEXT NOT NULL, mapping_id TEXT NOT NULL,
 compass_entry_id TEXT NOT NULL, photo_url TEXT NOT NULL, drive_file_id TEXT NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('trash','restore')),
 status TEXT NOT NULL CHECK(status IN ('pending','succeeded','failed','unknown')),
 attempt_id TEXT NOT NULL,
 actor_user_id TEXT NOT NULL, actor_token_id TEXT NOT NULL, agent_name TEXT NOT NULL,
 connection_fingerprint TEXT NOT NULL, before_json TEXT NOT NULL, after_json TEXT,
 attempts_json TEXT NOT NULL DEFAULT '[]',
 error TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_curate_drive_photo_inflight ON curate_drive_photo_operations(account_id, drive_file_id) WHERE status IN ('pending','unknown');
CREATE INDEX IF NOT EXISTS idx_curate_drive_photo_history ON curate_drive_photo_operations(account_id, compass_entry_id, created_at DESC);

-- Shipping routes (0042): how bought tea travels home; the buying basket estimates freight from them.
CREATE TABLE IF NOT EXISTS shipping_routes (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('air', 'sea')),
  carrier TEXT,
  destination TEXT,
  rate_per_kg REAL CHECK (rate_per_kg IS NULL OR rate_per_kg >= 0),
  rate_currency TEXT CHECK ((rate_per_kg IS NULL) = (rate_currency IS NULL)),
  packing_percent REAL CHECK (packing_percent IS NULL OR packing_percent >= 0),
  billing_step_kg REAL CHECK (billing_step_kg IS NULL OR billing_step_kg > 0),
  minimum_kg REAL CHECK (minimum_kg IS NULL OR minimum_kg >= 0),
  archived_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_shipping_routes_account
  ON shipping_routes(account_id, archived_at);

-- An outbound archive connector, a short-lived request queue, and reviewed
-- references. Schema only: no existing tea, inventory or source row changes.
CREATE TABLE IF NOT EXISTS curate_ar_devices (
  id TEXT PRIMARY KEY,
  account_id TEXT,
  paired_by_user_id TEXT,
  secret_hash TEXT NOT NULL,
  code_hash TEXT NOT NULL UNIQUE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  pair_expires_at INTEGER NOT NULL,
  paired_at INTEGER,
  last_seen_at INTEGER,
  revoked_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_curate_ar_one_active_device
  ON curate_ar_devices(account_id) WHERE account_id IS NOT NULL AND revoked_at IS NULL;
CREATE TABLE IF NOT EXISTS curate_ar_jobs (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('search','read')),
  query TEXT,
  source_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','claimed','completed','failed','expired')),
  claimed_device_id TEXT,
  lease_until INTEGER,
  result_json TEXT,
  result_hash TEXT,
  error TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_curate_ar_queue ON curate_ar_jobs(account_id,status,created_at);
CREATE INDEX IF NOT EXISTS idx_curate_ar_expiry ON curate_ar_jobs(expires_at);
CREATE INDEX IF NOT EXISTS idx_curate_ar_unexpired_cleanup
  ON curate_ar_jobs(expires_at) WHERE status!='expired';
CREATE INDEX IF NOT EXISTS idx_curate_ar_claim_active
  ON curate_ar_jobs(account_id,created_by_user_id,created_at,id)
  WHERE status IN ('pending','claimed');
CREATE TABLE IF NOT EXISTS curate_ar_links (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  entry_id TEXT NOT NULL REFERENCES tea_compass_entries(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL,
  source_title TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  excerpt_start INTEGER NOT NULL,
  excerpt_end INTEGER NOT NULL,
  transcript_mode TEXT NOT NULL DEFAULT 'excerpt' CHECK (transcript_mode IN ('excerpt','full')),
  request_id TEXT NOT NULL,
  linked_by_user_id TEXT NOT NULL,
  linked_at INTEGER NOT NULL,
  UNIQUE(account_id,entry_id,source_id)
);
CREATE INDEX IF NOT EXISTS idx_curate_ar_links_entry ON curate_ar_links(account_id,entry_id);
-- Opaque, read-only Library capabilities; no full session or refresh credential.
CREATE TABLE IF NOT EXISTS library_preview_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  session_version INTEGER NOT NULL,
  origin TEXT NOT NULL CHECK (origin = 'http://127.0.0.1:7789'),
  challenge TEXT NOT NULL,
  code_hash TEXT NOT NULL UNIQUE,
  code_expires_at INTEGER NOT NULL,
  token_hash TEXT UNIQUE,
  consumed_at INTEGER,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS library_preview_grants_owner ON library_preview_grants(user_id, account_id, expires_at);

-- Both existing edit doors address one linked identity. NULL deliberately clears
-- the given name; source names, stock and prices are never changed by these triggers.
CREATE TRIGGER compass_given_name_to_product
AFTER UPDATE OF given_name ON tea_compass_entries
WHEN NEW.given_name IS NOT OLD.given_name
BEGIN
  UPDATE products SET given_name = NEW.given_name, updated_at = datetime('now')
  WHERE account_id = NEW.account_id AND (id = NEW.draft_product_id OR source_compass_entry_id = NEW.id)
    AND given_name IS NOT NEW.given_name;
END;
CREATE TRIGGER product_given_name_to_compass
AFTER UPDATE OF given_name ON products
WHEN NEW.given_name IS NOT OLD.given_name
BEGIN
  UPDATE tea_compass_entries SET given_name = NEW.given_name, updated_at = datetime('now')
  WHERE account_id = NEW.account_id AND (draft_product_id = NEW.id OR id = NEW.source_compass_entry_id)
    AND given_name IS NOT NEW.given_name;
END;
CREATE TRIGGER product_given_name_on_create
AFTER INSERT ON products
WHEN NEW.source_compass_entry_id IS NOT NULL
BEGIN
  UPDATE products SET given_name = (SELECT given_name FROM tea_compass_entries
    WHERE id = NEW.source_compass_entry_id AND account_id = NEW.account_id)
  WHERE id = NEW.id AND EXISTS (SELECT 1 FROM tea_compass_entries
    WHERE id = NEW.source_compass_entry_id AND account_id = NEW.account_id AND given_name IS NOT NULL);
  UPDATE tea_compass_entries SET given_name = (SELECT given_name FROM products WHERE id = NEW.id), updated_at = datetime('now')
  WHERE account_id = NEW.account_id AND id = NEW.source_compass_entry_id
    AND given_name IS NOT (SELECT given_name FROM products WHERE id = NEW.id);
END;

-- Linking an already-named encounter to an existing holding keeps that choice;
-- an encounter without a chosen name adopts the holding's existing name.
CREATE TRIGGER compass_given_name_on_link
AFTER UPDATE OF draft_product_id ON tea_compass_entries
WHEN NEW.draft_product_id IS NOT NULL AND NEW.draft_product_id IS NOT OLD.draft_product_id
BEGIN
  UPDATE products SET given_name = NEW.given_name, updated_at = datetime('now')
  WHERE id = NEW.draft_product_id AND account_id = NEW.account_id
    AND NEW.given_name IS NOT NULL AND given_name IS NOT NEW.given_name;
  UPDATE tea_compass_entries
  SET given_name = (SELECT given_name FROM products WHERE id = NEW.draft_product_id AND account_id = NEW.account_id), updated_at = datetime('now')
  WHERE id = NEW.id AND account_id = NEW.account_id
    AND EXISTS (SELECT 1 FROM products WHERE id = NEW.draft_product_id AND account_id = NEW.account_id)
    AND given_name IS NOT (SELECT given_name FROM products WHERE id = NEW.draft_product_id AND account_id = NEW.account_id);
END;
CREATE TRIGGER IF NOT EXISTS trg_products_nonnegative_units BEFORE UPDATE OF quantity_units ON products WHEN NEW.quantity_units<0 BEGIN SELECT RAISE(ABORT,'quantity_units cannot be negative'); END;

-- Additive repair only: existing financial/capture facts are not rewritten.
ALTER TABLE tea_compass_entries ADD COLUMN clay_type TEXT;
ALTER TABLE tea_compass_entries ADD COLUMN material_note TEXT;
ALTER TABLE tea_compass_entries ADD COLUMN sell_price REAL;
ALTER TABLE tea_compass_entries ADD COLUMN tasting_history TEXT;
ALTER TABLE curate_import_batches ADD COLUMN intake_state TEXT;
ALTER TABLE curate_import_batches ADD COLUMN intake_revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE purchase_orders ADD COLUMN idempotency_key TEXT;
ALTER TABLE purchase_orders ADD COLUMN request_fingerprint TEXT;
ALTER TABLE purchase_orders ADD COLUMN receipt_id TEXT REFERENCES inventory_receipts(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_purchase_orders_request ON purchase_orders(account_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE TABLE IF NOT EXISTS invoice_refunds (
 id TEXT PRIMARY KEY,account_id TEXT NOT NULL,invoice_id TEXT NOT NULL REFERENCES invoices(id),
 amount_usd REAL NOT NULL CHECK(amount_usd>0),request_id TEXT NOT NULL,reference TEXT,note TEXT,
 recorded_by_user_id TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(datetime('now')),
 UNIQUE(account_id,invoice_id,request_id)
);
CREATE TRIGGER IF NOT EXISTS trg_products_nonnegative_units BEFORE UPDATE OF quantity_units ON products WHEN NEW.quantity_units<0 BEGIN SELECT RAISE(ABORT,'quantity_units cannot be negative'); END;

ALTER TABLE inventory_receipt_lines ADD COLUMN source_movement_id TEXT REFERENCES stock_ledger(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_receipt_source_movement_once ON inventory_receipt_lines(account_id,source_movement_id) WHERE source_movement_id IS NOT NULL;

ALTER TABLE invoice_line_items ADD COLUMN quantity_unit TEXT CHECK(quantity_unit IN ('g','unit'));
ALTER TABLE invoice_line_items ADD COLUMN stock_place_id TEXT; -- 0172: the storage place the line's tea is taken from

ALTER TABLE products ADD COLUMN clay_type TEXT;
ALTER TABLE products ADD COLUMN material_note TEXT;

ALTER TABLE tea_compass_entries ADD COLUMN producer TEXT;
ALTER TABLE products ADD COLUMN producer TEXT;
ALTER TABLE products ADD COLUMN season TEXT;
ALTER TABLE products ADD COLUMN storage TEXT;
ALTER TABLE tea_compass_entries ADD COLUMN source_invoice_id TEXT;
ALTER TABLE tea_compass_entries ADD COLUMN source_invoice_line_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_compass_customer_purchase ON tea_compass_entries(user_id,account_id,source_invoice_line_id) WHERE source_invoice_line_id IS NOT NULL;

ALTER TABLE wholesale_orders ADD COLUMN receive_claim_token TEXT;
ALTER TABLE wholesale_orders ADD COLUMN receive_claimed_at TEXT;
CREATE TRIGGER IF NOT EXISTS trg_listings_nonnegative_stock BEFORE UPDATE OF stock_grams ON product_listings WHEN NEW.stock_grams<0 BEGIN SELECT RAISE(ABORT,'stock_grams cannot be negative'); END;

ALTER TABLE invoices ADD COLUMN customer_library_account_id TEXT;
-- Supplier delivery to a forwarder never changes stock. Only studio receipts do.
CREATE TABLE purchase_logistics (
  purchase_id TEXT PRIMARY KEY REFERENCES purchase_orders(id),
  account_id TEXT NOT NULL,
  logistics_company_id TEXT,
  logistics_company_name TEXT NOT NULL,
  inbound_courier TEXT,
  inbound_tracking_number TEXT,
  logistics_arrived_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX purchase_logistics_account ON purchase_logistics(account_id);
CREATE TABLE logistics_services (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  logistics_company_id TEXT NOT NULL REFERENCES customers(id),
  logistics_company_name TEXT NOT NULL,
  name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('air','sea')),
  basis TEXT NOT NULL CHECK(basis IN ('kg','m3','fixed')),
  rate REAL NOT NULL CHECK(rate>=0),
  currency TEXT NOT NULL,
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(account_id,logistics_company_id,name)
);
CREATE INDEX logistics_services_account ON logistics_services(account_id);
CREATE TABLE logistics_shipments (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  logistics_company_id TEXT,
  logistics_company_name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('air','sea')),
  state TEXT NOT NULL CHECK(state IN ('draft','in_transit','partially_received','received','cancelled')),
  outbound_courier TEXT,
  tracking_number TEXT,
  eta TEXT,
  freight_json TEXT,
  service_id TEXT REFERENCES logistics_services(id),
  service_quote_json TEXT,
  idempotency_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  created_at TEXT NOT NULL,
  dispatched_at TEXT,
  UNIQUE(account_id,idempotency_key)
);
CREATE TABLE logistics_shipment_lines (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  shipment_id TEXT NOT NULL REFERENCES logistics_shipments(id),
  purchase_id TEXT NOT NULL REFERENCES purchase_orders(id),
  receipt_line_id TEXT NOT NULL REFERENCES inventory_receipt_lines(id),
  quantity REAL NOT NULL CHECK(quantity>0),
  received_quantity REAL NOT NULL CHECK(received_quantity>=0 AND received_quantity<=quantity),
  weight_kg REAL CHECK(weight_kg IS NULL OR weight_kg>=0),
  weight_estimated INTEGER NOT NULL CHECK(weight_estimated IN (0,1)),
  volume_m3 REAL CHECK(volume_m3 IS NULL OR volume_m3>=0),
  volume_estimated INTEGER NOT NULL CHECK(volume_estimated IN (0,1)),
  image_url TEXT,
  source_url TEXT,
  UNIQUE(shipment_id,receipt_line_id)
);
CREATE INDEX logistics_lines_account_receipt ON logistics_shipment_lines(account_id,receipt_line_id);
CREATE TABLE logistics_studio_receipts (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  shipment_line_id TEXT NOT NULL REFERENCES logistics_shipment_lines(id),
  ledger_id TEXT NOT NULL REFERENCES stock_ledger(id),
  quantity REAL NOT NULL CHECK(quantity>0),
  idempotency_key TEXT NOT NULL,
  received_at TEXT NOT NULL,
  UNIQUE(account_id,idempotency_key),
  UNIQUE(ledger_id)
);
-- These guards are evaluated inside D1's write transaction, not just in a
-- potentially stale API preflight. Failed batches roll back every reservation.
CREATE TRIGGER logistics_reserve_line BEFORE INSERT ON logistics_shipment_lines
 WHEN NOT EXISTS (
  SELECT 1 FROM inventory_receipt_lines r
  JOIN purchase_orders p ON p.receipt_id=r.receipt_id AND p.account_id=r.account_id
  JOIN purchase_logistics h ON h.purchase_id=p.id AND h.account_id=p.account_id
  JOIN logistics_shipments s ON s.id=NEW.shipment_id AND s.account_id=r.account_id
  WHERE r.id=NEW.receipt_line_id AND r.account_id=NEW.account_id AND p.id=NEW.purchase_id
  AND h.logistics_arrived_at IS NOT NULL AND s.state='draft'
  AND h.logistics_company_id IS s.logistics_company_id AND h.logistics_company_name=s.logistics_company_name
  AND (r.unit!='unit' OR NEW.quantity=CAST(NEW.quantity AS INTEGER))
  AND NEW.quantity <= r.expected_quantity-r.received_quantity-r.cancelled_quantity-
   COALESCE((SELECT SUM(l.quantity-l.received_quantity) FROM logistics_shipment_lines l JOIN logistics_shipments active ON active.id=l.shipment_id AND active.account_id=l.account_id WHERE l.receipt_line_id=r.id AND l.account_id=r.account_id AND active.state!='cancelled'),0)
 ) BEGIN SELECT RAISE(ABORT,'logistics reservation changed or goods not at logistics company'); END;
CREATE TRIGGER logistics_protect_receipt BEFORE UPDATE OF expected_quantity,received_quantity,cancelled_quantity ON inventory_receipt_lines
 WHEN NEW.expected_quantity-NEW.received_quantity-NEW.cancelled_quantity <
  COALESCE((SELECT SUM(l.quantity-l.received_quantity) FROM logistics_shipment_lines l JOIN logistics_shipments s ON s.id=l.shipment_id AND s.account_id=l.account_id WHERE l.receipt_line_id=NEW.id AND l.account_id=NEW.account_id AND s.state!='cancelled'),0)
 BEGIN SELECT RAISE(ABORT,'goods reserved in logistics shipment'); END;
CREATE TRIGGER logistics_receive_dispatched BEFORE UPDATE OF received_quantity ON logistics_shipment_lines
 WHEN NEW.received_quantity<>OLD.received_quantity AND NOT EXISTS(SELECT 1 FROM logistics_shipments WHERE id=NEW.shipment_id AND account_id=NEW.account_id AND state IN ('in_transit','partially_received'))
 BEGIN SELECT RAISE(ABORT,'shipment must be dispatched before studio receipt'); END;
CREATE TRIGGER logistics_protect_company BEFORE UPDATE OF logistics_company_id,logistics_company_name,logistics_arrived_at ON purchase_logistics
 WHEN (NEW.logistics_company_id IS NOT OLD.logistics_company_id OR NEW.logistics_company_name!=OLD.logistics_company_name OR NEW.logistics_arrived_at IS NULL)
 AND EXISTS(SELECT 1 FROM logistics_shipment_lines l JOIN logistics_shipments s ON s.id=l.shipment_id AND s.account_id=l.account_id WHERE l.purchase_id=OLD.purchase_id AND l.account_id=OLD.account_id AND s.state!='cancelled')
 BEGIN SELECT RAISE(ABORT,'company cannot change after shipment allocation'); END;

-- Reusable destinations; assigned copies preserve the actual shipment address.
CREATE TABLE logistics_addresses (
 id TEXT PRIMARY KEY,
 account_id TEXT NOT NULL REFERENCES accounts(id),
 label TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('warehouse','destination')),
 recipient TEXT NOT NULL,
 address_lines TEXT NOT NULL,
 city TEXT,
 region TEXT,
 postal_code TEXT,
 country_code TEXT NOT NULL,
 phone TEXT,
 logistics_company_id TEXT,
 archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX logistics_addresses_account ON logistics_addresses(account_id,archived,role);
ALTER TABLE purchase_logistics ADD COLUMN warehouse_address_id TEXT;
ALTER TABLE purchase_logistics ADD COLUMN warehouse_address_json TEXT;
ALTER TABLE logistics_shipments ADD COLUMN delivery_address_id TEXT;
ALTER TABLE logistics_shipments ADD COLUMN delivery_address_json TEXT;

-- Reports supplied by a person/agent are observations, never stock receipts.
CREATE TABLE logistics_tracking_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('purchase','shipment')),
  entity_id TEXT NOT NULL,
  tracking_number TEXT,
  identity TEXT NOT NULL,
  status TEXT NOT NULL,
  location TEXT,
  description TEXT,
  reported_at TEXT,
  recorded_at TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  source TEXT NOT NULL CHECK(source='agent_update'),
  source_text TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  UNIQUE(account_id,idempotency_key)
);
CREATE INDEX logistics_updates_entity ON logistics_tracking_updates(account_id,kind,entity_id,identity,COALESCE(reported_at,recorded_at) DESC,id DESC);
-- A referral holds only the affected shipment line. Closing it leaves the
-- outstanding quantity in place until a separate stock receipt is recorded.
CREATE TABLE logistics_studio_referrals (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  shipment_line_id TEXT NOT NULL REFERENCES logistics_shipment_lines(id),
  reason TEXT NOT NULL,
  source_reference TEXT NOT NULL,
  observed_quantity REAL CHECK(observed_quantity IS NULL OR observed_quantity >= 0),
  recorded_by TEXT NOT NULL,
  recorded_by_name TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  resolved_by TEXT,
  resolved_by_name TEXT,
  resolved_at TEXT,
  resolution TEXT,
  UNIQUE(account_id, idempotency_key)
);
CREATE UNIQUE INDEX logistics_studio_referral_open
  ON logistics_studio_referrals(account_id, shipment_line_id) WHERE resolved_at IS NULL;

-- Close the race between saving a referral and a stock receipt already in
-- flight. This guard rolls back the whole receipt transaction if the hold wins.
CREATE TRIGGER logistics_hold_studio_receipt BEFORE UPDATE OF received_quantity ON logistics_shipment_lines
 WHEN NEW.received_quantity > OLD.received_quantity AND EXISTS (
   SELECT 1 FROM logistics_studio_referrals r
   WHERE r.account_id = OLD.account_id AND r.shipment_line_id = OLD.id AND r.resolved_at IS NULL
 )
 BEGIN SELECT RAISE(ABORT, 'studio receipt referral is open'); END;

ALTER TABLE tasting_sessions ADD COLUMN event_id TEXT REFERENCES events(id);
CREATE INDEX IF NOT EXISTS idx_tasting_sessions_event ON tasting_sessions(account_id, event_id);

CREATE TABLE IF NOT EXISTS compass_claim_receipts (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  source_entry_id TEXT NOT NULL,
  share_id TEXT NOT NULL REFERENCES compass_shares(id),
  entry_id TEXT NOT NULL UNIQUE REFERENCES tea_compass_entries(id),
  claimed_at TEXT NOT NULL,
  UNIQUE(account_id, user_id, source_entry_id)
);
CREATE INDEX IF NOT EXISTS idx_claim_receipts_owner ON compass_claim_receipts(account_id, user_id, claimed_at);

CREATE TABLE IF NOT EXISTS private_session_reflections (
  attendee_id TEXT PRIMARY KEY NOT NULL,
  event_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  reflection TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(attendee_id, event_id, account_id) REFERENCES event_attendees(id, event_id, account_id)
);
CREATE INDEX IF NOT EXISTS idx_session_reflections_owner ON private_session_reflections(account_id, user_id, updated_at);

-- Migration 0073: Teajia family (member photographs, covers, tasting shares,
-- restock requests, reports and hides). Copied from the migration verbatim.
CREATE TABLE IF NOT EXISTS member_photographs (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  author_user_id TEXT NOT NULL REFERENCES users(id),
  journal_entry_id TEXT,
  page TEXT CHECK (page IS NULL OR page IN ('impression', 'texture', 'effect', 'taste', 'storage', 'notes', 'other')),
  full_key TEXT NOT NULL UNIQUE,
  small_key TEXT NOT NULL UNIQUE,
  full_bytes INTEGER NOT NULL CHECK (full_bytes > 0),
  small_bytes INTEGER NOT NULL CHECK (small_bytes > 0),
  full_width INTEGER NOT NULL CHECK (full_width > 0),
  full_height INTEGER NOT NULL CHECK (full_height > 0),
  small_width INTEGER NOT NULL CHECK (small_width > 0),
  small_height INTEGER NOT NULL CHECK (small_height > 0),
  share_state TEXT NOT NULL DEFAULT 'private' CHECK (share_state IN ('private', 'page', 'offered')),
  offered_at TEXT,
  shop_use TEXT NOT NULL DEFAULT 'none' CHECK (shop_use IN ('none', 'placed', 'lead', 'passed')),
  shop_use_before_lead TEXT CHECK (shop_use_before_lead IS NULL OR shop_use_before_lead IN ('none', 'placed', 'passed')),
  shop_decided_at TEXT,
  shop_decided_by TEXT REFERENCES users(id),
  removed_by_member_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  shape TEXT NOT NULL DEFAULT 'square' CHECK (shape IN ('square', 'upright', 'across')),
  frame TEXT
);
CREATE INDEX IF NOT EXISTS idx_member_photographs_author_product
  ON member_photographs(author_user_id, product_id, created_at);
CREATE INDEX IF NOT EXISTS idx_member_photographs_author_created
  ON member_photographs(author_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_member_photographs_account_product
  ON member_photographs(account_id, product_id, share_state);
CREATE INDEX IF NOT EXISTS idx_member_photographs_account_offered
  ON member_photographs(account_id, offered_at);
-- One lead picture per tea.
CREATE UNIQUE INDEX IF NOT EXISTS uniq_member_photographs_one_lead
  ON member_photographs(account_id, product_id) WHERE shop_use = 'lead';

-- The member's own cover for one tea. Only they see it.
CREATE TABLE IF NOT EXISTS member_tea_covers (
  author_user_id TEXT NOT NULL REFERENCES users(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  photograph_id TEXT NOT NULL REFERENCES member_photographs(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (author_user_id, product_id)
);

-- Whether a tasting is shared. Words and photographs only: the score stays in
-- the private journal and no route reads it from here.
CREATE TABLE IF NOT EXISTS member_tasting_shares (
  journal_entry_id TEXT PRIMARY KEY REFERENCES customer_tasting_journal(id),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  author_user_id TEXT NOT NULL REFERENCES users(id),
  share_state TEXT NOT NULL DEFAULT 'private' CHECK (share_state IN ('private', 'page', 'offered')),
  shared_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_member_tasting_shares_author
  ON member_tasting_shares(author_user_id, share_state);
CREATE INDEX IF NOT EXISTS idx_member_tasting_shares_account_product
  ON member_tasting_shares(account_id, product_id, share_state);

-- "Find me more" on a sold-out tea. Lands with the shop.
CREATE TABLE IF NOT EXISTS restock_requests (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  requester_user_id TEXT NOT NULL REFERENCES users(id),
  note TEXT CHECK (note IS NULL OR length(note) <= 500),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  answered_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_restock_requests_one_open
  ON restock_requests(requester_user_id, product_id) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_restock_requests_account_status
  ON restock_requests(account_id, status, created_at);

-- A visitor's report on a page, photograph or tasting. A visitor may be signed
-- out; no address or device detail is kept.
CREATE TABLE IF NOT EXISTS family_reports (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  target_kind TEXT NOT NULL CHECK (target_kind IN ('page', 'photograph', 'tasting')),
  target_id TEXT NOT NULL,
  reason TEXT CHECK (reason IS NULL OR length(reason) <= 1000),
  reporter_user_id TEXT REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acted', 'dismissed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  resolved_by TEXT REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_family_reports_account_status
  ON family_reports(account_id, status, created_at);

-- The owner's one-tap hide. A page is addressed by its contributor id, a
-- tasting by its journal entry id. Removing the row is the restore.
CREATE TABLE IF NOT EXISTS family_hides (
  account_id TEXT NOT NULL REFERENCES accounts(id),
  target_kind TEXT NOT NULL CHECK (target_kind IN ('page', 'photograph', 'tasting')),
  target_id TEXT NOT NULL,
  hidden_by TEXT NOT NULL REFERENCES users(id),
  hidden_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, target_kind, target_id)
);

-- Local PayPal sandbox attempts only. No live payment configuration or backfill.
CREATE TABLE IF NOT EXISTS paypal_sandbox_orders (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  quote_key TEXT NOT NULL,
  amount_usd REAL NOT NULL CHECK(amount_usd > 0),
  paypal_order_id TEXT UNIQUE,
  approval_url TEXT,
  capture_id TEXT UNIQUE,
  state TEXT NOT NULL DEFAULT 'created' CHECK(state IN ('created','pending','completed','failed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_paypal_sandbox_active_quote
  ON paypal_sandbox_orders(account_id, invoice_id, quote_key) WHERE state != 'failed';

-- Production PayPal attempts, isolated from local test receipts.
CREATE TABLE IF NOT EXISTS paypal_live_orders (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  quote_key TEXT NOT NULL,
  amount_usd REAL NOT NULL CHECK(amount_usd > 0),
  paypal_order_id TEXT UNIQUE,
  approval_url TEXT,
  capture_id TEXT UNIQUE,
  state TEXT NOT NULL DEFAULT 'created' CHECK(state IN ('created','pending','completed','failed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_paypal_live_active_quote
  ON paypal_live_orders(account_id, invoice_id, quote_key) WHERE state != 'failed';

CREATE TABLE IF NOT EXISTS order_shipping_notification_targets (
 account_id TEXT NOT NULL REFERENCES accounts(id),
 inquiry_id TEXT NOT NULL REFERENCES inquiries(id),
 channel TEXT CHECK(channel IS NULL OR channel IN ('email','whatsapp')),
 recipient TEXT,
 consent_at TEXT,
 tracking_token_sealed TEXT,
 unavailable_code TEXT,
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 PRIMARY KEY(account_id,inquiry_id)
);
CREATE TABLE IF NOT EXISTS shipping_payment_notifications (
 id TEXT PRIMARY KEY,
 account_id TEXT NOT NULL REFERENCES accounts(id),
 invoice_id TEXT NOT NULL REFERENCES invoices(id),
 quote_revision INTEGER NOT NULL,
 quote_usd REAL NOT NULL CHECK(quote_usd > 0),
 balance_usd REAL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','accepted','retry_scheduled','config_required','review_required','suppressed','needs_contact')),
 attempts INTEGER NOT NULL DEFAULT 0,
 first_attempt_at TEXT,
 next_attempt_at TEXT,
 lease_token TEXT,
 lease_expires_at TEXT,
 provider_message_id TEXT,
 accepted_at TEXT,
 code TEXT,
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 updated_at TEXT NOT NULL DEFAULT (datetime('now')),
 UNIQUE(account_id,invoice_id,quote_revision)
);
CREATE INDEX IF NOT EXISTS idx_shipping_payment_notifications_pending
 ON shipping_payment_notifications(state,next_attempt_at,created_at);
-- Cached provider evidence only. No existing messages, contacts or settings are changed.
CREATE TABLE IF NOT EXISTS shipping_whatsapp_approval (
 account_id TEXT NOT NULL REFERENCES accounts(id),
 template_name TEXT NOT NULL,
 language TEXT NOT NULL,
 business_account_id TEXT NOT NULL,
 transport TEXT NOT NULL CHECK(transport IN ('kapso','meta')),
 graph_version TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('approved','pending','rejected','unavailable','config_required')),
 code TEXT,
 checked_at TEXT NOT NULL,
 last_approved_at TEXT,
 PRIMARY KEY(account_id,template_name,language)
);

-- Optional, public-facing details for a single shop's teaware product.
ALTER TABLE products ADD COLUMN teaware_details TEXT;

-- 0101_private_kept_setups.sql
CREATE TABLE IF NOT EXISTS private_kept_setups (
  account_id TEXT NOT NULL REFERENCES accounts(id),
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  event_title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  teas_json TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  PRIMARY KEY (account_id, user_id, event_id)
);
CREATE INDEX IF NOT EXISTS idx_private_kept_setups_archive
  ON private_kept_setups(account_id, user_id, saved_at DESC);

-- 0102_private_kept_setup_photos.sql
CREATE TABLE IF NOT EXISTS private_kept_setup_photos (
  account_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  id TEXT NOT NULL,
  tea_id TEXT,
  object_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (account_id, user_id, event_id, id),
  FOREIGN KEY (account_id, user_id, event_id)
    REFERENCES private_kept_setups(account_id, user_id, event_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS private_kept_photo_cleanup (
  object_key TEXT PRIMARY KEY NOT NULL
);

-- 0103_session_guest_book.sql
CREATE TABLE IF NOT EXISTS session_guest_book (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  attendee_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending', 'included', 'passed')),
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  UNIQUE(account_id, event_id, user_id),
  FOREIGN KEY(attendee_id, event_id, account_id)
    REFERENCES event_attendees(id, event_id, account_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_session_guest_book_event ON session_guest_book(account_id, event_id, status);

-- 0106_after_sit_access.sql
CREATE TABLE IF NOT EXISTS after_sit_access (
  attendee_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  credential_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (attendee_id, event_id, account_id),
  FOREIGN KEY (attendee_id, event_id, account_id)
    REFERENCES event_attendees(id, event_id, account_id) ON DELETE CASCADE
);

-- A later correction back to present must not reactivate a previously issued link.
CREATE TRIGGER IF NOT EXISTS after_sit_revoke_on_attendance_correction
AFTER UPDATE OF attended, status ON event_attendees
WHEN NEW.attended IS NOT 1 OR NEW.status IS NOT 'confirmed'
BEGIN
  DELETE FROM after_sit_access
    WHERE attendee_id = OLD.id AND event_id = OLD.event_id AND account_id = OLD.account_id;
END;

-- 0107_revocable_sit_photos.sql
CREATE TABLE IF NOT EXISTS sit_photo_public_permissions (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  photo_id TEXT NOT NULL,
  attendee_id TEXT NOT NULL,
  audience TEXT NOT NULL CHECK (audience = 'public_recap'),
  credit TEXT NOT NULL CHECK (length(trim(credit)) BETWEEN 1 AND 120),
  offered_at TEXT NOT NULL,
  revoked_at TEXT,
  can_show_in_brewing INTEGER NOT NULL DEFAULT 0 CHECK (can_show_in_brewing IN (0, 1)),
  UNIQUE (account_id, event_id, id),
  FOREIGN KEY (account_id, user_id, event_id, photo_id)
    REFERENCES private_kept_setup_photos(account_id, user_id, event_id, id) ON DELETE CASCADE,
  FOREIGN KEY (attendee_id, event_id, account_id)
    REFERENCES event_attendees(id, event_id, account_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sit_photo_one_active_permission
  ON sit_photo_public_permissions(account_id, user_id, event_id, photo_id, audience)
  WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_sit_photo_permission_source
  ON sit_photo_public_permissions(account_id, user_id, event_id, photo_id);

CREATE TABLE IF NOT EXISTS sit_photo_recap_placements (
  account_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  permission_id TEXT NOT NULL,
  alt_text TEXT NOT NULL CHECK (length(trim(alt_text)) BETWEEN 1 AND 250),
  observation TEXT CHECK (length(observation) <= 280),
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT NOT NULL,
  PRIMARY KEY (account_id, event_id),
  FOREIGN KEY (account_id, event_id, permission_id)
    REFERENCES sit_photo_public_permissions(account_id, event_id, id) ON DELETE CASCADE
);

-- 0109_member_private_sits.sql
CREATE TABLE IF NOT EXISTS member_private_sits (
  id TEXT PRIMARY KEY NOT NULL,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  sit_date TEXT NOT NULL,
  title TEXT,
  description TEXT,
  tea_id TEXT,
  tea_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (owner_user_id, request_id)
);

CREATE TABLE IF NOT EXISTS member_private_sit_invites (
  token_hash TEXT PRIMARY KEY NOT NULL,
  sit_id TEXT NOT NULL REFERENCES member_private_sits(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  accepted_by_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (sit_id, accepted_by_user_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS member_private_sit_one_pending_invite
  ON member_private_sit_invites(sit_id)
  WHERE accepted_by_user_id IS NULL AND revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS member_private_sit_guest_history
  ON member_private_sit_invites(accepted_by_user_id, sit_id);

CREATE TABLE IF NOT EXISTS member_private_sit_notes (
  sit_id TEXT NOT NULL REFERENCES member_private_sits(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  PRIMARY KEY (sit_id, user_id)
);

-- 0110_private_subject_photos.sql
CREATE TABLE IF NOT EXISTS private_member_sit_photos (
  sit_id TEXT NOT NULL REFERENCES member_private_sits(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (sit_id, user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_private_member_sit_photo_user ON private_member_sit_photos(user_id);

CREATE TRIGGER IF NOT EXISTS queue_deleted_private_member_sit_photo
AFTER DELETE ON private_member_sit_photos
BEGIN
  INSERT OR IGNORE INTO private_kept_photo_cleanup (object_key) VALUES (OLD.object_key);
END;

-- 0111_sit_profile_placements.sql
CREATE TABLE IF NOT EXISTS sit_profile_placements (
  account_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  contributor_id TEXT NOT NULL,
  role TEXT NOT NULL,
  PRIMARY KEY (event_id, contributor_id),
  FOREIGN KEY (event_id, account_id)
    REFERENCES events(id, account_id) ON DELETE CASCADE,
  FOREIGN KEY (event_id, contributor_id, role)
    REFERENCES event_contributors(event_id, contributor_id, role) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sit_profile_placements_contributor ON sit_profile_placements(contributor_id);

-- 0114_member_sit_photo_shares.sql
-- A private original has no share ID until its owner offers it to this sit.
ALTER TABLE private_member_sit_photos ADD COLUMN share_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_private_member_sit_photo_shares
  ON private_member_sit_photos(sit_id, share_id) WHERE share_id IS NOT NULL;

-- 0115_casual_sit_publications.sql
CREATE TABLE IF NOT EXISTS casual_sit_publications (
  sit_id TEXT PRIMARY KEY NOT NULL REFERENCES member_private_sits(id) ON DELETE CASCADE,
  contributor_id TEXT NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  writing TEXT NOT NULL,
  tea_name TEXT NOT NULL,
  link_shop_tea INTEGER NOT NULL CHECK (link_shop_tea IN (0, 1)),
  photo_object_key TEXT REFERENCES private_member_sit_photos(object_key) ON DELETE SET NULL,
  photo_public_id TEXT UNIQUE,
  photo_alt TEXT,
  published_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_casual_sit_publications_profile
  ON casual_sit_publications(contributor_id);
CREATE INDEX IF NOT EXISTS idx_casual_sit_publications_photo
  ON casual_sit_publications(photo_object_key);

-- 0116_guest_book_photos.sql
CREATE TABLE IF NOT EXISTS session_guest_book_photos (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  attendee_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  photo_id TEXT NOT NULL,
  alt_text TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending', 'included', 'passed')),
  offered_at TEXT NOT NULL,
  revoked_at TEXT,
  FOREIGN KEY (account_id, user_id, event_id, photo_id)
    REFERENCES private_kept_setup_photos(account_id, user_id, event_id, id) ON DELETE CASCADE,
  FOREIGN KEY (attendee_id, event_id, account_id)
    REFERENCES event_attendees(id, event_id, account_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_guest_book_photo_active_source
  ON session_guest_book_photos(account_id, event_id, user_id, photo_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_guest_book_photo_event_status
  ON session_guest_book_photos(account_id, event_id, status) WHERE revoked_at IS NULL;

-- 0118_after_sit_extra_links.sql
CREATE TABLE IF NOT EXISTS after_sit_extra_access (
  credential_hash TEXT PRIMARY KEY NOT NULL,
  attendee_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (attendee_id, event_id, account_id)
    REFERENCES event_attendees(id, event_id, account_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_after_sit_extra_access_seat
  ON after_sit_extra_access(attendee_id, event_id, account_id);

CREATE VIEW IF NOT EXISTS after_sit_live_access AS
  SELECT attendee_id, event_id, account_id, credential_hash, expires_at FROM after_sit_access
  UNION ALL
  SELECT attendee_id, event_id, account_id, credential_hash, expires_at FROM after_sit_extra_access;

CREATE TRIGGER IF NOT EXISTS after_sit_extra_revoke_on_attendance_correction
AFTER UPDATE OF attended, status ON event_attendees
WHEN NEW.attended IS NOT 1 OR NEW.status IS NOT 'confirmed'
BEGIN
  DELETE FROM after_sit_extra_access
    WHERE attendee_id = OLD.id AND event_id = OLD.event_id AND account_id = OLD.account_id;
END;

-- 0119_guest_book_note_tea.sql
ALTER TABLE session_guest_book ADD COLUMN tea_id TEXT;
ALTER TABLE session_guest_book ADD COLUMN public_recap INTEGER NOT NULL DEFAULT 0 CHECK (public_recap IN (0, 1));

-- 0120_personal_seller_approval.sql
ALTER TABLE accounts ADD COLUMN personal_seller_approved_at TEXT;
ALTER TABLE accounts ADD COLUMN personal_seller_approved_by TEXT REFERENCES users(id);

-- 0121_seller_approval_ahead.sql
ALTER TABLE users ADD COLUMN seller_approved_at TEXT;
ALTER TABLE users ADD COLUMN seller_approved_by TEXT;

-- Private WordForge intake history. The source mapping owns the account and
-- points to the compatibility article row. These payloads are never published
-- by the receiver.
CREATE TABLE wordforge_article_revisions (
  id TEXT PRIMARY KEY,
  external_source_id TEXT NOT NULL REFERENCES article_external_sources(id) ON DELETE CASCADE,
  source_revision INTEGER NOT NULL CHECK (source_revision > 0),
  content_hash TEXT NOT NULL,
  assigned_slug TEXT NOT NULL,
  source_article_json TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (external_source_id, source_revision)
);

CREATE UNIQUE INDEX idx_article_read_issue_slot ON articles(account_id, read_issue_slot) WHERE read_issue_slot IS NOT NULL;

CREATE TABLE article_editorial_receipts (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL REFERENCES articles(id),
  actor_id TEXT NOT NULL,
  review_digest TEXT NOT NULL,
  candidate_id TEXT NOT NULL REFERENCES wordforge_article_revisions(id),
  public_generation INTEGER NOT NULL,
  prior_edition_json TEXT,
  approved_edition_json TEXT NOT NULL,
  read_issue_slot TEXT,
  approved_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Private replacement candidates for native articles. No existing rows change.
CREATE TABLE article_native_drafts (
  article_id TEXT PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE,
  base_generation INTEGER NOT NULL,
  draft_json TEXT NOT NULL CHECK(json_valid(draft_json))
);

-- 0126_shipping_email_fallback.sql
ALTER TABLE order_shipping_notification_targets ADD COLUMN fallback_email TEXT;
ALTER TABLE shipping_payment_notifications ADD COLUMN sent_channel TEXT;

-- 0127_after_sit_party_links.sql
CREATE TABLE IF NOT EXISTS after_sit_party_links (
  id TEXT PRIMARY KEY NOT NULL,
  credential_hash TEXT NOT NULL UNIQUE,
  attendee_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  first_name TEXT NOT NULL CHECK (length(first_name) BETWEEN 1 AND 40),
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (attendee_id, event_id, account_id)
    REFERENCES event_attendees(id, event_id, account_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_after_sit_party_links_seat
  ON after_sit_party_links(attendee_id, event_id, account_id);

ALTER TABLE session_guest_book ADD COLUMN signed_name TEXT;

CREATE TRIGGER IF NOT EXISTS after_sit_party_revoke_on_attendance_correction
AFTER UPDATE OF attended, status ON event_attendees
WHEN NEW.attended IS NOT 1 OR NEW.status IS NOT 'confirmed'
BEGIN
  DELETE FROM after_sit_party_links
    WHERE attendee_id = OLD.id AND event_id = OLD.event_id AND account_id = OLD.account_id;
END;

-- 0128_first_table.sql
ALTER TABLE events ADD COLUMN reading_article_id TEXT;
ALTER TABLE events ADD COLUMN thanks_ref TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_thanks_ref ON events(thanks_ref) WHERE thanks_ref IS NOT NULL;
ALTER TABLE personal_cellar_items ADD COLUMN source_kind TEXT CHECK (source_kind IN ('bought','gift','session','own'));
ALTER TABLE personal_cellar_items ADD COLUMN source_from_name TEXT;
ALTER TABLE personal_cellar_items ADD COLUMN source_event_id TEXT;
ALTER TABLE personal_cellar_items ADD COLUMN source_tea_ref TEXT;
ALTER TABLE personal_cellar_items ADD COLUMN source_invoice_id TEXT;
ALTER TABLE personal_cellar_items ADD COLUMN source_invoice_line_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_cellar_bought_once
  ON personal_cellar_items(owner_user_id, source_invoice_line_id) WHERE source_invoice_line_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_cellar_session_once
  ON personal_cellar_items(owner_user_id, source_event_id, source_tea_ref) WHERE source_kind = 'session';
CREATE TABLE IF NOT EXISTS order_session_sources (
  inquiry_id   TEXT PRIMARY KEY,
  account_id   TEXT NOT NULL,
  event_id     TEXT NOT NULL,
  host_user_id TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 0129_few_hosts.sql
ALTER TABLE users    ADD COLUMN host_approved_at TEXT;
ALTER TABLE users    ADD COLUMN host_approved_by TEXT REFERENCES users(id);
ALTER TABLE accounts ADD COLUMN host_approved_at TEXT;
ALTER TABLE accounts ADD COLUMN host_approved_by TEXT REFERENCES users(id);
ALTER TABLE events ADD COLUMN host_user_id TEXT REFERENCES users(id);
ALTER TABLE events ADD COLUMN door TEXT CHECK (door IN ('request','link','open'));
CREATE TABLE IF NOT EXISTS host_guest_notes (
  id           TEXT PRIMARY KEY,
  account_id   TEXT NOT NULL,
  host_user_id TEXT NOT NULL,
  event_id     TEXT NOT NULL,
  attendee_id  TEXT NOT NULL,
  note         TEXT NOT NULL CHECK (length(note) BETWEEN 1 AND 500),
  updated_at   TEXT NOT NULL,
  UNIQUE (host_user_id, event_id, attendee_id)
);

-- 0130_session_reports_contribution.sql
ALTER TABLE events ADD COLUMN contribution_kind TEXT CHECK (contribution_kind IN ('free','contribution','price'));
ALTER TABLE events ADD COLUMN contribution_note TEXT CHECK (contribution_note IS NULL OR length(contribution_note) <= 140);
ALTER TABLE events ADD COLUMN is_tasting INTEGER NOT NULL DEFAULT 0 CHECK (is_tasting IN (0,1));

CREATE TABLE IF NOT EXISTS session_reports (
  id               TEXT PRIMARY KEY,
  target_kind      TEXT NOT NULL CHECK (target_kind IN ('session','person')),
  target_id        TEXT NOT NULL,
  reason           TEXT CHECK (reason IS NULL OR length(reason) <= 1000),
  reporter_user_id TEXT REFERENCES users(id),
  reporter_seat_id TEXT,
  status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','acted','dismissed')),
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at      TEXT,
  resolved_by      TEXT REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_session_reports_open ON session_reports(status, created_at);
CREATE INDEX IF NOT EXISTS idx_session_reports_target ON session_reports(target_kind, target_id);
ALTER TABLE session_guest_book_photos ADD COLUMN show_name INTEGER NOT NULL DEFAULT 0 CHECK (show_name IN (0, 1));

-- 0131_favourites.sql
CREATE TABLE IF NOT EXISTS favourite_articles (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL,
  is_public  INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, article_id)
);
ALTER TABLE personal_cellar_items ADD COLUMN favourite INTEGER NOT NULL DEFAULT 0 CHECK (favourite IN (0,1));
-- 0132_quiet_acknowledgement.sql
ALTER TABLE member_photographs ADD COLUMN credit_name_shown INTEGER NOT NULL DEFAULT 0 CHECK (credit_name_shown IN (0, 1));

-- 0133_tea_table.sql
CREATE TABLE IF NOT EXISTS tea_table_holds (
  item_kind TEXT NOT NULL CHECK (item_kind IN ('recap','casual_sit','tasting')),
  item_id   TEXT NOT NULL,
  held_by   TEXT NOT NULL REFERENCES users(id),
  held_until TEXT NOT NULL,
  PRIMARY KEY (item_kind, item_id)
);
CREATE TABLE IF NOT EXISTS tea_table_keeps (
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_kind TEXT NOT NULL CHECK (item_kind IN ('recap','casual_sit','tasting')),
  item_id   TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, item_kind, item_id)
);
ALTER TABLE member_tasting_shares ADD COLUMN tea_table_at TEXT;
ALTER TABLE member_tasting_shares ADD COLUMN tea_table_sittings TEXT;
ALTER TABLE events ADD COLUMN tea_table_at TEXT;
ALTER TABLE events ADD COLUMN tea_table_by TEXT;
ALTER TABLE events ADD COLUMN tea_table_hidden_at TEXT;

-- 0134_waiting_list_offers.sql
ALTER TABLE event_attendees ADD COLUMN offer_lapsed_at TEXT;

CREATE TABLE IF NOT EXISTS event_seat_notices (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL,
  event_id    TEXT NOT NULL,
  attendee_id TEXT,
  kind        TEXT NOT NULL CHECK (kind IN ('cancelled','released','offered','offer_lapsed','claimed')),
  seats       INTEGER NOT NULL DEFAULT 0 CHECK (seats >= 0),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_event_seat_notices_event ON event_seat_notices(event_id, account_id, created_at);

-- 0135_host_credit.sql
-- Tea credit for hosts (Launch 5, M1). NULL terms follow src/lib/hostCredit.ts.
ALTER TABLE accounts ADD COLUMN host_credit_percent REAL;
ALTER TABLE accounts ADD COLUMN host_credit_order_ceiling_usd REAL;
CREATE TABLE IF NOT EXISTS host_credit_entries (
  id                TEXT PRIMARY KEY,
  account_id        TEXT NOT NULL,
  host_user_id      TEXT NOT NULL,
  kind              TEXT NOT NULL CHECK (kind IN ('pending','earned','reversed','spent')),
  amount            REAL NOT NULL CHECK (amount > 0),
  currency          TEXT NOT NULL CHECK (length(currency) = 3 AND currency != 'UNK'),
  source_inquiry_id TEXT,
  event_id          TEXT,
  invoice_id        TEXT,
  invoice_line_id   TEXT,
  product_id        TEXT,
  basis_quantity    REAL,
  basis_unit_price  REAL,
  basis_amount      REAL,
  basis_currency    TEXT,
  reverses_entry_id TEXT REFERENCES host_credit_entries(id),
  spend_request_id  TEXT,
  reason            TEXT,
  created_by        TEXT NOT NULL,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (kind NOT IN ('pending','earned') OR (source_inquiry_id IS NOT NULL AND event_id IS NOT NULL
    AND invoice_id IS NOT NULL AND invoice_line_id IS NOT NULL
    AND basis_amount > 0 AND basis_currency IS NOT NULL AND basis_currency = currency)),
  CHECK (kind != 'reversed' OR (reverses_entry_id IS NOT NULL AND invoice_line_id IS NOT NULL AND reason IS NOT NULL)),
  CHECK (kind != 'spent' OR (spend_request_id IS NOT NULL AND invoice_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_host_credit_line_kind
  ON host_credit_entries(invoice_line_id, kind) WHERE kind IN ('pending','earned','reversed');
CREATE UNIQUE INDEX IF NOT EXISTS idx_host_credit_reversed_once
  ON host_credit_entries(reverses_entry_id) WHERE kind = 'reversed';
CREATE UNIQUE INDEX IF NOT EXISTS idx_host_credit_spent_once
  ON host_credit_entries(spend_request_id) WHERE kind = 'spent';
CREATE INDEX IF NOT EXISTS idx_host_credit_host ON host_credit_entries(host_user_id, account_id);
CREATE INDEX IF NOT EXISTS idx_host_credit_account ON host_credit_entries(account_id, created_at);
CREATE INDEX IF NOT EXISTS idx_host_credit_invoice ON host_credit_entries(invoice_id);

CREATE TRIGGER IF NOT EXISTS host_credit_entries_immutable_update
BEFORE UPDATE ON host_credit_entries
BEGIN
  SELECT RAISE(ABORT, 'Host credit entries are append-only');
END;

CREATE TRIGGER IF NOT EXISTS host_credit_entries_immutable_delete
BEFORE DELETE ON host_credit_entries
BEGIN
  SELECT RAISE(ABORT, 'Host credit entries are append-only');
END;
CREATE TABLE IF NOT EXISTS host_credit_spend_requests (
  id                 TEXT PRIMARY KEY,
  account_id         TEXT NOT NULL,
  host_user_id       TEXT NOT NULL,
  invoice_id         TEXT NOT NULL,
  amount             REAL NOT NULL CHECK (amount > 0),
  currency           TEXT NOT NULL CHECK (length(currency) = 3 AND currency != 'UNK'),
  status             TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('held','approved','declined')),
  requested_at       TEXT NOT NULL DEFAULT (datetime('now')),
  decided_by_user_id TEXT,
  decided_at         TEXT,
  over_ceiling       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_host_credit_requests_host
  ON host_credit_spend_requests(host_user_id, account_id, status);
CREATE INDEX IF NOT EXISTS idx_host_credit_requests_account
  ON host_credit_spend_requests(account_id, status, requested_at);

-- 0136_host_table_tea_photos.sql
ALTER TABLE event_tea_menu ADD COLUMN photo_url TEXT;

-- 0138_tea_house_portfolio.sql
CREATE TABLE IF NOT EXISTS tea_house_pages (
  house_account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  account_id       TEXT NOT NULL REFERENCES accounts(id),
  position         INTEGER NOT NULL DEFAULT 0,
  is_shown         INTEGER NOT NULL DEFAULT 0 CHECK (is_shown IN (0,1)),
  created_by       TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tea_house_pages_order ON tea_house_pages(account_id, position);
CREATE TABLE IF NOT EXISTS tea_house_contributions (
  id               TEXT PRIMARY KEY,
  account_id       TEXT NOT NULL REFERENCES accounts(id),
  house_account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  part             TEXT NOT NULL CHECK (part IN ('room','teaware','tea_menu','training','opening','sourcing')),
  words            TEXT NOT NULL,
  photographs      TEXT NOT NULL DEFAULT '[]',
  created_by       TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (house_account_id, part)
);
CREATE INDEX IF NOT EXISTS idx_tea_house_contributions_house ON tea_house_contributions(house_account_id);

-- 0140_contributor_top_teas.sql
CREATE TABLE IF NOT EXISTS contributor_top_teas (
  contributor_id TEXT NOT NULL REFERENCES contributors(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK (slot IN (
    'Green', 'White', 'Yellow', 'Oolong', 'Red', 'Dark', 'Sheng', 'Shou', 'Herbal', 'own', 'elsewhere'
  )),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  note TEXT CHECK (length(note) <= 600),
  photo_id TEXT NOT NULL UNIQUE,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  PRIMARY KEY (contributor_id, slot)
);

-- 0141_anyone_hosts.sql
ALTER TABLE users ADD COLUMN hosting_stopped_at TEXT;
ALTER TABLE users ADD COLUMN hosting_stopped_by TEXT REFERENCES users(id);
ALTER TABLE users ADD COLUMN host_reach TEXT CHECK (host_reach IN ('invitation','teajia','listed'));

-- 0144_your_table_place.sql
ALTER TABLE saved_locations ADD COLUMN is_host_table INTEGER NOT NULL DEFAULT 0 CHECK (is_host_table IN (0,1));
ALTER TABLE saved_locations ADD COLUMN area_hint TEXT CHECK (area_hint IS NULL OR length(area_hint) <= 80);
CREATE UNIQUE INDEX IF NOT EXISTS idx_saved_locations_one_host_table
  ON saved_locations(account_id) WHERE is_host_table = 1;

-- 0145_tea_table_page_alone.sql
ALTER TABLE member_tasting_shares ADD COLUMN page_alone_at TEXT;

-- 0146_session_series.sql
CREATE TABLE IF NOT EXISTS session_series (
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL, host_user_id TEXT NOT NULL,
  name TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('circle','series')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_session_series_host ON session_series(host_user_id, account_id);
ALTER TABLE events ADD COLUMN series_id TEXT;
CREATE INDEX IF NOT EXISTS idx_events_series ON events(series_id) WHERE series_id IS NOT NULL;

-- 0147_know_this_tea.sql
CREATE TABLE IF NOT EXISTS tea_table_questions (
  id TEXT PRIMARY KEY,
  asker_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  where_from TEXT NOT NULL CHECK (length(where_from) BETWEEN 1 AND 280),
  full_key TEXT NOT NULL,
  small_key TEXT NOT NULL,
  small_width INTEGER NOT NULL,
  small_height INTEGER NOT NULL,
  shape TEXT NOT NULL DEFAULT 'square' CHECK (shape IN ('square','upright','across')),
  asked_at TEXT NOT NULL DEFAULT (datetime('now')),
  taken_off_at TEXT,
  hidden_at TEXT,
  hidden_by TEXT REFERENCES users(id),
  named_name TEXT CHECK (named_name IS NULL OR length(named_name) BETWEEN 1 AND 120),
  named_product_id TEXT,
  named_at TEXT,
  thanked_note_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_tea_table_questions_asked ON tea_table_questions(asked_at);
CREATE INDEX IF NOT EXISTS idx_tea_table_questions_asker ON tea_table_questions(asker_user_id, asked_at);
CREATE TABLE IF NOT EXISTS tea_table_question_notes (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES tea_table_questions(id) ON DELETE CASCADE,
  writer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  words TEXT NOT NULL CHECK (length(words) BETWEEN 1 AND 600),
  product_id TEXT,
  name_shown INTEGER NOT NULL DEFAULT 0 CHECK (name_shown IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (question_id, writer_user_id)
);

-- Short codes (migration 0155): tea numbers within a vendor, V codes.
ALTER TABLE tea_compass_entries ADD COLUMN vendor_tea_number INTEGER;

CREATE TABLE IF NOT EXISTS curate_code_counters (
  account_id TEXT NOT NULL,
  scope TEXT NOT NULL,          -- 'vendor', or 'tea:<vendor id>'
  last_number INTEGER NOT NULL CHECK (last_number >= 0),
  PRIMARY KEY (account_id, scope)
);

CREATE TABLE IF NOT EXISTS curate_vendor_short_codes (
  vendor_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  code TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, code)
);

CREATE INDEX IF NOT EXISTS idx_compass_vendor_tea_number
  ON tea_compass_entries(account_id, vendor_tea_number);

-- Migration 0164: a new vendor takes the lowest free V number.
CREATE VIEW IF NOT EXISTS curate_used_vendor_numbers AS
SELECT account_id, CAST(substr(code, 2) AS INTEGER) AS n
  FROM curate_vendor_short_codes
 WHERE UPPER(code) GLOB 'V[1-9]*' AND substr(code, 2) NOT GLOB '*[^0-9]*'
UNION
SELECT account_id, CAST(substr(TRIM(vendor_code), 2) AS INTEGER) AS n
  FROM curate_vendor_profiles
 WHERE UPPER(TRIM(vendor_code)) GLOB 'V[1-9]*' AND substr(TRIM(vendor_code), 2) NOT GLOB '*[^0-9]*';

-- A new tea with a vendor takes the next number for that vendor (objects
-- count on their own, migration 0167), and its
-- vendor gets the lowest free V code if it has none.
CREATE TRIGGER short_code_tea_insert AFTER INSERT ON tea_compass_entries
WHEN NEW.vendor_tea_number IS NULL AND NEW.account_id IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) IS NOT NULL
BEGIN
  INSERT INTO curate_code_counters (account_id, scope, last_number)
  VALUES (NEW.account_id, (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), 1)
  ON CONFLICT(account_id, scope) DO UPDATE SET last_number = last_number + 1;
  UPDATE tea_compass_entries SET vendor_tea_number = (
    SELECT last_number FROM curate_code_counters
     WHERE account_id = NEW.account_id
       AND scope = (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')))
   WHERE id = NEW.id;
  INSERT OR IGNORE INTO curate_vendor_short_codes (vendor_id, account_id, code)
  SELECT COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), NEW.account_id,
         'V' || COALESCE(
           (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = 1)),
           (SELECT MIN(u.n) + 1 FROM curate_used_vendor_numbers u WHERE u.account_id = NEW.account_id
               AND NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers v WHERE v.account_id = NEW.account_id AND v.n = u.n + 1)))
   WHERE NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes c
                      WHERE c.vendor_id = COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')));
END;

-- A tea moved to another vendor (or given its first vendor) takes that
-- vendor's next number, unless the same write set the number itself (an undo).
CREATE TRIGGER short_code_tea_vendor_change AFTER UPDATE OF vendor_id, linked_customer_id ON tea_compass_entries
WHEN NEW.account_id IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, ''))
     IS NOT COALESCE(NULLIF(OLD.linked_customer_id, ''), NULLIF(OLD.vendor_id, ''))
 AND NEW.vendor_tea_number IS OLD.vendor_tea_number
BEGIN
  INSERT INTO curate_code_counters (account_id, scope, last_number)
  VALUES (NEW.account_id, (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), 1)
  ON CONFLICT(account_id, scope) DO UPDATE SET last_number = last_number + 1;
  UPDATE tea_compass_entries SET vendor_tea_number = (
    SELECT last_number FROM curate_code_counters
     WHERE account_id = NEW.account_id
       AND scope = (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')))
   WHERE id = NEW.id;
  INSERT OR IGNORE INTO curate_vendor_short_codes (vendor_id, account_id, code)
  SELECT COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), NEW.account_id,
         'V' || COALESCE(
           (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = 1)),
           (SELECT MIN(u.n) + 1 FROM curate_used_vendor_numbers u WHERE u.account_id = NEW.account_id
               AND NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers v WHERE v.account_id = NEW.account_id AND v.n = u.n + 1)))
   WHERE NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes c
                      WHERE c.vendor_id = COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')));
END;

-- A piece moved between tea and teaware takes the next number on its new
-- side (Adrian, 2026-11-29: objects count apart from teas), unless the same
-- write set the number itself (an undo), and not in the same write that moved
-- its vendor (that trigger already numbered it on the right side).
CREATE TRIGGER short_code_tea_category_change AFTER UPDATE OF category ON tea_compass_entries
WHEN NEW.account_id IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) IS NOT NULL
 AND (COALESCE(NEW.category, 'tea') = 'teaware') IS NOT (COALESCE(OLD.category, 'tea') = 'teaware')
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, ''))
     IS COALESCE(NULLIF(OLD.linked_customer_id, ''), NULLIF(OLD.vendor_id, ''))
 AND NEW.vendor_tea_number IS OLD.vendor_tea_number
BEGIN
  INSERT INTO curate_code_counters (account_id, scope, last_number)
  VALUES (NEW.account_id, (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), 1)
  ON CONFLICT(account_id, scope) DO UPDATE SET last_number = last_number + 1;
  UPDATE tea_compass_entries SET vendor_tea_number = (
    SELECT last_number FROM curate_code_counters
     WHERE account_id = NEW.account_id
       AND scope = (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')))
   WHERE id = NEW.id;
END;

-- A new vendor contact, or a contact newly tagged vendor, gets the lowest free V code.
CREATE TRIGGER short_code_vendor_insert AFTER INSERT ON customers
WHEN NEW.account_id IS NOT NULL AND (NEW.type = 'supplier'
  OR EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(NEW.tags) THEN NEW.tags ELSE '[]' END) WHERE value = 'vendor'))
 AND NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes c WHERE c.vendor_id = NEW.id)
BEGIN
  INSERT OR IGNORE INTO curate_vendor_short_codes (vendor_id, account_id, code)
  VALUES (NEW.id, NEW.account_id,
          'V' || COALESCE(
            (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = 1)),
            (SELECT MIN(u.n) + 1 FROM curate_used_vendor_numbers u WHERE u.account_id = NEW.account_id
                AND NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers v WHERE v.account_id = NEW.account_id AND v.n = u.n + 1))));
END;

CREATE TRIGGER short_code_vendor_tagged AFTER UPDATE OF tags, type ON customers
WHEN NEW.account_id IS NOT NULL AND (NEW.type = 'supplier'
  OR EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(NEW.tags) THEN NEW.tags ELSE '[]' END) WHERE value = 'vendor'))
 AND NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes c WHERE c.vendor_id = NEW.id)
BEGIN
  INSERT OR IGNORE INTO curate_vendor_short_codes (vendor_id, account_id, code)
  VALUES (NEW.id, NEW.account_id,
          'V' || COALESCE(
            (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = 1)),
            (SELECT MIN(u.n) + 1 FROM curate_used_vendor_numbers u WHERE u.account_id = NEW.account_id
                AND NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers v WHERE v.account_id = NEW.account_id AND v.n = u.n + 1))));
END;
-- Migration 0166: a merged or deleted vendor gives its V number back.
CREATE TRIGGER IF NOT EXISTS short_code_vendor_merged AFTER UPDATE OF merged_into_id, deleted_at ON customers
WHEN NEW.merged_into_id IS NOT NULL OR NEW.deleted_at IS NOT NULL
BEGIN
  DELETE FROM curate_vendor_short_codes WHERE vendor_id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS short_code_vendor_unmerged AFTER UPDATE OF merged_into_id, deleted_at ON customers
WHEN NEW.merged_into_id IS NULL AND NEW.deleted_at IS NULL
 AND (OLD.merged_into_id IS NOT NULL OR OLD.deleted_at IS NOT NULL)
 AND NEW.account_id IS NOT NULL AND (NEW.type = 'supplier'
  OR EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(NEW.tags) THEN NEW.tags ELSE '[]' END) WHERE value = 'vendor'))
 AND NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes c WHERE c.vendor_id = NEW.id)
BEGIN
  INSERT OR IGNORE INTO curate_vendor_short_codes (vendor_id, account_id, code)
  VALUES (NEW.id, NEW.account_id,
          'V' || COALESCE(
            (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = 1)),
            (SELECT MIN(u.n) + 1 FROM curate_used_vendor_numbers u WHERE u.account_id = NEW.account_id
                AND NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers v WHERE v.account_id = NEW.account_id AND v.n = u.n + 1))));
END;
-- 0149_host_credit_fills_and_request_keys.sql
CREATE TABLE IF NOT EXISTS host_credit_fills (
  invoice_id  TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL,
  filled_at   TEXT NOT NULL DEFAULT (datetime('now')),
  credit_open INTEGER CHECK (credit_open IS NULL OR credit_open IN (0, 1))
);
CREATE TRIGGER IF NOT EXISTS host_credit_first_fill_insert
AFTER INSERT ON invoices WHEN NEW.status = 'Filled'
BEGIN
  INSERT OR IGNORE INTO host_credit_fills (invoice_id, account_id) VALUES (NEW.id, NEW.account_id);
END;
CREATE TRIGGER IF NOT EXISTS host_credit_first_fill_update
AFTER UPDATE OF status ON invoices WHEN NEW.status = 'Filled' AND OLD.status IS NOT 'Filled'
BEGIN
  INSERT OR IGNORE INTO host_credit_fills (invoice_id, account_id) VALUES (NEW.id, NEW.account_id);
END;
CREATE TRIGGER IF NOT EXISTS host_credit_unrecorded_fill_leaves
AFTER UPDATE OF status ON invoices WHEN OLD.status = 'Filled' AND NEW.status IS NOT 'Filled'
BEGIN
  INSERT OR IGNORE INTO host_credit_fills (invoice_id, account_id, credit_open) VALUES (NEW.id, NEW.account_id, 0);
END;
ALTER TABLE host_credit_spend_requests ADD COLUMN request_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_host_credit_requests_key
  ON host_credit_spend_requests(account_id, host_user_id, invoice_id, request_key)
  WHERE request_key IS NOT NULL;
ALTER TABLE host_credit_spend_requests ADD COLUMN release_reason TEXT;

-- 0150_practice_lines.sql
ALTER TABLE contributors ADD COLUMN practice_since INTEGER CHECK (practice_since IS NULL OR practice_since BETWEEN 1930 AND 2200);
ALTER TABLE contributors ADD COLUMN practice_drawn TEXT CHECK (practice_drawn IS NULL OR length(practice_drawn) BETWEEN 1 AND 140);
ALTER TABLE contributors ADD COLUMN practice_doings TEXT CHECK (practice_doings IS NULL OR length(practice_doings) BETWEEN 1 AND 200);

-- 0152_host_credit_owner_fill_and_shortfalls.sql
-- A8-6: a staff seller cannot award credit on their own. filled_by_staff is
-- the person, not the shop's owner, whose Fill made the order Filled; the
-- worker stamps it (worker/src/hostCreditLedger.ts). While it is set the
-- order earns nothing until the owner approves it in Manage's second look.
ALTER TABLE host_credit_fills ADD COLUMN filled_by_staff TEXT;

-- Taken out of Filled, that Fill no longer stands: the next Fill decides again.
CREATE TRIGGER IF NOT EXISTS host_credit_fill_staff_cleared_on_reopen
AFTER UPDATE OF status ON invoices WHEN OLD.status = 'Filled' AND NEW.status IS NOT 'Filled'
BEGIN
  UPDATE host_credit_fills SET filled_by_staff = NULL WHERE invoice_id = NEW.id;
END;

-- A8-7: a Void that would reverse credit the host has already spent reverses
-- only what is unspent, so the signed ledger never goes below zero. The rest is
-- absorbed by the shop and kept here, one row per award, for the owner to see
-- in Manage. Nobody is told.
CREATE TABLE IF NOT EXISTS host_credit_shortfalls (
  award_entry_id TEXT PRIMARY KEY,
  account_id     TEXT NOT NULL,
  host_user_id   TEXT NOT NULL,
  invoice_id     TEXT NOT NULL,
  amount         REAL NOT NULL CHECK (amount > 0),
  currency       TEXT NOT NULL CHECK (length(currency) = 3 AND currency != 'UNK'),
  reason         TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_host_credit_shortfalls_account ON host_credit_shortfalls (account_id, created_at);

-- A sit sent by one link, and what was poured at it (migration 0158).
ALTER TABLE events ADD COLUMN sit_link_code TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_sit_link_code ON events(sit_link_code) WHERE sit_link_code IS NOT NULL;
ALTER TABLE events ADD COLUMN casual_sit INTEGER NOT NULL DEFAULT 0 CHECK (casual_sit IN (0, 1));
ALTER TABLE event_tea_menu ADD COLUMN poured_grams REAL;
ALTER TABLE event_tea_menu ADD COLUMN stock_taken_grams REAL;

CREATE INDEX IF NOT EXISTS idx_legacy_pay_invoice_audit ON platform_audit_log(account_id, target_id)
WHERE target_type = 'invoice' AND action IN ('pay_invoice.kept', 'pay_invoice.released');
CREATE INDEX IF NOT EXISTS idx_legacy_pay_invoice_customer_audit ON platform_audit_log(
  account_id, json_extract(CASE WHEN json_valid(details) THEN details ELSE '{}' END, '$.customer_id')
) WHERE target_type = 'invoice' AND action = 'pay_invoice.kept';

CREATE VIEW IF NOT EXISTS pay_invoice_audit_events AS
SELECT rowid AS sequence, id, account_id, target_id AS invoice_id, action, actor_id, created_at,
       CASE WHEN json_valid(details) THEN details ELSE '{}' END AS details
FROM platform_audit_log
WHERE target_type = 'invoice' AND action IN ('pay_invoice.kept', 'pay_invoice.released');

-- Authenticated checkout or tracking claim stores the buyer's library on the
-- order itself. A library with its own buyer identity can preserve that order
-- without trusting an older broad customer binding.
CREATE VIEW IF NOT EXISTS invoice_authenticated_buyer AS
SELECT i.id AS invoice_id, i.account_id, c.user_id
FROM invoices i
JOIN customers c ON c.account_id = i.account_id AND c.id = i.customer_id
JOIN accounts library ON library.id = i.customer_library_account_id
  AND (library.owner_user_id = c.user_id OR library.personal_inventory_user_id = c.user_id)
WHERE EXISTS (
  SELECT 1 FROM inquiries q WHERE q.account_id = i.account_id
    AND (q.id = i.source_inquiry_id OR q.converted_invoice_id = i.id)
);

-- The former save logged either a new binding on a previously unlinked
-- customer or a new customer assignment on a previously unassigned invoice.
-- Treat separately verified links and checkout evidence as independent.
CREATE VIEW IF NOT EXISTS pay_invoice_legacy_attributions AS
SELECT p.sequence, 'legacy-' || p.id AS id, p.account_id, p.invoice_id,
       c.id AS customer_id, c.user_id, json_extract(p.details, '$.linked') AS linked
FROM pay_invoice_audit_events p
JOIN customers c ON c.account_id = p.account_id AND c.id = json_extract(p.details, '$.customer_id')
                AND c.user_id = p.actor_id
WHERE p.action = 'pay_invoice.kept' AND json_extract(p.details, '$.keep_id') IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM pay_invoice_audit_events r
    WHERE r.account_id = p.account_id AND r.invoice_id = p.invoice_id AND r.sequence > p.sequence
      AND r.action = 'pay_invoice.released' AND json_extract(r.details, '$.keep_id') IS NULL
      AND json_extract(r.details, '$.released_user_id') = p.actor_id
      AND json_extract(r.details, '$.linked') = json_extract(p.details, '$.linked')
  )
  AND (
    (json_extract(p.details, '$.linked') = 'customer'
      AND COALESCE(datetime(c.user_linked_at) >= datetime(p.created_at), 0) = 0)
    OR (json_extract(p.details, '$.linked') = 'invoice' AND EXISTS (
      SELECT 1 FROM invoices i WHERE i.id = p.invoice_id AND i.account_id = p.account_id AND i.customer_id = c.id
        AND NOT EXISTS (
          SELECT 1 FROM invoice_authenticated_buyer buyer WHERE buyer.account_id = i.account_id AND buyer.invoice_id = i.id
        )
    ))
  );

CREATE VIEW IF NOT EXISTS linked_customer_accounts AS
SELECT c.id, c.account_id, c.user_id, c.name, c.created_at
FROM customers c WHERE c.user_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM pay_invoice_legacy_attributions a
  WHERE a.linked = 'customer' AND a.account_id = c.account_id AND a.customer_id = c.id
);

-- Store contact fields stay on the shop record. The former unnamed save could
-- assign even an independently linked customer record, so exclude the entire
-- derived buyer association on that invoice until the shop changes its customer.
CREATE VIEW IF NOT EXISTS invoice_buyer_identity AS
SELECT i.id AS invoice_id, i.account_id, COALESCE(linked.user_id, buyer.user_id) AS user_id, c.email
FROM invoices i
JOIN customers c ON c.account_id = i.account_id AND c.id = i.customer_id
LEFT JOIN linked_customer_accounts linked ON linked.account_id = c.account_id AND linked.id = c.id
LEFT JOIN invoice_authenticated_buyer buyer ON buyer.account_id = i.account_id AND buyer.invoice_id = i.id
WHERE NOT EXISTS (
  SELECT 1 FROM pay_invoice_legacy_attributions a
  WHERE a.linked = 'invoice' AND a.account_id = i.account_id AND a.invoice_id = i.id
);

CREATE VIEW IF NOT EXISTS invoice_keep_grants AS
SELECT id, account_id, invoice_id, user_id FROM pay_invoice_keeps
UNION ALL
SELECT a.id, a.account_id, a.invoice_id, a.user_id
FROM pay_invoice_legacy_attributions a
JOIN invoices i ON i.id = a.invoice_id AND i.account_id = a.account_id AND i.customer_id = a.customer_id
WHERE NOT EXISTS (SELECT 1 FROM pay_invoice_keeps k WHERE k.account_id = a.account_id AND k.invoice_id = a.invoice_id)
  AND NOT EXISTS (
    SELECT 1 FROM pay_invoice_audit_events newer
    WHERE newer.account_id = a.account_id AND newer.invoice_id = a.invoice_id AND newer.sequence > a.sequence
      AND newer.action = 'pay_invoice.kept' AND json_extract(newer.details, '$.linked') IN ('customer', 'invoice')
  )
  AND NOT EXISTS (
    SELECT 1 FROM pay_invoice_audit_events r
    WHERE r.account_id = a.account_id AND r.invoice_id = a.invoice_id AND r.action = 'pay_invoice.released'
      AND json_extract(r.details, '$.keep_id') = a.id
  );

-- Email about tea: the person's answers and when they gave them (migration 0161).
ALTER TABLE users ADD COLUMN email_updates_consent INTEGER CHECK (email_updates_consent IN (0, 1));
ALTER TABLE users ADD COLUMN email_updates_consent_at TEXT;
CREATE TABLE IF NOT EXISTS user_email_hosts (
  user_id      TEXT NOT NULL,
  host_user_id TEXT NOT NULL,
  allowed      INTEGER NOT NULL CHECK (allowed IN (0, 1)),
  decided_at   TEXT NOT NULL,
  PRIMARY KEY (user_id, host_user_id)
);
CREATE INDEX IF NOT EXISTS idx_user_email_hosts_host ON user_email_hosts (host_user_id, allowed);
CREATE TABLE IF NOT EXISTS email_consent_log (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL,
  host_user_id    TEXT,
  consent         INTEGER NOT NULL CHECK (consent IN (0, 1)),
  source          TEXT NOT NULL CHECK (source IN ('signup', 'signup-google', 'signup-code', 'account')),
  wording_version TEXT NOT NULL,
  created_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_consent_log_user ON email_consent_log (user_id, created_at);
-- 0162_link_signals.sql
CREATE TABLE IF NOT EXISTS link_signals (
  id             TEXT PRIMARY KEY,
  account_id     TEXT NOT NULL,
  link_kind      TEXT NOT NULL CHECK (link_kind IN ('invoice', 'collection')),
  invoice_id     TEXT,
  publication_id TEXT,
  signal         TEXT NOT NULL CHECK (signal IN ('opened', 'tea_opened')),
  product_id     TEXT,
  viewer_user_id TEXT,
  visitor_key    TEXT NOT NULL,
  by_sender      INTEGER NOT NULL DEFAULT 0 CHECK (by_sender IN (0, 1)),
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((link_kind = 'invoice' AND invoice_id IS NOT NULL) OR (link_kind = 'collection' AND publication_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_link_signals_invoice ON link_signals(invoice_id, created_at) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_link_signals_publication ON link_signals(publication_id, created_at) WHERE publication_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_link_signals_account ON link_signals(account_id, created_at);

-- 0163_stock_places.sql
CREATE TABLE IF NOT EXISTS stock_places (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL,
  name        TEXT NOT NULL,
  position    INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  -- Where the place is (migration 0194): a region from shared/shipRegions.ts.
  region      TEXT
);
CREATE INDEX IF NOT EXISTS idx_stock_places_account ON stock_places(account_id, position);
CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_places_account_name
  ON stock_places(account_id, lower(name)) WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS product_stock_places (
  account_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  place_id   TEXT NOT NULL REFERENCES stock_places(id) ON DELETE CASCADE,
  amount     REAL NOT NULL CHECK (amount >= 0),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (product_id, place_id)
);
CREATE INDEX IF NOT EXISTS idx_product_stock_places_account ON product_stock_places(account_id, product_id);

CREATE TABLE IF NOT EXISTS stock_place_moves (
  id            TEXT PRIMARY KEY,
  account_id    TEXT NOT NULL,
  product_id    TEXT NOT NULL,
  from_place_id TEXT,
  to_place_id   TEXT,
  amount        REAL NOT NULL,
  ledger_id     TEXT,
  note          TEXT,
  user_email    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_stock_place_moves_product ON stock_place_moves(account_id, product_id, created_at);

-- Pour action receipts (migration 0168).
-- Schema only. Older servings keep a NULL pour_action_id and can still be taken back.
-- A receipt survives a take back, including when a later serving reuses a planned row.
CREATE TABLE IF NOT EXISTS pour_actions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  request_key TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  event_id TEXT NOT NULL,
  menu_id TEXT NOT NULL,
  stock_account_id TEXT,
  UNIQUE (account_id, actor_id, scope, request_key)
);

ALTER TABLE event_tea_menu ADD COLUMN pour_action_id TEXT;

-- 0177: how a gathering runs (worker/src/gatheringTiming.ts).
ALTER TABLE events ADD COLUMN timing_kind TEXT CHECK (timing_kind IN ('timetable', 'free_flow'));
ALTER TABLE events ADD COLUMN pourers_by TEXT;

-- 0178: the pour invite (worker/src/gatheringPourers.ts).
CREATE TABLE IF NOT EXISTS gathering_pourers (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  event_account_id TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  invited_by_user_id TEXT NOT NULL,
  invited_name TEXT,
  user_id TEXT,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'yes', 'no', 'withdrawn')),
  arrive_from TEXT,
  arrive_until TEXT,
  needs TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  answered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_gathering_pourers_event ON gathering_pourers(event_id, event_account_id);
CREATE INDEX IF NOT EXISTS idx_gathering_pourers_user ON gathering_pourers(user_id);

-- 0179: the teas a pourer brings (worker/src/gatheringPourers.ts).
CREATE TABLE IF NOT EXISTS gathering_pourer_teas (
  id TEXT PRIMARY KEY,
  pourer_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  cellar_item_id TEXT,
  name TEXT NOT NULL,
  offered INTEGER NOT NULL DEFAULT 0 CHECK (offered IN (0, 1)),
  price_amount REAL,
  price_currency TEXT,
  price_grams REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_gathering_pourer_teas_pourer ON gathering_pourer_teas(pourer_id);
CREATE INDEX IF NOT EXISTS idx_gathering_pourer_teas_event ON gathering_pourer_teas(event_id);
ALTER TABLE gathering_pourers ADD COLUMN whatsapp TEXT;

-- 0181: a Curate tea's plant and place follow it to its shop record.
CREATE TRIGGER IF NOT EXISTS curate_plant_place_to_product
AFTER UPDATE OF plant_kind, plant_kind_source, plant_age_years, plant_age_source, place_mountain, place_mountain_source ON tea_compass_entries
BEGIN
  UPDATE products SET
    plant_kind = NEW.plant_kind, plant_kind_source = NEW.plant_kind_source,
    plant_age_years = NEW.plant_age_years, plant_age_source = NEW.plant_age_source,
    place_mountain = NEW.place_mountain, place_mountain_source = NEW.place_mountain_source
  WHERE account_id = NEW.account_id AND (source_compass_entry_id = NEW.id OR id = NEW.draft_product_id);
END;

-- 0186: a Curate tea's vendor follows it to its shop record.
CREATE TRIGGER IF NOT EXISTS curate_vendor_to_product
AFTER UPDATE OF vendor_id, linked_customer_id ON tea_compass_entries
WHEN COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, ''))
     IS NOT COALESCE(NULLIF(OLD.linked_customer_id, ''), NULLIF(OLD.vendor_id, ''))
BEGIN
  UPDATE products SET
    updated_at = datetime('now'),
    vendor_id = COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')),
    vendor = COALESCE((SELECT c.name FROM customers c WHERE c.id = COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) AND c.account_id = NEW.account_id), vendor)
  WHERE account_id = NEW.account_id
    AND (source_compass_entry_id = NEW.id OR id = NEW.draft_product_id)
    AND (vendor_id IS NULL OR vendor_id = '' OR vendor_id = COALESCE(NULLIF(OLD.linked_customer_id, ''), NULLIF(OLD.vendor_id, '')));
END;

-- Transit inbox for Adrian's shares, and the trace of AR Create hand-overs (migration 0190, worker/src/keptInbox.ts).
CREATE TABLE IF NOT EXISTS kept_inbox (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('words', 'chat', 'photo', 'film', 'link')),
  words TEXT,
  media_url TEXT,
  about_json TEXT NOT NULL DEFAULT '[]',
  said_where TEXT,
  said_at TEXT,
  kept_by_token TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  taken_at TEXT,
  ar_source_id TEXT,
  ar_source_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_kept_inbox_waiting ON kept_inbox(user_id, taken_at, created_at);

CREATE TABLE IF NOT EXISTS ar_handoffs (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  teajia_kind TEXT NOT NULL,
  teajia_id TEXT NOT NULL,
  ar_source_id TEXT NOT NULL,
  ar_source_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ar_handoffs_teajia ON ar_handoffs(teajia_kind, teajia_id);
CREATE INDEX IF NOT EXISTS idx_ar_handoffs_source ON ar_handoffs(ar_source_id);

-- Migration 0191: what the owner fills in on the logistics map (not rates).
CREATE TABLE IF NOT EXISTS logistics_map_fills (
  account_id TEXT NOT NULL,
  fill_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, fill_key)
);
-- A film a member photograph carries: a YouTube id or a file beside it (migration 0192, worker/src/familyPhotoStore.ts).
ALTER TABLE member_photographs ADD COLUMN film_youtube_id TEXT;
ALTER TABLE member_photographs ADD COLUMN film_key TEXT;

-- 0193: "Write it now" requests for a tea's About this tea (Tea Wisdom entry).
CREATE TABLE IF NOT EXISTS wisdom_entry_requests (
  account_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  requested_by TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  list_when_ready INTEGER NOT NULL DEFAULT 1,
  done_at TEXT,
  PRIMARY KEY (account_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_wisdom_entry_requests_open ON wisdom_entry_requests(account_id, done_at);

-- 0196_seat_asked_again.sql: a guest a person declined asks that host once more.
ALTER TABLE event_attendees ADD COLUMN asked_again_at TEXT;
ALTER TABLE event_attendees ADD COLUMN asked_again_note TEXT;

-- 0197_table_moved.sql: a table's day or hour changed, and who has been told.
ALTER TABLE events ADD COLUMN moved_at TEXT;
ALTER TABLE event_attendees ADD COLUMN move_seen_at TEXT;
ALTER TABLE event_attendees ADD COLUMN move_told_at TEXT;

-- 0198_wisdom_rewrites.sql: a tea already written, on the writing list to be written again.
ALTER TABLE wisdom_entry_requests ADD COLUMN rewrite INTEGER NOT NULL DEFAULT 0;

-- 0200_your_words.sql: what each person highlighted in their own words about teas.
CREATE TABLE IF NOT EXISTS word_highlights (
  account_id TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  piece_id   TEXT NOT NULL,
  marks      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, user_id, piece_id)
);

-- 0203_record_questions.sql: small questions about a shop's records, for its owner to answer on Your Table.
CREATE TABLE IF NOT EXISTS record_questions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  product_id TEXT,
  about TEXT NOT NULL,
  question TEXT NOT NULL,
  why TEXT,
  options TEXT NOT NULL DEFAULT '[]',
  when_answered TEXT,
  asked_at TEXT NOT NULL DEFAULT (datetime('now')),
  answer TEXT,
  answered_by TEXT,
  answered_at TEXT,
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_record_questions_open ON record_questions(account_id, closed_at, answered_at);

-- 0204_buyer_words.sql: what a buyer found in a tea, written on their invoice's link for the shop alone.
CREATE TABLE IF NOT EXISTS buyer_words (
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  tea        TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  words      TEXT NOT NULL,
  said_at    TEXT NOT NULL,
  seen_at    TEXT,
  PRIMARY KEY (invoice_id, tea)
);
CREATE INDEX IF NOT EXISTS idx_buyer_words_unseen ON buyer_words(account_id) WHERE seen_at IS NULL;

-- 0206_table_posts.sql: the host put the evening on the Tea table.
ALTER TABLE events ADD COLUMN recap_posted_at TEXT;

-- 0207_first_name_shown.sql: whether a shop sees this person's first name; NULL reads as no.
ALTER TABLE users ADD COLUMN first_name_shown INTEGER CHECK (first_name_shown IN (0, 1));
ALTER TABLE users ADD COLUMN first_name_shown_at TEXT;

-- 0208_client_proposals.sql: a proposal for one client's tea space, read by its private link.
CREATE TABLE IF NOT EXISTS client_proposals (
  id                 TEXT PRIMARY KEY,
  account_id         TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  client_name        TEXT NOT NULL,
  title              TEXT NOT NULL,
  body_json          TEXT NOT NULL,
  version            INTEGER NOT NULL DEFAULT 1,
  link_token         TEXT UNIQUE,
  shared_at          TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_client_proposals_account ON client_proposals(account_id, updated_at);

-- Migration 0213: people who sell their own teas through Teajia (worker/src/sellers/).
-- own payment and shipping. A seller is a Tea Master
-- account, so their teas are products under their own account_id and never
-- enter another shop's stock, costs or invoices. These tables hold what is
-- different about them: the shop they already run, and what sold through here.
-- worker/src/sellers/ is the only code that writes them.
CREATE TABLE IF NOT EXISTS sellers (
  account_id           TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  -- The seller's one private address: where they set up, then where both people read what sold.
  link_token           TEXT NOT NULL UNIQUE,
  provider             TEXT NOT NULL DEFAULT 'shopify' CHECK (provider IN ('shopify')),
  -- The address teas are read from and carts are made at, host only. NULL until the seller gives it.
  shop_host            TEXT UNIQUE,
  shop_name            TEXT,
  checkout_host        TEXT,
  currency             TEXT,
  ships_to             TEXT NOT NULL DEFAULT '[]',
  -- Where the owner sells their teas for now, when that is less than everywhere the shop ships. NULL is no limit.
  ships_only_to        TEXT,
  -- A shop never says where it sends from, so the seller does. A country code.
  ships_from           TEXT CHECK (ships_from IS NULL OR length(ships_from) = 2),
  shipping_policy_url  TEXT,
  paused               INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1)),
  -- What was in the shop and is not a tea, so the seller can say if one is.
  left_out             TEXT NOT NULL DEFAULT '[]',
  -- A share of the tea price. The owner offers it; only what the seller agreed is ever owed.
  rate_offered         REAL CHECK (rate_offered IS NULL OR (rate_offered >= 0 AND rate_offered <= 100)),
  rate_agreed          REAL CHECK (rate_agreed IS NULL OR (rate_agreed >= 0 AND rate_agreed <= 100)),
  agreed_at            TEXT,
  webhook_key          TEXT NOT NULL UNIQUE,
  webhook_secret_encrypted TEXT,
  last_heard_at        TEXT,
  last_synced_at       TEXT,
  last_sync_error      TEXT,
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

-- A seller's own word before teajia.com. It forwards to their page here.
CREATE TABLE IF NOT EXISTS seller_addresses (
  word              TEXT PRIMARY KEY,
  account_id        TEXT NOT NULL REFERENCES sellers(account_id) ON DELETE CASCADE
);

-- One tea in the seller's shop and the product it is here. The seller picks it
-- and the owner approves it; it shows only with both, and with nothing missing.
CREATE TABLE IF NOT EXISTS seller_teas (
  product_id        TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  account_id        TEXT NOT NULL REFERENCES sellers(account_id) ON DELETE CASCADE,
  outside_id        TEXT NOT NULL,
  picked            INTEGER NOT NULL DEFAULT 0 CHECK (picked IN (0, 1)),
  approved          INTEGER NOT NULL DEFAULT 0 CHECK (approved IN (0, 1)),
  gap               TEXT CHECK (gap IS NULL OR gap IN ('weight','gone')),
  -- What a whole cake or brick weighs, said by the seller when the shop does not.
  whole_grams       REAL CHECK (whole_grams IS NULL OR whole_grams > 0),
  -- The seller's own title and words as they arrived. The page's words are edited; these never are.
  original_name     TEXT NOT NULL,
  original_words    TEXT NOT NULL DEFAULT '',
  -- Photographs in the seller's shop still to be copied into Teajia's own storage, the lead first.
  photos_waiting    TEXT NOT NULL DEFAULT '[]',
  photos_missed     INTEGER NOT NULL DEFAULT 0,
  UNIQUE (account_id, outside_id)
);

CREATE INDEX IF NOT EXISTS idx_seller_teas_photos ON seller_teas(account_id) WHERE photos_waiting <> '[]';

CREATE TABLE IF NOT EXISTS seller_packs (
  outside_id        TEXT NOT NULL,
  account_id        TEXT NOT NULL REFERENCES sellers(account_id) ON DELETE CASCADE,
  product_id        TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label             TEXT NOT NULL,
  grams             REAL CHECK (grams IS NULL OR grams > 0),
  price_amount      REAL NOT NULL CHECK (price_amount >= 0),
  price_currency    TEXT NOT NULL,
  available         INTEGER NOT NULL DEFAULT 0 CHECK (available IN (0, 1)),
  position          INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, outside_id)
);
CREATE INDEX IF NOT EXISTS idx_seller_packs_product ON seller_packs(product_id, position);

-- A cart handed to a seller's checkout. Its id travels with the order, which is
-- how a sale is known to have come through Teajia.
CREATE TABLE IF NOT EXISTS seller_handoffs (
  id                TEXT PRIMARY KEY,
  account_id        TEXT NOT NULL REFERENCES sellers(account_id) ON DELETE CASCADE,
  user_id           TEXT REFERENCES users(id) ON DELETE SET NULL,
  -- 1 only when the signed-in buyer asked for these teas in their Tea Chest.
  keep_in_chest     INTEGER NOT NULL DEFAULT 0 CHECK (keep_in_chest IN (0, 1)),
  lines_json        TEXT NOT NULL,
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_seller_handoffs_account ON seller_handoffs(account_id, created_at);

-- A paid order that came through Teajia. Never who bought it: no name, email,
-- address or phone is read from the shop's message or kept.
CREATE TABLE IF NOT EXISTS seller_sales (
  id                TEXT PRIMARY KEY,
  account_id        TEXT NOT NULL REFERENCES sellers(account_id) ON DELETE CASCADE,
  handoff_id        TEXT NOT NULL UNIQUE REFERENCES seller_handoffs(id),
  outside_order_id  TEXT NOT NULL,
  order_number      TEXT NOT NULL,
  ordered_at        TEXT NOT NULL,
  currency          TEXT NOT NULL,
  -- The teas after discounts, without tax or shipping: what the rate is a share of.
  tea_total         REAL NOT NULL CHECK (tea_total >= 0),
  -- The same teas as the shop counts them, tax included where its prices include it.
  shop_total        REAL NOT NULL CHECK (shop_total >= 0),
  rate_percent      REAL NOT NULL,
  lines_json        TEXT NOT NULL,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (account_id, outside_order_id)
);
CREATE INDEX IF NOT EXISTS idx_seller_sales_account ON seller_sales(account_id, ordered_at);

CREATE TABLE IF NOT EXISTS seller_refunds (
  account_id        TEXT NOT NULL REFERENCES sellers(account_id) ON DELETE CASCADE,
  outside_refund_id TEXT NOT NULL,
  sale_id           TEXT NOT NULL REFERENCES seller_sales(id) ON DELETE CASCADE,
  tea_total         REAL NOT NULL CHECK (tea_total >= 0),
  refunded_at       TEXT NOT NULL,
  PRIMARY KEY (account_id, outside_refund_id)
);
CREATE INDEX IF NOT EXISTS idx_seller_refunds_sale ON seller_refunds(sale_id);

-- What was owed when a month closed, on the one invoice made for it.
CREATE TABLE IF NOT EXISTS seller_months (
  account_id        TEXT NOT NULL REFERENCES sellers(account_id) ON DELETE CASCADE,
  month             TEXT NOT NULL,
  currency          TEXT NOT NULL,
  owed              REAL NOT NULL,
  invoice_id        TEXT NOT NULL REFERENCES invoices(id),
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, month)
);
