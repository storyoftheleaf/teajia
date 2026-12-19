-- Schema only. What the owner fills in on the logistics map (Purchases > Map):
-- days, carrier, mode, challenges and origin on a route, a forwarder's hub
-- address, what each border's paperwork needs, answers to a lane's open
-- question, the waiting parcel's forwarder and tracking. Until now these lived
-- only in one browser (Adrian, 2026-12-16: give them real fields in the shop).
-- Rates are not kept here: prices change only in Shipping rates.
-- One new table; no existing row is read or changed.
CREATE TABLE IF NOT EXISTS logistics_map_fills (
  account_id TEXT NOT NULL,
  fill_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, fill_key)
);
