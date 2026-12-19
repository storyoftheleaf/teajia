/**
 * The one place a member's photograph of a tea is written: both sizes into the
 * media bucket, then one `member_photographs` row, with the per-tea and per-day
 * limits checked inside the insert so two photographs sent at once cannot both
 * take the last place. The phone's upload (familyRoutes.ts) and the
 * `offer_photograph` agent door (mcpTools/offerPhotograph.ts) both call it.
 */
import { FAMILY_PHOTO_TYPE, FAMILY_PHOTOS_PER_DAY, FAMILY_PHOTOS_PER_TEA } from '../../src/lib/familyContract';

export interface StoredSize { bytes: Uint8Array; width: number; height: number }

export interface MemberPhotographInput {
  accountId: string;
  productId: string;
  authorUserId: string;
  full: StoredSize;
  small: StoredSize;
  journalEntryId?: string | null;
  page?: string | null;
  /** When given, the photograph is stored with this share state ('offered' also stamps offered_at). */
  shareState?: 'private' | 'offered';
  /**
   * The film this photograph is the still of: a YouTube video id, or a film
   * file kept beside the photograph (`<id>-film.<ext>`, served by the media door).
   */
  film?: { youtubeId: string } | { bytes: Uint8Array; extension: 'mp4' | 'mov' | 'webm'; type: string } | null;
}

/** Returns the new id, or null when a limit refused it (nothing is left in the bucket). */
export async function storeMemberPhotograph(
  env: { DB: D1Database; MEDIA_BUCKET: R2Bucket },
  input: MemberPhotographInput,
): Promise<string | null> {
  const id = crypto.randomUUID();
  const base = `family-photos/${input.accountId}/${input.productId}/${id}`;
  const fullKey = `${base}-full.jpg`;
  const smallKey = `${base}-small.jpg`;
  const metadata = { customMetadata: { author_user_id: input.authorUserId }, httpMetadata: { contentType: FAMILY_PHOTO_TYPE } };
  await env.MEDIA_BUCKET.put(fullKey, input.full.bytes, metadata);
  await env.MEDIA_BUCKET.put(smallKey, input.small.bytes, metadata);
  const film = input.film ?? null;
  const youtubeId = film && 'youtubeId' in film ? film.youtubeId : null;
  const filmKey = film && 'bytes' in film ? `${base}-film.${film.extension}` : null;
  if (film && 'bytes' in film && filmKey) {
    await env.MEDIA_BUCKET.put(filmKey, film.bytes, { customMetadata: metadata.customMetadata, httpMetadata: { contentType: film.type } });
  }

  let changes = 0;
  try {
    const result = await env.DB.prepare(
      `INSERT INTO member_photographs
         (id, account_id, product_id, author_user_id, journal_entry_id, page, full_key, small_key,
          full_bytes, small_bytes, full_width, full_height, small_width, small_height, share_state, offered_at,
          film_youtube_id, film_key)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, COALESCE(?15, 'private'),
              CASE WHEN ?15 = 'offered' THEN datetime('now') END, ?18, ?19
        WHERE (SELECT COUNT(*) FROM member_photographs WHERE author_user_id = ?4 AND product_id = ?3 AND removed_by_member_at IS NULL) < ?16
          AND (SELECT COUNT(*) FROM member_photographs WHERE author_user_id = ?4 AND created_at >= datetime('now', '-1 day')) < ?17`,
    ).bind(
      id, input.accountId, input.productId, input.authorUserId, input.journalEntryId ?? null, input.page ?? null, fullKey, smallKey,
      input.full.bytes.length, input.small.bytes.length, input.full.width, input.full.height, input.small.width, input.small.height,
      input.shareState ?? null, FAMILY_PHOTOS_PER_TEA, FAMILY_PHOTOS_PER_DAY, youtubeId, filmKey,
    ).run();
    changes = Number(result.meta?.changes ?? 0);
  } finally {
    if (!changes) {
      await env.MEDIA_BUCKET.delete(fullKey);
      await env.MEDIA_BUCKET.delete(smallKey);
      if (filmKey) await env.MEDIA_BUCKET.delete(filmKey);
    }
  }
  return changes ? id : null;
}
