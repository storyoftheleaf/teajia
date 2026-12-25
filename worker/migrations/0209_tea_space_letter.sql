-- Schema only. A space Teajia set up, told as a letter: words and photographs in
-- the order they are read, as JSON (worker/src/spaceLetter.ts).
ALTER TABLE tea_space_pages ADD COLUMN letter TEXT;
