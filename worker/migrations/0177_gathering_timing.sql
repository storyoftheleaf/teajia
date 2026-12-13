-- Schema only. How a gathering runs (Adrian, 2026-12-13): to a timetable or
-- in free flow, and when those pouring arrive by. The close is the existing
-- event_end_date; a timetable's moments live in the existing session_flow.
-- Adds nullable columns; no existing row is read or changed.
ALTER TABLE events ADD COLUMN timing_kind TEXT CHECK (timing_kind IN ('timetable', 'free_flow'));
ALTER TABLE events ADD COLUMN pourers_by TEXT;
