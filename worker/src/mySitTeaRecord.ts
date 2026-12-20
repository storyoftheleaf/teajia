import { approvedSeatSourceSql, attendeeIdentitySql } from './seatRequest';

export interface SitTeaNote {
  impression: string | null;
  is_favorite: number | null;
  tea_name: string | null;
  type: string | null;
  origin_region: string | null;
  event_title: string;
  event_date: string;
}

export function summarizeSitTeaNotes(notes: SitTeaNote[]) {
  const teaTypeMap: Record<string, number> = Object.create(null);
  const regionMap: Record<string, number> = Object.create(null);
  const favorites: string[] = [];
  const impressions: { text: string; teaName: string; eventTitle: string; date: string }[] = [];
  for (const note of notes) {
    if (note.type) teaTypeMap[note.type] = (teaTypeMap[note.type] ?? 0) + 1;
    if (note.origin_region) regionMap[note.origin_region] = (regionMap[note.origin_region] ?? 0) + 1;
    const teaName = note.tea_name || 'Unknown tea';
    if (note.is_favorite) favorites.push(teaName);
    if (note.impression) impressions.push({
      text: note.impression, teaName, eventTitle: note.event_title, date: note.event_date,
    });
  }
  return { teaTypeMap, regionMap, favorites, impressions };
}

export async function readMySitTeaRecord(db: D1Database, userId: string) {
  const notes = await db.prepare(
    `SELECT n.impression, n.is_favorite,
            COALESCE(m.custom_name, p.given_name, p.product_name) AS tea_name, p.type, p.origin_region,
            e.title AS event_title, e.event_date
       FROM event_attendees a
       JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
       JOIN event_tasting_notes n ON n.attendee_id = a.id AND n.event_id = e.id
         AND (n.account_id = a.account_id OR n.account_id IS NULL)
       LEFT JOIN event_tea_menu m ON m.id = n.tea_menu_id AND m.event_id = e.id
         AND (m.account_id = e.account_id OR m.account_id IS NULL)
       LEFT JOIN products p ON p.id = m.product_id AND p.account_id = e.account_id
      WHERE a.status = 'confirmed' AND a.attended = 1
        AND (e.lifecycle_status NOT IN ('cancelled', 'draft') OR (
          e.lifecycle_status = 'draft' AND e.status IN ('active', 'closed', 'archived') AND date(e.event_date) < date('now')
        ))
        AND ${approvedSeatSourceSql('e', 'a')}
        AND (${attendeeIdentitySql('a')} OR (
          a.user_id IS NULL AND NULLIF(trim(a.email), '') IS NULL AND EXISTS (
            SELECT 1 FROM linked_customer_accounts customer
            WHERE customer.id = a.customer_id AND customer.account_id = a.account_id AND customer.user_id = ?
          )
        ))
      ORDER BY e.event_date DESC, n.created_at DESC, n.id`,
  ).bind(userId, userId, userId).all<SitTeaNote>();
  return summarizeSitTeaNotes(notes.results);
}
