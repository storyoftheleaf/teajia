import { clean, fitSplit, splitChanges, type StockPlace } from './stockPlaces';

type Guard = { sql: string; binds: unknown[] };
type Action = { id: string; accountId: string; eventId: string; menuId: string };
type Receipt = { id: string; fingerprint: string; event_id: string; menu_id: string; stock_account_id: string | null };
type Attempt = (commit: (input: {
  eventId: string;
  menuId: string;
  stock?: StockWrite;
  conditions?: Guard[];
  statements: (action: Action, guard: Guard, taken: number | null) => D1PreparedStatement[];
}) => Promise<Receipt | null>) => Promise<Receipt | Response | null>;

export const pourConflict = () => Response.json(
  { error: 'The pour changed while it was saving. Try again.', code: 'pour_changed' },
  { status: 409, headers: { 'Cache-Control': 'private, no-store' } },
);

/**
 * The receipt is both the retry key and the write guard. Only the batch that
 * inserts its own receipt can write a serving or move stock. A thrown D1
 * batch rolls back the receipt and every dependent statement.
 */
export async function runPourAction(
  db: D1Database, request: Request, context: { accountId: string; userId?: string | null; scope: string },
  fingerprint: unknown[], attempt: Attempt,
): Promise<Receipt | Response> {
  const key = request.headers.get('Idempotency-Key') ?? crypto.randomUUID();
  if (!/^[\w-]{1,128}$/.test(key)) {
    return Response.json({ error: 'Invalid pour request key.', code: 'pour_key' }, { status: 400 });
  }
  const scope = [context.accountId, context.userId ?? '', context.scope, key];
  // Do not retain a typed tea name after the serving has been taken back.
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(fingerprint)));
  const encoded = btoa(String.fromCharCode(...new Uint8Array(digest)));
  const findReceipt = () => db.prepare(
    'SELECT id, fingerprint, event_id, menu_id, stock_account_id FROM pour_actions WHERE account_id = ? AND actor_id = ? AND scope = ? AND request_key = ?',
  ).bind(...scope).first<Receipt>();
  const replay = (existing: Receipt) =>
    existing.fingerprint === encoded ? existing : Response.json(
        { error: 'That pour request key already belongs to a different action.', code: 'pour_key_reused' },
        { status: 409, headers: { 'Cache-Control': 'private, no-store' } },
      );
  for (let count = 0; count < 3; count += 1) {
    const existing = await findReceipt();
    if (existing) return replay(existing);
    const result = await attempt(async ({ eventId, menuId, stock, conditions = [], statements }) => {
      const action = { id: crypto.randomUUID(), accountId: context.accountId, eventId, menuId };
      const guard = { sql: 'EXISTS (SELECT 1 FROM pour_actions WHERE id = ?)', binds: [action.id] };
      const stockAccount = stock?.changedAccountId ?? null;
      const predicates = [...conditions, ...(stock ? [stock.guard] : [])];
      const [claim] = await db.batch([
        db.prepare(
          `INSERT INTO pour_actions (id, account_id, actor_id, scope, request_key, fingerprint, event_id, menu_id, stock_account_id)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${predicates.map(condition => `(${condition.sql})`).join(' AND ') || '1'}
           ON CONFLICT(account_id, actor_id, scope, request_key) DO NOTHING`,
        ).bind(action.id, ...scope, encoded, eventId, menuId, stockAccount, ...predicates.flatMap(condition => condition.binds)),
        ...statements(action, guard, stock?.taken ?? null),
        ...(stock?.statements(action, guard) ?? []),
      ]);
      return claim.meta.changes === 1
        ? { id: action.id, fingerprint: encoded, event_id: eventId, menu_id: menuId, stock_account_id: stockAccount }
        : null;
    });
    if (result instanceof Response) {
      // A twin may have completed after our first read, removing the row.
      const completed = await findReceipt();
      return completed ? replay(completed) : result;
    }
    if (result) return result;
  }
  const completed = await findReceipt();
  return completed ? replay(completed) : pourConflict();
}

export function insertServing(db: D1Database, action: Action, guard: Guard, input: {
  productId: string | null; name: string; grams: number | null; taken: number | null; atTable?: boolean;
}) {
  return db.prepare(
    `INSERT INTO event_tea_menu (id, account_id, event_id, product_id, custom_name, brew_order, poured_grams, stock_taken_grams, pour_action_id, poured_at)
     SELECT ?, ?, ?, ?, ?, next_order, ?, ?, ?, CASE WHEN ? THEN datetime('now') END
       FROM (SELECT COALESCE(MAX(brew_order), 0) + 1 AS next_order FROM event_tea_menu WHERE event_id = ? AND account_id = ?)
      WHERE ${guard.sql}`,
  ).bind(action.menuId, action.accountId, action.eventId, input.productId, input.name,
    input.grams, input.taken, action.id, Number(input.atTable ?? false), action.eventId, action.accountId, ...guard.binds);
}

type StockRow = { stock_grams: number | null; status: string | null; owner_user_id: string | null; places: string };
type PlaceRow = StockPlace & { amount: number };

// The serialized split is also the compare-and-swap value: a concurrent move,
// rename, archive or adjustment causes the entire action to read and try again.
const SPLIT_SQL = `(SELECT json_group_array(json_array(id, name, position, amount)) FROM (
  SELECT s.id, s.name, s.position, COALESCE(l.amount, 0) AS amount
    FROM stock_places s LEFT JOIN product_stock_places l
      ON l.place_id = s.id AND l.product_id = p.id AND l.account_id = p.account_id
   WHERE s.account_id = p.account_id AND s.archived_at IS NULL
   ORDER BY s.position, s.created_at, s.id
))`;

export function readPourStock(db: D1Database, accountId: string, productId: string) {
  return db.prepare(`SELECT p.stock_grams, p.status, p.owner_user_id, ${SPLIT_SQL} AS places
                       FROM products p WHERE p.id = ? AND p.account_id = ?`)
    .bind(productId, accountId).first<StockRow>();
}

type StockWrite = {
  taken: number | null;
  changedAccountId: string | null;
  guard: Guard;
  statements: (action: Action, guard: Guard) => D1PreparedStatement[];
};

export async function preparePourStock(
  db: D1Database, ctx: { accountId: string; productId: string; email?: string | null },
  stock: StockRow, move: { grams: number; note: string; sellsOut: boolean } | { back: number; originalId: string | null; shop: boolean },
  authority: Guard,
): Promise<StockWrite> {
  const returning = 'back' in move;
  const total = Math.max(0, Number(stock.stock_grams ?? 0));
  const taken = returning ? null : Math.min(move.grams, total);
  const delta = returning ? move.back : -(taken ?? 0);
  const next = total + delta;
  const soldOut = !returning && move.sellsOut && delta < 0 && next === 0 && stock.status === 'Active';
  const reopen = returning && move.shop && stock.status === 'Sold Out';
  const note = returning ? 'A pour taken back' : move.note.slice(0, 500);

  const rows: PlaceRow[] = (JSON.parse(stock.places) as [string, string, number, number][])
    .map(([id, name, position, amount]) => ({ id, name, position, amount }));
  const amounts = new Map(rows.map(row => [row.id, row.amount]));
  const before = fitSplit(total, rows, amounts);
  // New pours record exactly where the leaf came from. An older pour has no
  // place history, so it keeps the previous fit-on-read behavior.
  if (returning && move.originalId) {
    before.places.forEach(row => amounts.set(row.place_id, row.amount));
    const { results } = await db.prepare(
      'SELECT from_place_id, amount FROM stock_place_moves WHERE account_id = ? AND product_id = ? AND ledger_id = ? AND from_place_id IS NOT NULL',
    ).bind(ctx.accountId, ctx.productId, move.originalId).all<{ from_place_id: string; amount: number }>();
    for (const row of results) {
      if (amounts.has(row.from_place_id)) amounts.set(row.from_place_id, clean(amounts.get(row.from_place_id)! + row.amount));
    }
  }
  const after = fitSplit(next, rows, returning ? amounts : new Map(before.places.map(row => [row.place_id, row.amount])));
  const changes = splitChanges(before, after);
  const guard = {
    sql: `EXISTS (SELECT 1 FROM products p WHERE p.id = ? AND p.account_id = ?
             AND p.stock_grams IS ? AND p.status IS ? AND p.owner_user_id IS ? AND ${SPLIT_SQL} = ?
             AND (${authority.sql}))`,
    binds: [ctx.productId, ctx.accountId, stock.stock_grams, stock.status, stock.owner_user_id, stock.places, ...authority.binds],
  };
  return {
    taken, guard, changedAccountId: delta ? ctx.accountId : null,
    statements(action, committed) {
      if (!delta) return [];
      const status = soldOut ? 'Sold Out' : reopen ? 'Active' : null;
      const product = [ctx.productId, ctx.accountId];
      const guards = committed.binds;
      const writes = [
        db.prepare(`UPDATE products SET stock_grams = ?, status = COALESCE(?, status),
                      sold_out_at = CASE ? WHEN 'Sold Out' THEN datetime('now') WHEN 'Active' THEN NULL ELSE sold_out_at END,
                      stock_movement_guard = ?
                     WHERE id = ? AND account_id = ? AND ${committed.sql}`)
          .bind(next, status, status, action.id, ...product, ...guards),
        db.prepare(`UPDATE product_listings SET stock_grams = ?, updated_at = datetime('now'),
                       sold_out_at = CASE WHEN ? = 'Sold Out' AND status = 'active' THEN datetime('now')
                                          WHEN ? = 'Active' AND status = 'active' THEN NULL ELSE sold_out_at END
                     WHERE (legacy_product_id = ? OR (legacy_product_id IS NULL AND id = 'list_' || ?)) AND account_id = ? AND ${committed.sql}`)
          .bind(next, status, status, ctx.productId, ...product, ...guards),
        db.prepare(`INSERT INTO stock_ledger (id, product_id, delta, balance_after, movement_unit, reason, movement_type, user_email, note, account_id)
                    SELECT ?, ?, ?, ?, 'gram', ?, ?, ?, ?, ? WHERE ${committed.sql}`)
          .bind(action.id, ctx.productId, delta, next, returning ? 'MANUAL_ADJUST' : 'SAMPLE',
            returning ? 'return' : 'sample_use', ctx.email ?? null, note, ctx.accountId, ...guards),
      ];
      if (changes.length) {
        writes.push(
          db.prepare(`INSERT INTO product_stock_places (account_id, product_id, place_id, amount)
                       SELECT ?, ?, json_extract(value, '$.place_id'), json_extract(value, '$.amount') FROM json_each(?)
                        WHERE ${committed.sql} ON CONFLICT(product_id, place_id)
                        DO UPDATE SET amount = excluded.amount, updated_at = datetime('now')`)
            .bind(ctx.accountId, ctx.productId, JSON.stringify(after.places), ...guards),
          db.prepare(`INSERT INTO stock_place_moves (id, account_id, product_id, from_place_id, to_place_id, amount, ledger_id, note, user_email)
                       SELECT lower(hex(randomblob(16))), ?, ?, json_extract(value, '$.from_place_id'),
                         json_extract(value, '$.to_place_id'), json_extract(value, '$.amount'), ?, ?, ?
                        FROM json_each(?) WHERE ${committed.sql}`)
            .bind(ctx.accountId, ctx.productId, action.id, note, ctx.email ?? null, JSON.stringify(changes), ...guards),
        );
      }
      return writes;
    },
  };
}

/** Recheck the actual holding and the current account grant when the write takes place. */
export function pourStockGuard(userId: string | null | undefined, namedPourers = false): Guard {
  return {
    sql: `EXISTS (
      SELECT 1 FROM accounts a CROSS JOIN (SELECT ? AS actor_id) u
        LEFT JOIN account_members m ON m.account_id = a.id AND m.user_id = u.actor_id AND m.status = 'active'
       WHERE a.id = p.account_id AND a.status = 'active' AND u.actor_id IS NOT NULL
         AND CASE WHEN a.personal_inventory_user_id IS NOT NULL THEN
           a.personal_inventory_user_id = u.actor_id AND a.owner_user_id = u.actor_id AND m.role = 'owner'
           AND (p.owner_user_id IS NULL OR p.owner_user_id = u.actor_id)
         ELSE p.owner_user_id = u.actor_id OR ((p.owner_user_id IS NULL OR p.owner_user_id = a.owner_user_id) AND (
           a.owner_user_id = u.actor_id OR (a.owner_user_id IS NULL AND m.role = 'owner')
           OR (m.role = 'staff' AND EXISTS (
             SELECT 1 FROM json_each(CASE WHEN json_valid(m.permissions) THEN m.permissions ELSE '{}' END, '$.bundles')
              WHERE value = 'stock' AND json_type(CASE WHEN json_valid(m.permissions) THEN m.permissions ELSE '{}' END, '$.bundles') = 'array'
           ))
           ${namedPourers ? "OR EXISTS (SELECT 1 FROM shop_pourers sp WHERE sp.account_id = a.id AND sp.user_id = u.actor_id)" : ''}
         )) END
    )`,
    binds: [userId ?? null],
  };
}
