-- Schema only. The teas a pourer brings to a gathering (Adrian, 2026-12-15:
-- selling is "more special", a door someone opens on their own tea). Each
-- row is one tea a person who said yes to pour is bringing. Guests see it
-- after the sit; only a tea its pourer chose to offer carries a price, and
-- only that gathering's guests see it. No existing row is read or changed.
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
