-- Schema only. Many people sell their teas through Teajia, each through their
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
