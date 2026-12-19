// Pouring at a host's own table (Adrian, 2026-11-28).
//
// The pour page, opened from a table, pours into that table: each tea tapped
// joins the table's own tea list in pouring order, with its weight. The table
// is the sit; its tea space gives the way in; the pours are its teas.
//
// Where the grams come from depends on who pours:
//   the shop's shelf   for someone who runs the shop's sessions, or a person
//                      the shop's owner named as a pourer (shop_pourers). The
//                      stock record carries their name and the table. They see
//                      names and weights, never a cost.
//   their own chest    for every host: the teas of the table's own account.
//   a typed name       for anything else; no stock moves.
//
// The table lives in the host's own account and the shelf in the shop's, so a
// row in event_tea_menu here may point at a product of another account. The
// row always keeps the tea's name, and what guests may open stays decided by
// crossShopTeaSql (hostTableTeas.ts): a tea the shop has not released reads as
// its name alone.

import { chestTeaSql } from './hostTableTeas';
import { canMovePourStock, POUR_NAME_MAX, pouredGrams, readStockAuthority, shelfTeas } from './pourSit';
import { insertServing, pourConflict, pourStockGuard, preparePourStock, readPourStock, runPourAction } from './pourWrites';
import { sessionInstant } from '../../shared/sessionEnd';

type Env = { DB: D1Database };
type Handler<E> = (request: Request, env: E, params: Record<string, string>) => Promise<Response>;
type Table = { id: string; account_id: string; title: string; event_date: string; timezone: string | null; lifecycle_status: string };
type Pourer = { userId: string; email?: string | null; name?: string | null };

type Deps<E> = {
  stockChanged?: (request: Request, env: E, accountId: string | null) => Promise<void>;
  /** The caller's own table, or the refusal. */
  requireOwnTable: (request: Request, env: E, tableId: string) => Promise<{ host: Pourer; table: Table } | { error: Response }>;
  /** The shop whose shelf this person may see, and whether its prices are visible. */
  shopShelf: (env: E, userId: string) => Promise<{ accountId: string; priced: boolean } | null>;
  /** The shop's owner, for naming pourers. */
  requireShopOwner: (request: Request, env: E) => Promise<{ accountId: string; userId?: string | null } | { error: Response }>;
};

function reply(value: unknown, status = 200) {
  const response = Response.json(value, { status });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
const refuse = (error: string, code: string, status = 400) => reply({ error, code }, status);
const stockRefusal = () => refuse('Only the stock owner, staff with Stock permission or a named pourer can change these grams.', 'pour_stock_permission', 403);

/** Whether this person is one the shop's owner named to pour its tea. */
export async function isNamedPourer(db: D1Database, accountId: string, userId: string): Promise<boolean> {
  return Boolean(await db.prepare('SELECT 1 FROM shop_pourers WHERE account_id = ? AND user_id = ?').bind(accountId, userId).first());
}

async function tableStockAuthority(db: D1Database, table: Table, userId: string, shop: { accountId: string } | null) {
  const shopId = shop?.accountId === table.account_id ? null : shop?.accountId ?? null;
  const [chest, shelf, named] = await Promise.all([
    readStockAuthority(db, { accountId: table.account_id, userId }),
    shopId ? readStockAuthority(db, { accountId: shopId, userId }) : null,
    shopId ? isNamedPourer(db, shopId, userId) : false,
  ]);
  return (accountId: string | null, ownerId: string | null) =>
    accountId === table.account_id ? canMovePourStock(chest, ownerId)
      : Boolean(accountId === shopId && shelf && canMovePourStock(shelf, ownerId, named));
}

async function tableSit(db: D1Database, table: Table, host: Pourer, shop: { accountId: string } | null) {
  const canMove = await tableStockAuthority(db, table, host.userId, shop);
  const shopId = shop?.accountId ?? null;
  const { results } = await db.prepare(
    `SELECT m.id, m.product_id,
            COALESCE(NULLIF(trim(m.custom_name), ''), NULLIF(trim(p.given_name), ''), NULLIF(trim(p.product_name), '')) AS name,
            m.poured_grams, m.stock_taken_grams, m.pour_action_id,
            p.image_url, p.stock_grams, p.account_id AS shelf, p.owner_user_id
       FROM event_tea_menu m
       LEFT JOIN products p ON p.id = m.product_id AND p.account_id IN (m.account_id, ?3)
      WHERE m.account_id = ?1 AND m.event_id = ?2 AND m.poured_at IS NOT NULL
      ORDER BY m.poured_at ASC, m.brew_order ASC, m.id ASC`,
  ).bind(table.account_id, table.id, shopId ?? table.account_id).all<{
    id: string; product_id: string | null; name: string | null; poured_grams: number | null;
    stock_taken_grams: number | null; pour_action_id: string | null; image_url: string | null; stock_grams: number | null;
    shelf: string | null; owner_user_id: string | null;
  }>();
  const start = sessionInstant(table.event_date, table.timezone);
  return {
    id: table.id, title: table.title, date: table.event_date, timezone: table.timezone, casual: false,
    happened: table.lifecycle_status === 'completed' || table.lifecycle_status === 'archived' || (start !== null && start.at <= Date.now()),
    link: null, note: null, place: null, has_way: false, way_open: false,
    teas: results.map(row => ({
      id: row.id, pour_id: row.pour_action_id, product_id: row.product_id, name: row.name ?? '', grams: row.poured_grams,
      short: row.poured_grams !== null && row.product_id !== null && Number(row.stock_taken_grams ?? 0) < row.poured_grams,
      // Grams taken off the shop's shelf go back only by someone who may still move them.
      can_take_back: Number(row.stock_taken_grams ?? 0) <= 0 || canMove(row.shelf, row.owner_user_id),
      image_url: row.image_url, stock_grams: row.stock_grams,
    })),
  };
}

export function tablePourRoutes<E extends Env>(deps: Deps<E>): [string, string, Handler<E>][] {
  // GET /api/me/tables/:id/pour: the shelves this host pours from, and what the table has been poured.
  const open: Handler<E> = async (request, env, { id }) => {
    const own = await deps.requireOwnTable(request, env, id);
    if ('error' in own) return own.error;
    const shop = await deps.shopShelf(env, own.host.userId);
    const canMove = await tableStockAuthority(env.DB, own.table, own.host.userId, shop);
    const owner = (row: Record<string, unknown>) => typeof row.owner_user_id === 'string' ? row.owner_user_id : null;
    const [shopTeas, chestTeas] = await Promise.all([
      shop && shop.accountId !== own.table.account_id ? shelfTeas(env, shop.accountId, shop.priced, row => ({
        shelf: 'shop', can_deduct: canMove(shop.accountId, owner(row)),
      })) : Promise.resolve([]),
      shelfTeas(env, own.table.account_id, false, row => ({ shelf: 'chest', can_deduct: canMove(own.table.account_id, owner(row)) })),
    ]);
    return reply({ teas: [...shopTeas, ...chestTeas], sit: await tableSit(env.DB, own.table, own.host, shop) });
  };

  // POST /api/me/tables/:id/pour { product_id? | name?, grams? }: one tea poured at this table.
  const pour: Handler<E> = async (request, env, { id }) => {
    const own = await deps.requireOwnTable(request, env, id);
    if ('error' in own) return own.error;
    const { table, host } = own;
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const grams = pouredGrams(body?.grams);
    if (grams !== null && typeof grams === 'object') return refuse(grams.refused, 'pour_grams');
    const productId = typeof body?.product_id === 'string' && body.product_id ? body.product_id : null;
    const typed = typeof body?.name === 'string' ? body.name.trim() : '';
    const db = env.DB;
    const result = await runPourAction(db, request, { accountId: table.account_id, userId: host.userId, scope: `table:${table.id}` },
      ['pour', productId, productId ? null : typed, grams], async commit => {
        if (table.lifecycle_status === 'cancelled') return refuse('This table was called off.', 'pour_table', 409);
        const shop = await deps.shopShelf(env, host.userId);
        const shopId = shop && shop.accountId !== table.account_id ? shop.accountId : null;
        let teaName = typed;
        let stock;
        if (productId) {
          const product = await db.prepare(
            `SELECT p.account_id, p.owner_user_id, COALESCE(NULLIF(trim(p.given_name), ''), p.product_name) AS name FROM products p
              WHERE p.id = ?1 AND p.personal_offer_source_id IS NULL AND COALESCE(p.status, 'Active') <> 'Archived'
                AND ((p.account_id = ?2 AND p.type NOT IN ('Teaware', 'Misc')) OR (p.account_id = ?3 AND ${chestTeaSql('p')}))`,
          ).bind(productId, shopId ?? '', table.account_id).first<{ account_id: string; name: string; owner_user_id: string | null }>();
          if (!product) return refuse('That tea is not on a shelf you pour from.', 'pour_tea', 404);
          teaName = product.name;
          if (grams !== null) {
            const canMove = await tableStockAuthority(db, table, host.userId, shop);
            if (!canMove(product.account_id, product.owner_user_id)) return stockRefusal();
            const shelf = await readPourStock(db, product.account_id, productId);
            if (!shelf || shelf.owner_user_id !== product.owner_user_id || shelf.status === 'Archived') return null;
            const fromShop = product.account_id === shopId;
            const by = fromShop && (host.name?.trim() || host.email);
            stock = await preparePourStock(db, { accountId: product.account_id, email: host.email, productId }, shelf,
              { grams, note: `Poured at ${table.title}${by ? ` by ${by}` : ''}`, sellsOut: fromShop }, pourStockGuard(host.userId, fromShop));
          }
        }
        if (!teaName || teaName.length > POUR_NAME_MAX) return refuse('Choose a tea, or type its name.', 'pour_tea');
        const plannedTea = `FROM event_tea_menu WHERE event_id = ? AND account_id = ? AND product_id = ? AND poured_at IS NULL AND pour_action_id IS NULL`;
        const planArgs = [table.id, table.account_id, productId];
        const planned = productId ? await db.prepare(
          `SELECT id ${plannedTea} ORDER BY brew_order IS NULL, brew_order, created_at, id LIMIT 1`,
        ).bind(...planArgs).first<{ id: string }>() : null;
        return commit({
          eventId: table.id, menuId: planned?.id ?? crypto.randomUUID(), stock,
          conditions: [{
            sql: "EXISTS (SELECT 1 FROM events WHERE id = ? AND account_id = ? AND host_user_id = ? AND lifecycle_status <> 'cancelled')",
            binds: [table.id, table.account_id, host.userId],
          }, planned
            ? { sql: `EXISTS (SELECT 1 ${plannedTea} AND id = ?)`, binds: [...planArgs, planned.id] }
            : { sql: `NOT EXISTS (SELECT 1 ${plannedTea})`, binds: planArgs }],
          statements: (action, guard, taken) => [planned ? db.prepare(
            `UPDATE event_tea_menu SET poured_at = datetime('now', '+1 second'), poured_grams = ?, stock_taken_grams = ?, pour_action_id = ?
               WHERE id = ? AND event_id = ? AND account_id = ? AND ${guard.sql}`,
          ).bind(grams, taken, action.id, action.menuId, action.eventId, action.accountId, ...guard.binds)
            : insertServing(db, action, guard, { productId, name: teaName, grams, taken, atTable: true })],
        });
      });
    if (result instanceof Response) return result;
    await deps.stockChanged?.(request, env, result.stock_account_id);
    return reply({ poured: result.menu_id, sit: await tableSit(db, table, host, await deps.shopShelf(env, host.userId)) }, 201);
  };

  // DELETE /api/me/tables/:id/pour/:menuId: take back this serving. Planned
  // teas and teas a guest has written about stay on the table, unpoured.
  const unpour: Handler<E> = async (request, env, { id, menuId }) => {
    const own = await deps.requireOwnTable(request, env, id);
    if ('error' in own) return own.error;
    const { table, host } = own;
    const body = await request.json().catch(() => null) as { pour_id?: string | null } | null;
    const expected = body?.pour_id;
    const db = env.DB;
    const result = await runPourAction(db, request, { accountId: table.account_id, userId: host.userId, scope: `table:${table.id}` },
      ['undo', menuId, expected !== undefined, expected], async commit => {
        const row = await db.prepare(
          `SELECT m.product_id, m.poured_grams, m.stock_taken_grams, m.pour_action_id, p.account_id AS shelf
             FROM event_tea_menu m LEFT JOIN products p ON p.id = m.product_id
            WHERE m.id = ? AND m.event_id = ? AND m.account_id = ? AND m.poured_at IS NOT NULL`,
        ).bind(menuId, table.id, table.account_id).first<{
          product_id: string | null; poured_grams: number | null; stock_taken_grams: number | null; pour_action_id: string | null; shelf: string | null;
        }>();
        if (!row) return refuse('That pour could not be found.', 'pour_not_found', 404);
        if (expected !== undefined && expected !== row.pour_action_id) return pourConflict();
        if (row.product_id && Number(row.poured_grams) > 0 && row.stock_taken_grams === null) {
          return refuse('Check Stock before taking back this older pour. Its stock change was never confirmed.', 'pour_stock_unknown', 409);
        }
        const back = Number(row.stock_taken_grams ?? 0);
        let stock;
        if (back > 0) {
          if (!row.shelf || !row.product_id) return stockRefusal();
          const shelf = await readPourStock(db, row.shelf, row.product_id);
          if (!shelf) return null;
          const shop = await deps.shopShelf(env, host.userId);
          if (!(await tableStockAuthority(db, table, host.userId, shop))(row.shelf, shelf.owner_user_id)) return stockRefusal();
          const fromShop = row.shelf !== table.account_id;
          stock = await preparePourStock(db, { accountId: row.shelf, email: host.email, productId: row.product_id }, shelf,
            { back, originalId: row.pour_action_id, shop: fromShop }, pourStockGuard(host.userId, fromShop));
        }
        const menu = [menuId, table.id, table.account_id];
        return commit({
          eventId: table.id, menuId, stock,
          conditions: [
            { sql: 'EXISTS (SELECT 1 FROM events WHERE id = ? AND account_id = ? AND host_user_id = ?)', binds: [table.id, table.account_id, host.userId] },
            {
              sql: `EXISTS (SELECT 1 FROM event_tea_menu WHERE id = ? AND event_id = ? AND account_id = ? AND poured_at IS NOT NULL
                              AND product_id IS ? AND stock_taken_grams IS ? AND pour_action_id IS ?)`,
              binds: [...menu, row.product_id, row.stock_taken_grams, row.pour_action_id],
            },
          ],
          statements: (_action, guard) => [
            db.prepare(`DELETE FROM event_tea_menu WHERE id = ? AND event_id = ? AND account_id = ? AND created_at = poured_at
                          AND NOT EXISTS (SELECT 1 FROM event_tasting_notes WHERE tea_menu_id = event_tea_menu.id) AND ${guard.sql}`)
              .bind(...menu, ...guard.binds),
            db.prepare(`UPDATE event_tea_menu SET poured_at = NULL, poured_grams = NULL, stock_taken_grams = NULL, pour_action_id = NULL
                         WHERE id = ? AND event_id = ? AND account_id = ? AND ${guard.sql}`)
              .bind(...menu, ...guard.binds),
          ],
        });
      });
    if (result instanceof Response) return result;
    await deps.stockChanged?.(request, env, result.stock_account_id);
    return reply({ sit: await tableSit(db, table, host, await deps.shopShelf(env, host.userId)) });
  };

  // GET /api/admin/pour/pourers: the people this shop's owner has named to pour its tea.
  const pourers: Handler<E> = async (request, env) => {
    const owner = await deps.requireShopOwner(request, env);
    if ('error' in owner) return owner.error;
    return reply({ pourers: await namedPourers(env.DB, owner.accountId) });
  };

  // POST /api/admin/pour/pourers { email }: name a person who already has an account.
  const namePourer: Handler<E> = async (request, env) => {
    const owner = await deps.requireShopOwner(request, env);
    if ('error' in owner) return owner.error;
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || email.length > 320) return refuse('Type their email.', 'pourer_email');
    const user = await env.DB.prepare('SELECT id FROM users WHERE lower(email) = ?').bind(email).first<{ id: string }>();
    if (!user) return refuse('Nobody has signed up with that email yet.', 'pourer_unknown', 404);
    await env.DB.prepare('INSERT OR IGNORE INTO shop_pourers (account_id, user_id, named_by_user_id) VALUES (?, ?, ?)')
      .bind(owner.accountId, user.id, owner.userId ?? null).run();
    return reply({ pourers: await namedPourers(env.DB, owner.accountId) }, 201);
  };

  // DELETE /api/admin/pour/pourers/:userId: they no longer pour this shop's tea.
  const unnamePourer: Handler<E> = async (request, env, { userId }) => {
    const owner = await deps.requireShopOwner(request, env);
    if ('error' in owner) return owner.error;
    await env.DB.prepare('DELETE FROM shop_pourers WHERE account_id = ? AND user_id = ?').bind(owner.accountId, userId).run();
    return reply({ pourers: await namedPourers(env.DB, owner.accountId) });
  };

  return [
    ['GET', '/api/me/tables/:id/pour', open],
    ['POST', '/api/me/tables/:id/pour', pour],
    ['DELETE', '/api/me/tables/:id/pour/:menuId', unpour],
    ['GET', '/api/admin/pour/pourers', pourers],
    ['POST', '/api/admin/pour/pourers', namePourer],
    ['DELETE', '/api/admin/pour/pourers/:userId', unnamePourer],
  ];
}

async function namedPourers(db: D1Database, accountId: string) {
  const { results } = await db.prepare(
    `SELECT u.id, u.name, u.email FROM shop_pourers s JOIN users u ON u.id = s.user_id
      WHERE s.account_id = ? ORDER BY s.created_at, u.id`,
  ).bind(accountId).all<{ id: string; name: string | null; email: string }>();
  return results.map(row => ({ id: row.id, name: row.name?.trim() || row.email, email: row.email }));
}
