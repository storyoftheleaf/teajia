-- Whether a shop sees a person's first name beside what they do with its teas
-- (Adrian, 2026-12-25). Schema only: no existing row is read or changed.
--
-- users.first_name_shown     1 their first name, 0 "someone", NULL never asked,
--                            which reads as "someone".
-- users.first_name_shown_at  when they said so.
ALTER TABLE users ADD COLUMN first_name_shown INTEGER CHECK (first_name_shown IN (0, 1));
ALTER TABLE users ADD COLUMN first_name_shown_at TEXT;
