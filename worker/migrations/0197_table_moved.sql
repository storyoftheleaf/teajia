-- Schema only. A host may change a table's day and hour on its own page; every
-- guest holding a seat is then told (Adrian, 2026-12-16: "It should notify
-- everyone if you do change the time").
--   events.moved_at            when the day or hour last changed; NULL: never.
--   event_attendees.move_seen_at  the guest looked at the change in Your Table.
--   event_attendees.move_told_at  the change was emailed to a guest with no account.
-- NULL on every existing row: nothing has moved, nobody is told anything.
ALTER TABLE events ADD COLUMN moved_at TEXT;
ALTER TABLE event_attendees ADD COLUMN move_seen_at TEXT;
ALTER TABLE event_attendees ADD COLUMN move_told_at TEXT;
