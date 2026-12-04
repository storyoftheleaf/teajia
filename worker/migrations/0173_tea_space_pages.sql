-- Schema only. A tea space's own public page (Adrian, 2026-12-04): "This will
-- never show the location, just how beautiful the place is. A little bit
-- around the design aesthetic, the concept, and it can link to whose space it
-- is." One row per tea space (a saved_locations row with is_host_table = 1):
-- one line on its look, three short answers, and its photographs in order,
-- the first the cover. The address, map link and way in stay on the place,
-- for guests the host says yes to. No existing row is read or changed.
CREATE TABLE IF NOT EXISTS tea_space_pages (
  place_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  line TEXT,
  room TEXT,
  table_words TEXT,
  pour TEXT,
  photos TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tea_space_pages_account ON tea_space_pages(account_id);
