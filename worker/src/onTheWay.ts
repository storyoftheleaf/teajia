import { capturedHoldingFields } from './capturedHolding';
import { compassHolding } from './compassHoldings';
import { receiptHoldingTeaId } from './curateMergeLink';
import { canonicalCurrency, rateToUsd } from '../../src/lib/currency';
import { effectiveInventoryPurpose, remainingReceiptQuantity } from './inventoryDomain';

/**
 * Stock's On the way tab: putting one tea that arrived on the shelf.
 *
 * A tea on its way is recorded one of two ways: an order's receipt line, or an
 * arrival proposal made in Curate. Each already has one door into stock
 * (`receiveLine`, `acceptProposal`), and this file adds no third. It carries
 * what the person says as the box is opened: the weight that really came, and
 * whether the rest is still coming. What is left of the sample then joins the
 * new stock, so the tea is one holding and leaves Samples.
 *
 * It lands in the Tea chest (a private holding), never on sale: Adrian moves it to
 * the shop when he is ready (2026-12-23). More of a tea the shop already holds
 * joins it where it stands.
 *
 * Every step is safe to send again: the receipt, the leftover and the rest are
 * each keyed by the record they come from.
 */
type Row = Record<string, any>;
export interface ArriveInput {
  kind: 'line' | 'proposal';
  id: string;
  quantity: number;
  /** What to do with the part that did not come. */
  rest: 'none' | 'coming';
  /** The same purchase recorded a second time in Curate, closed with this one. */
  covers: string[];
  key: string;
}
type Guarded = (guard: string) => D1PreparedStatement[];
export interface OnTheWayDeps {
  db: D1Database;
  accountId: string;
  userId: string;
  receiveLine: (lineId: string, body: Row) => Promise<Response>;
  cancelRest: (lineId: string) => Promise<Response>;
  acceptProposal: (proposalId: string) => Promise<Response>;
  move: (productId: string, body: Row, statementFactory?: Guarded) => Promise<{ status: number; value: any }>;
}
type Result = { status: number; value: Row };
const refuse = (status: number, error: string): Result => ({ status, value: { error } });

export function readArriveInput(body: Row): ArriveInput {
  if (body.kind !== 'line' && body.kind !== 'proposal') throw new Error('kind must be line or proposal');
  const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
  if (!text(body.id)) throw new Error('id is required');
  if (typeof body.quantity !== 'number' || !Number.isFinite(body.quantity) || body.quantity <= 0) throw new Error('Say how much came');
  const key = text(body.idempotency_key);
  if (!key || key.length > 120) throw new Error('idempotency_key is required and must be at most 120 characters');
  return {
    kind: body.kind, id: text(body.id), quantity: body.quantity, key,
    rest: body.rest === 'coming' ? 'coming' : 'none',
    covers: Array.isArray(body.covers) ? body.covers.map(text).filter(Boolean).slice(0, 10) : [],
  };
}

export async function arriveFromTheWay(deps: OnTheWayDeps, input: ArriveInput): Promise<Result> {
  return input.kind === 'line' ? arriveOrderLine(deps, input) : arriveProposal(deps, input);
}

/** Where bought leaf lands: beside the tea when the shop already holds or shows it, else the Tea chest. */
async function landsIn(deps: OnTheWayDeps, holding: Row | null): Promise<'working' | 'personal'> {
  if (!holding || effectiveInventoryPurpose(holding).purpose !== 'working') return 'personal';
  const { db, accountId } = deps;
  if (holding.is_public || holding.status !== 'Draft' || Number(holding.stock_grams) > 0 || Number(holding.quantity_units) > 0) return 'working';
  // An empty draft made for the order has never been in the shop.
  await db.batch(['products WHERE id', 'product_listings WHERE legacy_product_id'].map(target => {
    const [table, key] = target.split(' WHERE ');
    return db.prepare(`UPDATE ${table} SET inventory_purpose = 'personal', is_sample = 0, is_personal = 1 WHERE ${key} = ? AND account_id = ?`).bind(holding.id, accountId);
  }));
  return 'personal';
}

async function arriveOrderLine(deps: OnTheWayDeps, input: ArriveInput): Promise<Result> {
  const { db, accountId } = deps;
  const line = await db.prepare(`SELECT l.*, p.source_compass_entry_id FROM inventory_receipt_lines l
    JOIN products p ON p.id = l.product_id AND p.account_id = l.account_id WHERE l.id = ? AND l.account_id = ?`)
    .bind(input.id, accountId).first<Row>();
  if (!line) return refuse(404, 'This tea is no longer on the order');
  const already = await db.prepare('SELECT id FROM stock_ledger WHERE account_id = ? AND idempotency_key = ?').bind(accountId, input.key).first();
  const remaining = remainingReceiptQuantity(Number(line.expected_quantity), Number(line.received_quantity), Number(line.cancelled_quantity));
  if (!already && !remaining) return refuse(409, 'This tea already arrived');
  // More came than was ordered: the line expects what came, and the same money
  // bought more leaf. The order keeps its own words in items_json.
  const more = already ? 0 : input.quantity - remaining;
  if (more > 0) {
    const raised = await db.prepare(`UPDATE inventory_receipt_lines SET expected_quantity = expected_quantity + ?, updated_at = datetime('now')
      WHERE id = ? AND account_id = ? AND expected_quantity = ? AND received_quantity = ? AND cancelled_quantity = ?`)
      .bind(more, line.id, accountId, line.expected_quantity, line.received_quantity, line.cancelled_quantity).run();
    if (!raised.meta?.changes) return refuse(409, 'This order just changed. Look again before you put it in Stock.');
  }
  if (!already && line.intended_purpose !== 'sample') {
    const purpose = await landsIn(deps, await db.prepare('SELECT * FROM products WHERE id = ? AND account_id = ?').bind(line.product_id, accountId).first<Row>());
    if (purpose !== line.intended_purpose) await db.prepare('UPDATE inventory_receipt_lines SET intended_purpose = ? WHERE id = ? AND account_id = ?').bind(purpose, line.id, accountId).run();
  }
  const received = await deps.receiveLine(line.id, { quantity: input.quantity, idempotency_key: input.key });
  const value = await received.json() as Row;
  if (!received.ok) {
    if (more > 0) await db.prepare(`UPDATE inventory_receipt_lines SET expected_quantity = expected_quantity - ?, updated_at = datetime('now')
      WHERE id = ? AND account_id = ? AND received_quantity = ?`).bind(more, line.id, accountId, line.received_quantity).run();
    return { status: received.status, value };
  }
  if (input.rest === 'none' && Number(value.remaining_quantity) > 0) {
    const closed = await deps.cancelRest(line.id);
    if (!closed.ok) return { status: closed.status, value: await closed.json() as Row };
  }
  await closeCovered(deps, input.covers, line);
  const joined = line.unit === 'g' && line.intended_purpose !== 'sample' && line.source_compass_entry_id
    ? await joinLeftoverSample(deps, String(line.source_compass_entry_id), String(line.product_id), input.key) : 0;
  return { status: 200, value: { product_id: line.product_id, quantity: input.quantity, sample_grams_joined: joined } };
}

async function arriveProposal(deps: OnTheWayDeps, input: ArriveInput): Promise<Result> {
  const { db, accountId } = deps;
  const read = () => db.prepare('SELECT * FROM curate_receipt_proposals WHERE id = ? AND account_id = ?').bind(input.id, accountId).first<Row>();
  const before = await read();
  if (!before) return refuse(404, 'This arrival is gone');
  if (before.status === 'rejected') return refuse(409, 'This arrival was taken off the list');
  if (before.unit === 'unit' && !Number.isInteger(input.quantity)) return refuse(400, 'Pieces are whole numbers');
  const ordered = Number(before.quantity);
  const short = before.status === 'pending' ? ordered - input.quantity : 0;
  // The split is one write made before the receipt, so a request that dies part
  // way leaves two arrivals that still add up to what was ordered.
  const restId = input.rest === 'coming' && short > 0 ? crypto.randomUUID() : null;
  if (short !== 0) {
    const weigh = db.prepare(`UPDATE curate_receipt_proposals SET quantity = ?, updated_at = datetime('now') WHERE id = ? AND account_id = ? AND status = 'pending'`)
      .bind(input.quantity, before.id, accountId);
    await db.batch(restId ? [db.prepare(`INSERT INTO curate_receipt_proposals
        (id, account_id, compass_entry_id, import_id, import_item_id, product_id, batch_id, product_name, product_type,
         purpose, quantity, unit, acquisition_kind, acquisition_state, tracking_number, idempotency_key, proposed_by_user_id)
      SELECT ?, account_id, compass_entry_id, import_id, import_item_id, product_id, batch_id, product_name, product_type,
         purpose, ?, unit, acquisition_kind, acquisition_state, tracking_number, ?, ? FROM curate_receipt_proposals WHERE id = ? AND account_id = ? AND status = 'pending'`)
      .bind(restId, short, `curate:rest:${before.id}:${input.key}`, deps.userId, before.id, accountId), weigh] : [weigh]);
  }
  if (before.status === 'pending' && before.purpose !== 'sample') {
    const holding = before.product_id
      ? await db.prepare('SELECT * FROM products WHERE id = ? AND account_id = ?').bind(before.product_id, accountId).first<Row>()
      : before.compass_entry_id ? await compassHolding(db, accountId, await receiptHoldingTeaId(db, accountId, String(before.compass_entry_id))) as Row | null : null;
    const purpose = await landsIn(deps, holding);
    if (purpose !== before.purpose) await db.prepare(`UPDATE curate_receipt_proposals SET purpose = ? WHERE id = ? AND account_id = ? AND status = 'pending'`).bind(purpose, before.id, accountId).run();
  }
  const accepted = await deps.acceptProposal(before.id);
  const value = await accepted.json() as Row;
  if (!accepted.ok) {
    if (short !== 0) await db.batch([
      db.prepare(`DELETE FROM curate_receipt_proposals WHERE id = ? AND account_id = ? AND status = 'pending'`).bind(restId ?? '', accountId),
      db.prepare(`UPDATE curate_receipt_proposals SET quantity = ?, updated_at = datetime('now') WHERE id = ? AND account_id = ? AND status = 'pending'`)
        .bind(ordered, before.id, accountId),
    ]);
    return { status: accepted.status, value };
  }
  if (before.status === 'pending' && before.purpose !== 'sample' && before.compass_entry_id) await carryCost(deps, before, input.quantity, String(value.product_id));
  const joined = before.unit === 'g' && before.purpose !== 'sample' && before.compass_entry_id
    ? await joinLeftoverSample(deps, String(before.compass_entry_id), String(value.product_id), String(before.id)) : 0;
  return { status: 200, value: { product_id: value.product_id, quantity: input.quantity, sample_grams_joined: joined } };
}

/** The cost On the way showed (what was paid, else the price agreed) goes with the tea.
 *  Only onto a holding with no cost and nothing but this leaf, and never onto a tea the shop is showing: no customer price moves. */
async function carryCost(deps: OnTheWayDeps, arrival: Row, quantity: number, productId: string) {
  const { db, accountId } = deps;
  const entry = await db.prepare('SELECT * FROM tea_compass_entries WHERE id = ? AND account_id = ?').bind(arrival.compass_entry_id, accountId).first<Row>();
  if (!entry || arrival.acquisition_kind !== 'purchase') return;
  const cost = capturedHoldingFields(entry, arrival.unit === 'g' ? quantity : 1);
  if (cost.cost_amount == null || cost.quantity_purchased == null) return;
  const held = arrival.unit === 'g' ? 'stock_grams' : 'quantity_units';
  const put = await db.prepare(`UPDATE products SET cost_amount = ?, cost_currency = ?, cost_currency_source = 'stated', quantity_purchased = ?
    WHERE id = ? AND account_id = ? AND cost_amount IS NULL AND COALESCE(is_public, 0) = 0 AND ${held} = ?`)
    .bind(cost.cost_amount, cost.cost_currency, cost.quantity_purchased, productId, accountId, quantity).run();
  if (put.meta?.changes) await db.prepare(`UPDATE product_listings SET cost_amount = ?, cost_currency = ?, cost_currency_source = 'stated', quantity_purchased = ?
    WHERE legacy_product_id = ? AND account_id = ?`).bind(cost.cost_amount, cost.cost_currency, cost.quantity_purchased, productId, accountId).run();
}

/** A purchase noted in Curate and ordered at the shop is one parcel: closed, never deleted. */
async function closeCovered(deps: OnTheWayDeps, ids: string[], line: Row) {
  for (const id of ids) {
    await deps.db.prepare(`UPDATE curate_receipt_proposals SET status = 'rejected', reviewed_by_user_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ? AND account_id = ? AND status = 'pending' AND unit = ? AND (product_id = ? OR compass_entry_id = ?)`)
      .bind(deps.userId, id, deps.accountId, line.unit, line.product_id, line.source_compass_entry_id ?? '').run();
  }
}

/**
 * The last grams of the sample join the stock that arrived. A sample kept as
 * its own shelf holding is moved across; one kept only as a portion is added
 * once and its portion archived, so its tastings stay readable. A portion
 * nobody weighed adds nothing.
 */
export async function joinLeftoverSample(deps: OnTheWayDeps, entryId: string, productId: string, arrivalKey: string): Promise<number> {
  const { db, accountId } = deps;
  const portions = (await db.prepare(`SELECT s.id, s.grams, s.grams_known, s.status FROM tea_samples s
      JOIN tea_sample_sets ss ON ss.id = s.set_id AND ss.account_id = s.account_id
     WHERE s.account_id = ? AND s.compass_entry_id = ? AND s.archived_at IS NULL AND ss.archived = 0 AND ss.purpose = 'sourcing' ORDER BY s.id`)
    .bind(accountId, entryId).all<Row>()).results;
  const holdings = (await db.prepare(`SELECT id, stock_grams FROM products WHERE account_id = ? AND source_compass_entry_id = ? AND id <> ?
      AND COALESCE(inventory_purpose, CASE WHEN COALESCE(is_sample, 0) = 1 THEN 'sample' ELSE 'working' END) = 'sample'
      AND (COALESCE(stock_grams, 0) > 0 OR EXISTS (SELECT 1 FROM stock_ledger l WHERE l.account_id = products.account_id AND l.product_id = products.id)) ORDER BY id`)
    .bind(accountId, entryId, productId).all<Row>()).results;
  let joined = 0;
  const archive = (ids: string[], guard: string) => ids.map(id => db.prepare(`UPDATE tea_samples SET archived_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ? AND account_id = ? AND archived_at IS NULL AND EXISTS (SELECT 1 FROM products WHERE account_id = ? AND stock_movement_guard = ?)`)
    .bind(id, accountId, accountId, guard));
  for (const holding of holdings) {
    const grams = Number(holding.stock_grams);
    if (!(grams > 0)) continue; // Drunk to the last gram: its portion holds nothing more.
    const moved = await deps.move(String(holding.id), {
      movement_type: 'transfer', unit: 'g', quantity: grams, expected_balance: grams, destination_product_id: productId,
      idempotency_key: `sample-joins:${holding.id}:${arrivalKey}`, note: 'The rest of the sample joined the stock',
    }, guard => archive(portions.map(portion => String(portion.id)), guard));
    if (moved.status < 400) joined += grams;
  }
  // The shelf holding above was the same bag as its portion, so it is not added again.
  if (holdings.length) {
    if (portions.length && holdings.every(holding => !(Number(holding.stock_grams) > 0))) await db.batch(portions.map(portion =>
      db.prepare(`UPDATE tea_samples SET archived_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND account_id = ? AND archived_at IS NULL`).bind(portion.id, accountId)));
    return joined;
  }
  for (const portion of portions) {
    const grams = Number(portion.grams);
    if (portion.status === 'requested' || !Number(portion.grams_known) || !(grams > 0)) continue;
    const target = await db.prepare('SELECT COALESCE(stock_grams, 0) AS grams FROM products WHERE id = ? AND account_id = ?').bind(productId, accountId).first<Row>();
    if (!target) break;
    const added = await deps.move(productId, {
      movement_type: 'receipt', unit: 'g', quantity: grams, expected_balance: Number(target.grams),
      idempotency_key: `sample-joins:${portion.id}`, note: 'The rest of the sample joined the stock', source_compass_entry_id: entryId,
    }, guard => archive([String(portion.id)], guard));
    if (added.status < 400) joined += grams;
  }
  return joined;
}

/** Ordered or shipped, and the parcel's number, for an arrival noted in Curate. An order says both on
 *  the order itself. A number means it left; an emptied number is none, never ''. */
export async function setArrivalStep(db: D1Database, accountId: string, id: string, body: Row): Promise<Result> {
  const number = 'tracking_number' in body ? String(body.tracking_number ?? '').trim().slice(0, 120) || null : undefined;
  const step = body.step ?? (number ? 'in_transit' : undefined);
  if (step !== undefined && step !== 'ordered' && step !== 'in_transit') return refuse(400, 'step must be ordered or in_transit');
  if (step === undefined && number === undefined) return refuse(400, 'Give a step or a tracking number');
  const result = await db.prepare(`UPDATE curate_receipt_proposals SET acquisition_state = COALESCE(?, acquisition_state),
      tracking_number = CASE WHEN ? = 1 THEN ? ELSE tracking_number END, updated_at = datetime('now')
    WHERE id = ? AND account_id = ? AND status = 'pending'`)
    .bind(step ?? null, number === undefined ? 0 : 1, number ?? null, id, accountId).run();
  return result.meta?.changes ? { status: 200, value: { id } } : refuse(404, 'This tea is no longer on the way');
}

/** What reached the shelf from the way in the last sixty days, one line a tea, newest first. */
export async function readArrivedLately(db: D1Database, accountId: string): Promise<{ arrived: Row[] }> {
  const { results } = await db.prepare(`SELECT s.product_id, SUM(s.delta) AS quantity, MAX(s.created_at) AS arrived_at
      FROM stock_ledger s WHERE s.account_id = ? AND s.delta > 0 AND s.created_at > datetime('now', '-60 days')
       AND (s.receipt_proposal_id IS NOT NULL OR s.inventory_receipt_line_id IS NOT NULL)
     GROUP BY s.product_id ORDER BY arrived_at DESC, s.product_id LIMIT 200`).bind(accountId).all<Row>();
  return { arrived: results };
}

/**
 * What one tea on an order cost in all, said after it was ordered (Stock's
 * Spending, Adrian 2026-12-26). It is written on the order's own line, so On
 * the way, Spending and the tea's cost on arrival all read the same figure. A
 * tea already on the shelf keeps the cost it has: no price moves.
 */
export async function setLineCost(db: D1Database, accountId: string, lineId: string, body: Row): Promise<Result> {
  const { amount } = body;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return refuse(400, 'Say what it cost. 0 is free.');
  const currency = canonicalCurrency(typeof body.currency === 'string' ? body.currency : null);
  if (!currency || currency === 'UNK') return refuse(400, 'Say which money it was paid in');
  const line = await db.prepare('SELECT receipt_id FROM inventory_receipt_lines WHERE id = ? AND account_id = ?').bind(lineId, accountId).first<Row>();
  if (!line) return refuse(404, 'This tea is no longer on the order');
  await db.prepare(`UPDATE inventory_receipt_lines SET original_cost_amount = ?, original_cost_currency = ?, original_unit_cost = ? / expected_quantity,
      original_cost_amount_exact = NULL, original_unit_cost_exact = NULL, updated_at = datetime('now') WHERE id = ? AND account_id = ?`)
    .bind(amount, currency, amount, lineId, accountId).run();
  // The order's recorded dollars follow once every tea on it is priced, and are never a total with a blank in it.
  const lines = (await db.prepare('SELECT original_cost_amount AS amount, original_cost_currency AS currency FROM inventory_receipt_lines WHERE receipt_id = ? AND account_id = ?')
    .bind(line.receipt_id, accountId).all<Row>()).results;
  const rates = (await db.prepare('SELECT currency, rate_to_usd AS rateToUSD FROM exchange_rates').all<{ currency: string; rateToUSD: number }>()).results;
  let usd: number | null = 0;
  for (const each of lines) {
    const rate = each.currency === 'USD' ? 1 : rateToUsd(rates, each.currency);
    usd = usd === null || each.amount == null || (Number(each.amount) !== 0 && !rate) ? null : usd + Number(each.amount) / (rate || 1);
  }
  if (usd !== null) await db.prepare(`UPDATE purchase_orders SET total_usd = ?, updated_at = datetime('now') WHERE receipt_id = ? AND account_id = ?`)
    .bind(Math.round(usd * 100) / 100, line.receipt_id, accountId).run();
  return { status: 200, value: { id: lineId, amount, currency } };
}
