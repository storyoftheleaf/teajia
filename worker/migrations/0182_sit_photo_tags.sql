-- Schema only. A guest who sat at a table adds a photograph to its Tea table
-- piece and says what is in it (Adrian, 2026-12-15): the tea, the tea space,
-- and the people who were there. It shows at once, and so does a tagged
-- person's first name (his answer, 10:00 UTC). One row per thing named on one
-- public photograph; the photograph's own public permission owns it, so a
-- withdrawn or deleted photograph takes its tags with it. `ref` is a tea on
-- the sit's menu, the sit's tea space, or a confirmed guest's seat, checked
-- by worker/src/sitTablePhotos.ts. The guest's one line of words goes on the
-- photograph's offer. No existing row is read or changed.
CREATE TABLE IF NOT EXISTS sit_photo_tags (
  account_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  permission_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('tea', 'space', 'person')),
  ref TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (permission_id, kind, ref),
  FOREIGN KEY (account_id, event_id, permission_id)
    REFERENCES sit_photo_public_permissions(account_id, event_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sit_photo_tags_event ON sit_photo_tags(account_id, event_id);
ALTER TABLE session_guest_book_photos ADD COLUMN words TEXT CHECK (words IS NULL OR length(words) <= 140);
