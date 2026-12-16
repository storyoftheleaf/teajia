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
// waits. A guest who asks the host once more after a no (seatAskAgain.ts) is a
// new thing, told about again. A failed send is tried again on the next tick. The host also hears,
// half a day after a table ends, to save who came; a guest, of a photograph they
// are in; a shop's owner, of a tea asked back or an article offered; anyone, of
// someone asking to connect; a guest holding a seat, of a table whose host
// changed its day or hour (tableMoved.ts), with the way to the invitation.
import { hasApprovedSeatSourceSql } from './seatRequest';
import { escape } from './hostSeatEmail';
import { invitationLink, movedLine, MOVED_UNSEEN } from './tableMoved';
import { ARTICLE_OFFERED, CONNECT_PENDING, NOBODY_SAVED, RESTOCK_OPEN, TAGGED_SHOWN } from './myNeedsYou';
import { sessionInstant, sessionEndsAt } from '../../shared/sessionEnd';
import type { PushDevice, PushNote, PushResult } from './apnsPush';

type Send = (to: string, subject: string, html: string) => Promise<boolean>;
/** One alert to one phone (apnsPush.ts); 'gone' forgets the phone. */
export type Push = (device: PushDevice, note: PushNote) => Promise<PushResult>;

export const NEEDS_YOU_MAIL_CRON = '*/5 * * * *';
const HOUR_MS = 60 * 60 * 1000;
/** How many people one tick writes to, at most. */
const PEOPLE_PER_TICK = 25;

export type NeedKind = 'offer' | 'seat' | 'photo' | 'tea' | 'space' | 'came' | 'tagged' | 'restock' | 'article' | 'connect' | 'moved';
/** `moved` carries the whole sentence (the new day and hour on the table's clock) and the invitation's slug. */
export interface WaitingThing { user_id: string; key: string; kind: NeedKind; table: string; says?: string; slug?: string }

/** Everything that waits on anyone just now, each with whose it is. */
export async function readEveryoneWaiting(db: D1Database, now: Date): Promise<WaitingThing[]> {
  const at = now.toISOString();
  const upcoming = `substr(COALESCE(e.event_end_date, e.event_date), 1, 10) >= substr(?, 1, 10)`;
  const live = `e.host_user_id IS NOT NULL AND COALESCE(e.lifecycle_status, '') NOT IN ('cancelled', 'archived')`;
  // D1 allows five terms in one compound SELECT, so offers and the rest are two reads in one batch.
  type Row = { user_id: string; key: string; kind: NeedKind; tbl: string | null };
  type Moved = { user_id: string; key: string; title: string | null; slug: string; event_date: string; timezone: string | null };
  const [offers, rest, shop, moved] = await db.batch<Row>([db.prepare(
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
    `SELECT e.host_user_id AS user_id, 'seat:' || a.id || CASE WHEN a.asked_again_at IS NOT NULL THEN ':again' ELSE '' END AS key, 'seat' AS kind, e.title AS tbl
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
  ).bind(at, at, at, at, at), db.prepare(
    `SELECT m.user_id AS user_id, 'restock:' || r.id AS key, 'restock' AS kind,
            COALESCE(NULLIF(p.given_name, ''), p.product_name, 'a tea') AS tbl
         ${RESTOCK_OPEN}
     UNION ALL
     SELECT m.user_id, 'article:' || h.id, 'article', h.title
         ${ARTICLE_OFFERED}
     UNION ALL
     SELECT c.to_user_id, 'connect:' || c.id, 'connect', COALESCE(NULLIF(f.name, ''), f.username, 'Someone')
         ${CONNECT_PENDING}
      LIMIT 1000`,
  ), db.prepare(
    // A table whose day or hour changed: each guest holding a seat, by the seat's own account or the account whose verified email it is.
    // The key carries the change, so a table that moves twice is told twice.
    `SELECT a.user_id, 'moved:' || a.id || ':' || e.moved_at AS key, e.title, e.slug, e.event_date, e.timezone
       FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
      WHERE a.user_id IS NOT NULL AND ${MOVED_UNSEEN('a', 'e')}
     UNION ALL
     SELECT u.id, 'moved:' || a.id || ':' || e.moved_at, e.title, e.slug, e.event_date, e.timezone
       FROM event_attendees a JOIN events e ON e.id = a.event_id AND e.account_id = a.account_id
       JOIN users u ON u.email_verified_at IS NOT NULL AND lower(trim(u.email)) = lower(trim(a.email))
      WHERE a.user_id IS NULL AND ${MOVED_UNSEEN('a', 'e')}
      LIMIT 1000`,
  ).bind(at, at)]);
  const movedThings: WaitingThing[] = ((moved.results ?? []) as unknown as Moved[]).map(row => ({
    user_id: row.user_id, key: row.key, kind: 'moved', table: (row.title ?? '').trim() || 'your table',
    says: movedLine(row.title, row.event_date, row.timezone), slug: row.slug,
  }));
  return [...[...(offers.results ?? []), ...(rest.results ?? []), ...(shop.results ?? [])].map(row => ({ user_id: row.user_id, key: row.key, kind: row.kind, table: (row.tbl ?? '').trim() || 'your table' })), ...movedThings];
}

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number) => NUMBER_WORDS[n] ?? String(n);
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

type Line = { text: string; slug?: string };

/** One line per kind and table: "Two people ask for a seat at Sunday tea." A moved table says its own sentence and keeps its invitation. */
function saidLines(things: WaitingThing[]): Line[] {
  const groups = new Map<string, { kind: NeedKind; table: string; n: number; says?: string; slug?: string }>();
  for (const thing of things) {
    const id = thing.kind === 'moved' ? `moved\u0000${thing.key}` : `${thing.kind}\u0000${thing.table}`;
    const group = groups.get(id) ?? { kind: thing.kind, table: thing.table, n: 0, says: thing.says, slug: thing.slug };
    group.n += 1;
    groups.set(id, group);
  }
  return [...groups.values()].map(({ kind, table, n, says, slug }) => {
    if (kind === 'moved') return { text: says ?? `${table} has moved to a new day or hour.`, slug };
    return { text: lineFor(kind, table, n) };
  });
}

function lineFor(kind: NeedKind, table: string, n: number): string {
    if (kind === 'offer') return `A seat has opened for you at ${table}. It is held for you for a little while.`;
    if (kind === 'seat') return n === 1 ? `Someone asks for a seat at ${table}.` : `${cap(count(n))} people ask for a seat at ${table}.`;
    if (kind === 'photo') return n === 1 ? `A guest offered a photograph to ${table}.` : `Guests offered ${count(n)} photographs to ${table}.`;
    if (kind === 'tea') return n === 1 ? `A guest asked for a tea at ${table}.` : `Guests asked for ${count(n)} teas at ${table}.`;
    if (kind === 'came') return `Save who came at ${table}, so your guests can open their after-sit page.`;
    if (kind === 'restock') return n === 1 ? `Someone asks for ${table} to come back.` : `${cap(count(n))} people ask for ${table} to come back.`;
    if (kind === 'article') return `A host offered an article: ${table}.`;
    if (kind === 'connect') return `${table} asks to connect with you on Teajia.`;
    if (kind === 'tagged') return n === 1 ? `You are in a photograph from ${table}.` : `You are in ${count(n)} photographs from ${table}.`;
    return n === 1 ? `A host asks to pour ${table} at your tea space.` : `${cap(count(n))} hosts ask to pour at your tea space.`;
}

const lines = (things: WaitingThing[]): string[] => saidLines(things).map(line => line.text);

/** The one note: a subject from the first line, every line, and the way to Your Table. A table that moved links to its invitation. */
export function needsYouEmail(things: WaitingThing[], appUrl: string): { subject: string; html: string } {
  const said = saidLines(things);
  const subject = said.length === 1 ? said[0].text.replace(/ It is held.*$/, '').replace(/\.$/, '') : `${cap(count(said.length))} things wait for you on Teajia`;
  const link = `${appUrl.replace(/\/$/, '')}/account`;
  // Only a moved table to say: the button is the invitation itself.
  const onlyMove = said.length === 1 && said[0].slug ? invitationLink(appUrl, said[0].slug) : null;
  const html = `
    <div style="font-family:serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#2a2a2a">
      ${said.map(line => `<p style="font-size:18px;margin:0 0 14px">${escape(line.text)}${line.slug && !onlyMove ? ` <a href="${escape(invitationLink(appUrl, line.slug))}" style="color:#8a6a2f">See the invitation</a>` : ''}</p>`).join('')}
      <a href="${escape(onlyMove ?? link)}" style="display:inline-block;margin-top:12px;padding:12px 24px;background:#b8924e;color:#fff;text-decoration:none;border-radius:6px;font-size:14px">${onlyMove ? 'See the invitation' : 'Open Your Table'}</a>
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

/** SQLite's datetime('now') text is UTC without a zone. */
const sqlTime = (text: string) => Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text.replace(' ', 'T')}Z`);

/** The phone alert: the one line, or how many things wait and the first of them. */
export function needsYouPushNote(things: WaitingThing[]): PushNote {
  const said = lines(things);
  const onlyMove = things.every(thing => thing.kind === 'moved' && thing.slug === things[0].slug) ? things[0]?.slug : undefined;
  if (said.length === 1) return { title: 'Teajia', body: said[0], path: onlyMove ? `/event/${encodeURIComponent(onlyMove)}` : '/account' };
  return { title: `${cap(count(said.length))} things wait for you`, body: said[0], path: '/account' };
}

/**
 * The phone side: right away on the next tick, no hour's hold (Adrian,
 * 2026-12-15: "inside the app you should get alerts right away"), still
 * nothing while the person sits. Only what turned up after the phone was
 * signed in is pushed, so a new phone is not flooded with the past.
 */
async function pushToPhones(db: D1Database, push: Push, open: Map<string, WaitingThing[]>, now: Date): Promise<number> {
  const { results: devices } = await db.prepare(
    `SELECT d.token, d.environment, d.user_id, d.created_at FROM push_devices d
      WHERE EXISTS (SELECT 1 FROM needs_you_seen s WHERE s.user_id = d.user_id AND s.pushed_at IS NULL)
      LIMIT 500`,
  ).all<PushDevice & { user_id: string; created_at: string }>();
  const phones = new Map<string, Array<PushDevice & { created_at: string }>>();
  for (const device of devices ?? []) phones.set(device.user_id, [...(phones.get(device.user_id) ?? []), device]);
  let pushed = 0;
  for (const [userId, theirPhones] of phones) {
    const theirs = open.get(userId) ?? [];
    const { results: unpushed } = await db.prepare(
      `SELECT item_key, first_seen_at FROM needs_you_seen WHERE user_id = ? AND pushed_at IS NULL`,
    ).bind(userId).all<{ item_key: string; first_seen_at: string }>();
    const since = Math.min(...theirPhones.map(phone => sqlTime(phone.created_at)));
    const fresh = new Set((unpushed ?? [])
      .filter(row => sqlTime(row.first_seen_at) >= since)
      .map(row => row.item_key));
    const things = theirs.filter(thing => fresh.has(thing.key));
    if (things.length > 0) {
      if (await sittingNow(db, userId, now.getTime())) continue;
      const note = needsYouPushNote(things);
      let sentHere = 0;
      let failedHere = 0;
      for (const phone of theirPhones) {
        const result = await push(phone, note);
        if (result === 'gone') await db.prepare(`DELETE FROM push_devices WHERE token = ?`).bind(phone.token).run();
        if (result === 'sent') sentHere += 1;
        if (result === 'failed') failedHere += 1;
      }
      pushed += sentHere;
      // A hiccup at Apple is tried again on the next tick, for an hour; then it is let go.
      const oldest = Math.min(...things.map(thing => sqlTime(unpushed?.find(row => row.item_key === thing.key)?.first_seen_at ?? '')));
      if (sentHere === 0 && failedHere > 0 && now.getTime() - oldest < HOUR_MS) continue;
    }
    await db.prepare(`UPDATE needs_you_seen SET pushed_at = ? WHERE user_id = ? AND pushed_at IS NULL`).bind(now.toISOString(), userId).run();
  }
  return pushed;
}

/** One tick: remember what is new, push it to phones, then write to whoever is due. */
export async function sendNeedsYouMail(db: D1Database, send: Send, appUrl: string, now = new Date(), push?: Push): Promise<{ sent: number; pushed: number }> {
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
  if (waiting.length === 0) return { sent: 0, pushed: 0 };
  for (let i = 0; i < waiting.length; i += 50) {
    await db.batch(waiting.slice(i, i + 50).map(thing => db.prepare(
      `INSERT OR IGNORE INTO needs_you_seen (user_id, item_key) VALUES (?, ?)`,
    ).bind(thing.user_id, thing.key)));
  }
  const open = new Map<string, WaitingThing[]>();
  for (const thing of waiting) open.set(thing.user_id, [...(open.get(thing.user_id) ?? []), thing]);
  const pushed = push ? await pushToPhones(db, push, open, now) : 0;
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
  return { sent, pushed };
}
