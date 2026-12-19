-- Schema only. The guest's answer on the invitation to "Let this host tell me
-- about future sits" (Adrian, 2026-12-02: "collect info (opt in)").
-- NULL: not asked or not answered. 1: yes. 0: no. Existing seats stay NULL.
ALTER TABLE event_attendees ADD COLUMN future_sits_ok INTEGER;
