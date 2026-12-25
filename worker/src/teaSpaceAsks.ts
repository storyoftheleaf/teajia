// Hosting a table at someone else's tea space (Adrian, 2026-12-05): "If
// someone would want to host an event at one of my spaces, they could also do
// that." He chose that the owner says yes each time. A host may pick any
// shown space; the table is made in the host's own account, unseen (draft),
// with the space's area as its area and no tie to the owner's saved place, so
// nothing of the space's address or way in ever reaches the table. The owner
// sees each ask on their hosting page; yes opens the table, no leaves it shut.
//
// Rows live in tea_space_asks (migration 0174).
// Guard: worker/tests/tea-space-asks.test.ts.

import { readShownSpace } from './teaSpacePages';

type Refused = { refused: { status: number; code: string; error: string } };
const refuse = (code: string, error: string, status = 400): Refused => ({ refused: { status, code, error } });

export type OtherSpace = { id: string; account_id: string; name: string; area: string | null; owner: string | null };
export type SpaceAskState = 'asked' | 'yes' | 'no' | 'withdrawn';
export type SpaceAskForHost = { status: SpaceAskState; space: string; owner: string | null };
export type SpaceAskForOwner = {
  id: string; space: string; table: string; date: string; timezone: string | null; seats: number; host: string;
};

/** A shown tea space that is not the host's own, or null. */
export async function readOtherSpace(db: D1Database, hostAccountId: string, raw: unknown): Promise<OtherSpace | null> {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const owner = await db.prepare('SELECT account_id FROM saved_locations WHERE id = ? AND is_host_table = 1 AND shown_on_spaces = 1')
    .bind(raw.trim()).first<{ account_id: string }>();
  if (!owner || owner.account_id === hostAccountId) return null;
  const space = await readShownSpace(db, raw.trim());
  if (!space) return null;
  return { id: space.id, account_id: owner.account_id, name: space.name, area: space.area, owner: space.served_by?.name ?? null };
}

/** Record the ask for a table made held (draft, see createHostedTable's `held`). */
export async function askForSpace(db: D1Database, space: OtherSpace, table: { id: string; account_id: string }, hostUserId: string): Promise<SpaceAskForHost> {
  await db.prepare(`INSERT INTO tea_space_asks (id, space_id, space_account_id, event_id, event_account_id, host_user_id)
      VALUES (?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), space.id, space.account_id, table.id, table.account_id, hostUserId).run();
  return { status: 'asked', space: space.name, owner: space.owner };
}

/** The columns a host's own table list adds, for a query with the table as `e`. */
export const HOST_ASK_SQL = `
  (SELECT a.status FROM tea_space_asks a WHERE a.event_id = e.id AND a.event_account_id = e.account_id) AS space_ask,
  (SELECT sl.name FROM tea_space_asks a JOIN saved_locations sl ON sl.id = a.space_id AND sl.account_id = a.space_account_id
    WHERE a.event_id = e.id AND a.event_account_id = e.account_id) AS space_ask_name`;

/** What the owner has been asked and not yet answered, soonest first. */
export async function readOwnerAsks(db: D1Database, ownerAccountId: string): Promise<SpaceAskForOwner[]> {
  const rows = (await db.prepare(`
    SELECT a.id, sl.name AS space, e.title AS tbl, e.event_date, e.timezone, e.total_capacity AS seats, u.name AS host
      FROM tea_space_asks a
      JOIN saved_locations sl ON sl.id = a.space_id AND sl.account_id = a.space_account_id
      JOIN events e ON e.id = a.event_id AND e.account_id = a.event_account_id
      JOIN users u ON u.id = a.host_user_id
     WHERE a.space_account_id = ? AND a.status = 'asked' AND datetime(e.event_date) >= datetime('now', '-1 day')
     ORDER BY e.event_date ASC`).bind(ownerAccountId)
    .all<{ id: string; space: string; tbl: string; event_date: string; timezone: string | null; seats: number; host: string | null }>()).results;
  return rows.map(row => ({
    id: row.id, space: row.space, table: row.tbl, date: row.event_date, timezone: row.timezone,
    seats: Number(row.seats), host: row.host?.trim() || 'A host',
  }));
}

/** The owner says yes (the table opens) or not this time (it stays shut). */
export async function answerAsk(db: D1Database, ownerAccountId: string, askId: string, answer: unknown):
  Promise<{ ok: true; status: 'yes' | 'no' } | Refused> {
  if (answer !== 'yes' && answer !== 'no') return refuse('tea_space_ask_answer', 'Say yes or no.');
  const ask = await db.prepare(`SELECT event_id, event_account_id FROM tea_space_asks WHERE id = ? AND space_account_id = ? AND status = 'asked'`)
    .bind(askId, ownerAccountId).first<{ event_id: string; event_account_id: string }>();
  if (!ask) return refuse('tea_space_ask', 'That ask is not waiting on you.', 404);
  const statements = [
    db.prepare(`UPDATE tea_space_asks SET status = ?, answered_at = datetime('now') WHERE id = ?`).bind(answer, askId),
  ];
  if (answer === 'yes') {
    statements.push(db.prepare(`UPDATE events SET status = 'active', lifecycle_status = 'published', updated_at = datetime('now')
      WHERE id = ? AND account_id = ? AND status = 'draft'`).bind(ask.event_id, ask.event_account_id));
  }
  await db.batch(statements);
  return { ok: true, status: answer };
}

/** The host takes back a table still shut at someone else's space: an ask
 *  waiting on the owner is withdrawn, and a table asked for or told "not this
 *  time" is called off, so it never sits in the host's list as a draft
 *  forever. A table the owner said yes to is open and is not this door's. */
export async function withdrawAsk(db: D1Database, table: { id: string; account_id: string }):
  Promise<{ ok: true } | Refused> {
  const ask = await db.prepare(`SELECT id, status FROM tea_space_asks WHERE event_id = ? AND event_account_id = ?`)
    .bind(table.id, table.account_id).first<{ id: string; status: SpaceAskState }>();
  if (!ask || (ask.status !== 'asked' && ask.status !== 'no')) {
    return refuse('tea_space_ask_withdraw', 'Only a table still waiting on a space’s owner, or told not this time, can be taken back.', 409);
  }
  await db.batch([
    db.prepare(`UPDATE tea_space_asks SET status = 'withdrawn', answered_at = COALESCE(answered_at, datetime('now'))
      WHERE id = ? AND status IN ('asked', 'no')`).bind(ask.id),
    db.prepare(`UPDATE events SET lifecycle_status = 'cancelled', status = 'closed', updated_at = datetime('now')
      WHERE id = ? AND account_id = ? AND lifecycle_status = 'draft'`).bind(table.id, table.account_id),
  ]);
  return { ok: true };
}

/** The shown space a table was said yes to, for its public page, or null. */
export async function spaceSaidYes(db: D1Database, eventId: string): Promise<string | null> {
  const row = await db.prepare(`SELECT a.space_id FROM tea_space_asks a
      JOIN saved_locations sl ON sl.id = a.space_id AND sl.account_id = a.space_account_id AND sl.shown_on_spaces = 1
     WHERE a.event_id = ? AND a.status = 'yes'`).bind(eventId).first<{ space_id: string }>();
  return row?.space_id ?? null;
}
