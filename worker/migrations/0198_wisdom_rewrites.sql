-- Schema only. "Rewrite" on a tea's right-click menu in Stock (Adrian,
-- 2026-12-22) puts it on the same writing list "Write it now" uses. A tea that
-- already has its About this tea needs to say it is there to be written again,
-- or the list would read it as finished. 0 on every existing row: each one was
-- asked for as a first writing.
ALTER TABLE wisdom_entry_requests ADD COLUMN rewrite INTEGER NOT NULL DEFAULT 0;
