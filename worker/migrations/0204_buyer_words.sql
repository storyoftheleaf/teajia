-- Schema only. What a buyer found in a tea, written on their invoice's own
-- link once the parcel was sent, for the shop alone (Adrian, 2026-12-24).
-- One word per tea on an invoice; writing again replaces it, and seen_at is
-- the shop's look at it. One new table; no existing row is read or changed.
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
