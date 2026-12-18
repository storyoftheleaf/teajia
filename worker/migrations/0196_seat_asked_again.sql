-- Schema only. A guest a private host declined may say once "I really should
-- be there" (Adrian, 2026-12-16: "it reaches out to the host directly ... you
-- could be a close friend"). The seat goes back to waiting for that host's
-- answer; these two say that it was asked again, and the guest's own line.
-- NULL on every existing seat: never asked again.
ALTER TABLE event_attendees ADD COLUMN asked_again_at TEXT;
ALTER TABLE event_attendees ADD COLUMN asked_again_note TEXT;
