// The host hears by email when a guest asks for a seat or gives one back
// (Adrian, 2026-12-05): "Either they could set it to auto approve everyone or
// getting emailed each time." So a table that seats anyone with the link sends
// nothing; a table where the host says yes to each guest emails the host each
// time someone asks, and each time someone gives a seat back. One short email,
// the guest's name and the table, and a link to the table's own page.
// A failed email never fails the seat change.
// Since 2026-12-15 only a seat given back is sent from here: asks wait in Your
// Table and go out batched (needsYouMail.ts; Adrian: "if you have 16 slots,
// you're going to get 16 emails").
// Guard: worker/tests/host-seat-email.test.ts.

import { hostDoorSql } from './hostApproval';

export type SeatChange = 'asked' | 'waiting' | 'gave_back' | 'withdrew';
export type HostSeatChange = { eventId: string; accountId: string; attendeeId: string; change: SeatChange };
type Send = (to: string, subject: string, html: string) => Promise<boolean>;

export const escape = (text: string) => text.replace(/[&<>"']/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string));

// A typed name can carry line breaks; the subject line takes none.
const oneLine = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();

const WORDS: Record<SeatChange, (guest: string, table: string) => { subject: string; line: string }> = {
  asked: (guest, table) => ({ subject: `${guest} asks for a seat at ${table}`, line: `${guest} asks for a seat at ${table}.` }),
  waiting: (guest, table) => ({
    subject: `${guest} asks for a seat at ${table}`,
    line: `${guest} asks for a seat at ${table}. The table is full, so they wait for a seat to free.`,
  }),
  gave_back: (guest, table) => ({ subject: `${guest} gave back a seat at ${table}`, line: `${guest} gave back their seat at ${table}.` }),
  withdrew: (guest, table) => ({ subject: `${guest} no longer asks for a seat at ${table}`, line: `${guest} no longer asks for a seat at ${table}.` }),
};

/** What a guest's own give-back says to the host, from the status they held; null for one already turned away. */
export function changeOnGiveBack(status: unknown): SeatChange | null {
  if (status === 'confirmed') return 'gave_back';
  return status === 'requested' || status === 'waitlist' ? 'withdrew' : null;
}

/** The subject and body of the email for one seat change. */
export function hostSeatEmail(change: SeatChange, row: { guest: string | null; table: string | null; table_id: string }, appUrl: string) {
  const guest = oneLine(row.guest) || 'A guest';
  const table = oneLine(row.table) || 'your table';
  const words = WORDS[change](guest, table);
  const link = `${appUrl.replace(/\/$/, '')}/account/host/${encodeURIComponent(row.table_id)}`;
  const button = change === 'asked' || change === 'waiting' ? 'Say yes or no' : 'See your table';
  const html = `
    <div style="font-family:serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#2a2a2a">
      <p style="font-size:18px;margin:0 0 24px">${escape(words.line)}</p>
      <a href="${escape(link)}" style="display:inline-block;padding:12px 24px;background:#b8924e;color:#fff;text-decoration:none;border-radius:6px;font-size:14px">${button}</a>
    </div>`;
  return { subject: words.subject, html };
}

/**
 * Email the host of a hosted table about one guest's seat change. Only a
 * table in the host's own account whose door is not "anyone with the link".
 */
export async function emailHostAboutSeat(db: D1Database, send: Send, appUrl: string,
  seat: HostSeatChange, options: { anyoneHosts?: boolean } = {}) {
  try {
    const row = await db.prepare(`
      SELECT e.id AS table_id, e.title AS tbl, u.email AS host_email, ea.full_name AS guest,
             ${hostDoorSql('a', 'e', options)} AS door
        FROM events e
        JOIN accounts a ON a.id = e.account_id
        JOIN users u ON u.id = e.host_user_id
        JOIN event_attendees ea ON ea.id = ? AND ea.event_id = e.id AND ea.account_id = e.account_id
       WHERE e.id = ? AND e.account_id = ? AND e.host_user_id = a.owner_user_id AND e.door IS NOT NULL`)
      .bind(seat.attendeeId, seat.eventId, seat.accountId)
      .first<{ table_id: string; tbl: string | null; host_email: string | null; guest: string | null; door: string | null }>();
    if (!row?.host_email || row.door === 'link') return false;
    const email = hostSeatEmail(seat.change, { guest: row.guest, table: row.tbl, table_id: row.table_id }, appUrl);
    return await send(row.host_email, email.subject, email.html);
  } catch (error) {
    console.error('Host seat email not sent', error instanceof Error ? error.message : String(error));
    return false;
  }
}
