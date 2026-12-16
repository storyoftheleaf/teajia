// The email side of Your Table's Needs you (Adrian, 2026-12-15). His words:
// "if you have 16 slots, you're going to get 16 emails. Is this kind of off?"
// and, to the plan read back to him, "Yeah, this could work":
//
//  - the first thing that waits on someone is emailed right away (the next
//    five-minute tick);
//  - anything new within the hour after an email waits, and then goes out
//    together in one note;
//  - nothing is sent while the person sits at a table that is under way;
//  - a person who chose "never" gets none.
//
// What waits is read here for everyone at once, with the same rules
// myNeedsYou.ts reads it for one person. Each thing is remembered once per
// person (needs_you_seen), so it is told about once, and only while it still
// waits. A failed send is tried again on the next tick. The host also hears,
// half a day after a table ends, to save who came; a guest, of a photograph they are in.
import { hasApprovedSeatSourceSql } from './seatRequest';
import { escape } from './hostSeatEmail';
import { NOBODY_SAVED, TAGGED_SHOWN } from './myNeedsYou';
import { sessionInstant, sessionEndsAt } from '../../shared/sessionEnd';

type Send = (to: string, subject: string, html: string) => Promise<boolean>;

export const NEEDS_YOU_MAIL_CRON = '*/5 * * * *';
const HOUR_MS = 60 * 60 * 1000;
/** How many people one tick writes to, at most. */
const PEOPLE_PER_TICK = 25;

export type NeedKind = 'offer' | 'seat' | 'photo' | 'tea' | 'space' | 'came' | 'tagged';
export interface WaitingThing { user_id: string; key: string; kind: NeedKind; table: string }

/** Everything that waits on anyone just now, each with whose it is. */
export async function readEveryoneWaiting(db: D1Database, now: Date): Promise<WaitingThing[]> {
  const at = now.toISOString();
  const upcoming = `substr(COALESCE(e.event_end_date, e.event_date), 1, 10) >= substr(?, 1, 10)`;
  const live = `e.host_user_id IS NOT NULL AND COALESCE(e.lifecycle_status, '') NOT IN ('cancelled', 'archived')`;
  // D1 allows five terms in one compound SELECT, so offers and the rest are two reads in one batch.
  type Row = { user_id: string; key: string; kind: NeedKind; tbl: string | null };
  const [offers, rest] = await db.batch<Row>([db.prepare(
    `SELECT a.user_id, 'offer:' || a.id AS key, 'offer' AS kind, e.title AS tbl
       FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
      WHERE a.user_id IS NOT NULL AND a.status = 'waitlist' AND a.claim_expires_at IS NOT NULL
        AND datetime(a.claim_expires_at) > datetime(?) AND e.lifecycle_status = 'published'
     UNION ALL
     SELECT u.id, 'offer:' || a.id, 'offer', e.title
       FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
       JOIN users u ON u.email_verified_at IS NOT NULL AND lower(trim(u.email)) = lower(trim(a.email))
      WHERE a.user_id IS NULL AND a.status = 'waitlist' AND a.claim_expires_at IS NOT NULL
        AND datetime(a.claim_expires_at) > datetime(?) AND e.lifecycle_status = 'published'
        AND 1 = (SELECT count(*) FROM event_attendees other WHERE other.event_id = a.event_id
          AND other.account_id = a.account_id AND lower(trim(other.email)) = lower(trim(a.email))
          AND ${hasApprovedSeatSourceSql('other')})
     UNION ALL
     SELECT a.user_id, 'tagged:' || t.permission_id, 'tagged', e.title
         ${TAGGED_SHOWN}
          AND a.user_id IS NOT NULL AND pp.user_id <> a.user_id
          AND t.created_at >= datetime(?, '-60 days')
      LIMIT 1000`,
  ).bind(at, at, at), db.prepare(
    `SELECT e.host_user_id AS user_id, 'seat:' || a.id AS key, 'seat' AS kind, e.title AS tbl
       FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
      WHERE ${live} AND a.status = 'requested' AND ${upcoming}
     UNION ALL
     SELECT e.host_user_id, 'photo:' || g.id, 'photo', e.title
       FROM session_guest_book_photos g JOIN events e ON e.id = g.event_id AND e.account_id = g.account_id
      WHERE ${live} AND g.status = 'pending' AND g.revoked_at IS NULL
     UNION ALL
     SELECT e.host_user_id, 'tea:' || r.id, 'tea', e.title
       FROM event_tea_requests r JOIN events e ON e.id = r.event_id AND e.account_id = r.account_id
      WHERE ${live} AND r.status = 'asked' AND ${upcoming}
     UNION ALL
     SELECT o.personal_inventory_user_id, 'space:' || s.id, 'space', e.title
       FROM tea_space_asks s
       JOIN accounts o ON o.id = s.space_account_id
       JOIN events e ON e.id = s.event_id AND e.account_id = s.event_account_id
      WHERE o.personal_inventory_user_id IS NOT NULL AND o.owner_user_id = o.personal_inventory_user_id
        AND o.status = 'active' AND s.status = 'asked' AND e.event_date >= datetime(?, '-1 day')
     UNION ALL
     SELECT e.host_user_id, 'came:' || e.id, 'came', e.title
       FROM events e
      WHERE ${live} AND e.lifecycle_status IN ('published', 'registration_closed', 'completed')
        AND datetime(COALESCE(e.event_end_date, e.event_date)) BETWEEN datetime(?, '-30 days') AND datetime(?, '-12 hours')
        AND ${NOBODY_SAVED}
      LIMIT 2000`,
  ).bind(at, at, at, at, at)]);
  return [...(offers.results ?? []), ...(rest.results ?? [])].map(row => ({ user_id: row.user_id, key: row.key, kind: row.kind, table: (row.tbl ?? '').trim() || 'your table' }));
}

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number) => NUMBER_WORDS[n] ?? String(n);
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** One line per kind and table: "Two people ask for a seat at Sunday tea." */
function lines(things: WaitingThing[]): string[] {
  const groups = new Map<string, { kind: NeedKind; table: string; n: number }>();
  for (const thing of things) {
    const id = `${thing.kind}\u0000${thing.table}`;
    const group = groups.get(id) ?? { kind: thing.kind, table: thing.table, n: 0 };
    group.n += 1;
    groups.set(id, group);
  }
  return [...groups.values()].map(({ kind, table, n }) => {
    if (kind === 'offer') return `A seat has opened for you at ${table}. It is held for you for a little while.`;
    if (kind === 'seat') return n === 1 ? `Someone asks for a seat at ${table}.` : `${cap(count(n))} people ask for a seat at ${table}.`;
    if (kind === 'photo') return n === 1 ? `A guest offered a photograph to ${table}.` : `Guests offered ${count(n)} photographs to ${table}.`;
    if (kind === 'tea') return n === 1 ? `A guest asked for a tea at ${table}.` : `Guests asked for ${count(n)} teas at ${table}.`;
    if (kind === 'came') return `Save who came at ${table}, so your guests can open their after-sit page.`;
    if (kind === 'tagged') return n === 1 ? `You are in a photograph from ${table}.` : `You are in ${count(n)} photographs from ${table}.`;
    return n === 1 ? `A host asks to pour ${table} at your tea space.` : `${cap(count(n))} hosts ask to pour at your tea space.`;
  });
}

/** The one note: a subject from the first line, every line, and the way to Your Table. */
export function needsYouEmail(things: WaitingThing[], appUrl: string): { subject: string; html: string } {
  const said = lines(things);
  const subject = said.length === 1 ? said[0].replace(/ It is held.*$/, '').replace(/\.$/, '') : `${cap(count(said.length))} things wait for you on Teajia`;
  const link = `${appUrl.replace(/\/$/, '')}/account`;
  const html = `
    <div style="font-family:serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#2a2a2a">
      ${said.map(line => `<p style="font-size:18px;margin:0 0 14px">${escape(line)}</p>`).join('')}
      <a href="${escape(link)}" style="display:inline-block;margin-top:12px;padding:12px 24px;background:#b8924e;color:#fff;text-decoration:none;border-radius:6px;font-size:14px">Open Your Table</a>
      <p style="font-size:12px;margin:28px 0 0;color:#777">You can stop these in <a href="${escape(`${link}/settings#email-heading`)}" style="color:#777">your settings</a>.</p>
    </div>`;
  return { subject, html };
}

/** Whether the person holds a seat at, or hosts, a table under way right now. */
async function sittingNow(db: D1Database, userId: string, now: number): Promise<boolean> {
  const { results } = await db.prepare(
    `SELECT e.event_date, e.event_end_date, e.timezone FROM events e
      WHERE COALESCE(e.lifecycle_status, '') NOT IN ('cancelled', 'archived', 'draft')
        AND substr(e.event_date, 1, 10) BETWEEN date(?, '-1 day') AND date(?, '+1 day')
        AND (e.host_user_id = ? OR EXISTS (SELECT 1 FROM event_attendees a
              WHERE a.event_id = e.id AND a.account_id = e.account_id AND a.user_id = ? AND a.status = 'confirmed'))
      LIMIT 10`,
  ).bind(new Date(now).toISOString(), new Date(now).toISOString(), userId, userId)
    .all<{ event_date: string; event_end_date: string | null; timezone: string | null }>();
  return (results ?? []).some(row => {
    const start = sessionInstant(row.event_date, row.timezone);
    if (!start || start.dateOnly) return false;
    const end = sessionEndsAt(row);
    return start.at <= now && end !== null && now < end;
  });
}

/** One tick: remember what is new, then write to whoever is due. */
export async function sendNeedsYouMail(db: D1Database, send: Send, appUrl: string, now = new Date()): Promise<{ sent: number }> {
  const waiting = await readEveryoneWaiting(db, now);
  // A thing told long ago is forgotten once it no longer waits; one that still
  // waits is kept, so it is never told twice.
  if (now.getUTCMinutes() < 5) {
    const still = new Set(waiting.map(thing => `${thing.user_id}\u0000${thing.key}`));
    const { results: old } = await db.prepare(`SELECT user_id, item_key FROM needs_you_seen WHERE emailed_at IS NOT NULL AND emailed_at < ? LIMIT 500`)
      .bind(new Date(now.getTime() - 60 * 24 * HOUR_MS).toISOString()).all<{ user_id: string; item_key: string }>();
    const gone = (old ?? []).filter(row => !still.has(`${row.user_id}\u0000${row.item_key}`));
    for (let i = 0; i < gone.length; i += 50) {
      await db.batch(gone.slice(i, i + 50).map(row => db.prepare(`DELETE FROM needs_you_seen WHERE user_id = ? AND item_key = ?`).bind(row.user_id, row.item_key)));
    }
  }
  if (waiting.length === 0) return { sent: 0 };
  for (let i = 0; i < waiting.length; i += 50) {
    await db.batch(waiting.slice(i, i + 50).map(thing => db.prepare(
      `INSERT OR IGNORE INTO needs_you_seen (user_id, item_key) VALUES (?, ?)`,
    ).bind(thing.user_id, thing.key)));
  }
  const open = new Map<string, WaitingThing[]>();
  for (const thing of waiting) open.set(thing.user_id, [...(open.get(thing.user_id) ?? []), thing]);
  let sent = 0;
  for (const [userId, theirs] of open) {
    if (sent >= PEOPLE_PER_TICK) break;
    const person = await db.prepare(
      `SELECT u.email, m.last_sent_at, COALESCE(m.email, 'now') AS pref
         FROM users u LEFT JOIN needs_you_mail m ON m.user_id = u.id
        WHERE u.id = ?`,
    ).bind(userId).first<{ email: string | null; last_sent_at: string | null; pref: string }>();
    if (!person?.email?.trim() || person.pref === 'never') continue;
    if (person.last_sent_at && now.getTime() - Date.parse(person.last_sent_at) < HOUR_MS) continue;
    const { results: unsent } = await db.prepare(
      `SELECT item_key FROM needs_you_seen WHERE user_id = ? AND emailed_at IS NULL`,
    ).bind(userId).all<{ item_key: string }>();
    const unsentKeys = new Set((unsent ?? []).map(row => row.item_key));
    const things = theirs.filter(thing => unsentKeys.has(thing.key));
    if (things.length === 0) continue;
    if (await sittingNow(db, userId, now.getTime())) continue;
    const email = needsYouEmail(things, appUrl);
    if (!await send(person.email.trim(), email.subject, email.html)) continue;
    sent += 1;
    const stamp = now.toISOString();
    // What stopped waiting before it was told is marked too, so it is never told late.
    await db.batch([
      db.prepare(`UPDATE needs_you_seen SET emailed_at = ? WHERE user_id = ? AND emailed_at IS NULL`).bind(stamp, userId),
      db.prepare(`INSERT INTO needs_you_mail (user_id, last_sent_at) VALUES (?, ?)
                  ON CONFLICT(user_id) DO UPDATE SET last_sent_at = excluded.last_sent_at`).bind(userId, stamp),
    ]);
  }
  return { sent };
}
