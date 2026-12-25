-- Schema only: no existing row is read or changed.
-- Words that are about a subject (tasting language) rather than one tea.
--
-- notes.subject        the subject these words belong to.
-- notes.subject_point  the short point they support, in Claude's wording, never
--                      the writer's. Shown as Claude's, and never sent as theirs.
ALTER TABLE notes ADD COLUMN subject TEXT;
ALTER TABLE notes ADD COLUMN subject_point TEXT;
