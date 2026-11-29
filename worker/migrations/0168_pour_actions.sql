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
