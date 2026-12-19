// Other people's photographs of one tea, for its Tea details sheet (Adrian,
// 2026-12-15: "I need to be able to promote other people's images onto it").
// A guest's photograph counts when it is already public on a sit's recap (the
// host included it, the guest agreed, nobody withdrew it) and it names the tea:
// the tea it was taken with, or a tea tag. A sit's teas are menu ids, so each
// sit's menu is read once to find which shop tea each one is. The owner sees
// them and picks; nothing is copied until he does.
import { readSessionServedTeas } from './sessionServedTeas';
import { publishedSitRecap } from './publicSitConnections';

export type TeaPhotoFromOthers = { id: string; src: string; alt: string; by: string; sit: string; words: string | null; at: string };

type Row = {
  id: string; account_id: string; event_id: string; slug: string; title: string | null;
  alt_text: string; words: string | null; credit: string; tea_id: string | null; offered_at: string;
};

/** The most photographs read before matching; the newest first. */
const READ_AT_MOST = 400;

export async function teaPhotosFromOthers(db: D1Database, accountId: string, productId: string, limit = 48): Promise<TeaPhotoFromOthers[]> {
  const { results } = await db.prepare(
    `SELECT perm.id, perm.account_id, perm.event_id, e.slug, e.title, g.alt_text, g.words, perm.credit, p.tea_id, g.offered_at
     FROM session_guest_book_photos g
     JOIN private_kept_setup_photos p
       ON p.account_id = g.account_id AND p.user_id = g.user_id AND p.event_id = g.event_id AND p.id = g.photo_id
     JOIN event_attendees a ON a.id = g.attendee_id AND a.account_id = g.account_id AND a.event_id = g.event_id
       AND a.user_id = g.user_id AND a.status = 'confirmed' AND a.attended = 1
     JOIN sit_photo_public_permissions perm ON perm.account_id = p.account_id AND perm.user_id = p.user_id
       AND perm.event_id = p.event_id AND perm.photo_id = p.id AND perm.audience = 'public_recap' AND perm.revoked_at IS NULL
     JOIN events e ON e.id = g.event_id AND e.account_id = g.account_id
     WHERE g.account_id = ? AND g.status = 'included' AND g.revoked_at IS NULL AND e.slug IS NOT NULL
       AND e.id IN (SELECT e.id FROM events e JOIN accounts a ON a.id = e.account_id WHERE ${publishedSitRecap})
       AND (p.tea_id IS NOT NULL OR EXISTS (SELECT 1 FROM sit_photo_tags t WHERE t.permission_id = perm.id AND t.kind = 'tea'))
     ORDER BY g.offered_at DESC, perm.id
     LIMIT ${READ_AT_MOST}`,
  ).bind(accountId).all<Row>();
  const rows = results ?? [];
  if (rows.length === 0) return [];
  const tagged = new Map<string, string[]>();
  const ids = rows.map(row => row.id);
  for (let start = 0; start < ids.length; start += 90) {
    const chunk = ids.slice(start, start + 90);
    const { results: tags } = await db.prepare(
      `SELECT permission_id, ref FROM sit_photo_tags WHERE kind = 'tea' AND permission_id IN (${chunk.map(() => '?').join(',')})`,
    ).bind(...chunk).all<{ permission_id: string; ref: string }>();
    for (const tag of tags ?? []) tagged.set(tag.permission_id, [...(tagged.get(tag.permission_id) ?? []), tag.ref]);
  }
  // Each sit's menu, once: which menu ids are this shop tea.
  const menus = new Map<string, Set<string>>();
  const ofTea = async (row: Row) => {
    const key = `${row.account_id}\u0000${row.event_id}`;
    let mine = menus.get(key);
    if (!mine) {
      const served = await readSessionServedTeas(db, row.account_id, row.event_id);
      mine = new Set((served.results ?? []).filter(tea => tea.product_id === productId || tea.ask_product_id === productId).map(tea => String(tea.id)));
      menus.set(key, mine);
    }
    return mine;
  };
  const found: TeaPhotoFromOthers[] = [];
  for (const row of rows) {
    const mine = await ofTea(row);
    if (mine.size === 0) continue;
    const names = [row.tea_id, ...(tagged.get(row.id) ?? [])].filter((id): id is string => !!id);
    if (!names.some(id => mine.has(id))) continue;
    found.push({
      id: row.id,
      src: `/api/public/sit-recaps/${encodeURIComponent(row.slug)}/photos/${encodeURIComponent(row.id)}`,
      alt: row.alt_text, by: row.credit.trim(), sit: (row.title ?? '').trim(), words: row.words, at: row.offered_at,
    });
    if (found.length >= limit) break;
  }
  return found;
}
