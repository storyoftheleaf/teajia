-- Schema only. A member's photograph of a tea may carry a film (Adrian,
-- 2026-12-16: the content machine shows films on tea pages and the Tea Table).
-- The photograph stays the film's still, so every rule of a photograph holds:
-- seen by its author first, offered to the shop, placed, made the lead, passed
-- or hidden in the shop's offered photographs. A film is either a YouTube video
-- id, played from youtube-nocookie.com, or a file kept beside the photograph in
-- the media bucket. Two new nullable columns; no existing row is read or changed.
ALTER TABLE member_photographs ADD COLUMN film_youtube_id TEXT;
ALTER TABLE member_photographs ADD COLUMN film_key TEXT;
