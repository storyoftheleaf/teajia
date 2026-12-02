-- Schema only. A guest who has asked for a seat may ask the host to pour a
-- tea (Adrian, 2026-12-02: "a button where the guest requests a tea, and if
-- there's time and space we can accept the tea from the requests").
-- An accepted request becomes an ordinary row of event_tea_menu; this table
-- keeps who asked and the host's answer. No existing row is touched.
CREATE TABLE IF NOT EXISTS event_tea_requests (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  attendee_id TEXT NOT NULL,
  product_id TEXT,
  tea_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'asked' CHECK (status IN ('asked', 'accepted', 'declined', 'withdrawn')),
  tea_menu_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  answered_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_event_tea_requests_event ON event_tea_requests(account_id, event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_tea_requests_attendee ON event_tea_requests(attendee_id);
