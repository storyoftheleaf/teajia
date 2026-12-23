/**
 * A wanted tea and the supplier's next order (Adrian, 2026-11-30: "If I say
 * that I want it, it doesn't mean I put in an order necessarily... Maybe this
 * thing shifts to how much of it I want."). Wanting a tea is not ordering it:
 * he says how much, it goes on that supplier's draft order through Buy's own
 * door (`addTeaToDraftOrder`), and it reaches Stock only when the order's
 * arrival is approved. Nothing here keeps an order of its own.
 */
import type { LedgerLineItem, LedgerTransaction } from '../../lib/ledgerStore';
import { useLedgerStore } from '../../lib/ledgerStore';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import type { LogisticsOrder, LogisticsShipment, LogisticsShipmentLine } from '../../lib/logisticsTypes';
import type { TeaPurchaseStatus } from '../../../shared/needsYou/teaPath';
import { PIECE_FORMS } from './curateV2Model';
import { lineGrams } from './orderArrivals';
import { addTeaToDraftOrder, removeTeaFromDraftOrders } from './orderBuy';

/** Where a wanted tea stands: no amount yet, on the draft order, or ordered and not here yet. */
export type NextOrderStage = 'wanted' | 'next' | 'way';

export interface NextOrderFacts {
  stage: NextOrderStage;
  /** The grams on the order's line, when the line says them. */
  grams?: number;
  /** Pieces, for a line with no weight (teaware, a cake of unknown weight). */
  pieces?: number;
  supplier?: string;
  /** The day the order was placed, as "28 Nov". */
  orderedOn?: string;
  /** Where an ordered tea is on its way here, once the shop has a route for its order. */
  leg?: OrderLegFacts;
}

/** The leg an ordered tea is on: going to the forwarder, waiting there, travelling here, here. */
export type OrderLeg = 'to-forwarder' | 'at-forwarder' | 'travelling' | 'landed';

export interface OrderLegFacts {
  leg: OrderLeg;
  /** How far along the supplier, boat, you mark is lit: 1 to 4. */
  reach: 1 | 2 | 3 | 4;
  /** The card's words, with no full stop. Placeholders: the names are Adrian's to give. */
  words: string;
}

/**
 * The shop's own rows for one ordered tea, as `/api/logistics` gives them:
 * the order's leg to the forwarder (`purchase_logistics`), and the shipment
 * from the forwarder (`logistics_shipments`) with this tea's line on it.
 */
export interface OrderLegRows {
  order?: Pick<LogisticsOrder, 'inbound_courier' | 'inbound_tracking_number' | 'logistics_arrived_at'> | null;
  shipment?: Pick<LogisticsShipment, 'state' | 'mode' | 'eta'> | null;
  line?: Pick<LogisticsShipmentLine, 'quantity' | 'received_quantity'> | null;
  /** The route the order was placed for, when no shipment says it yet. */
  route?: 'air' | 'sea';
}

/** The three headings a chosen tea moves through. Placeholders: the names are Adrian's to give. */
export const ORDER_STAGES: ReadonlyArray<{ stage: NextOrderStage; id: string; title: string }> = [
  { stage: 'wanted', id: 'stock', title: 'Wanted' },
  { stage: 'next', id: 'order-next', title: 'On your next order' },
  { stage: 'way', id: 'order-way', title: 'Ordered, on its way' },
];

const lineOf = (tx: LedgerTransaction, entryId: string) => tx.items.find(item => item.compassEntryId === entryId);

const amountOf = (line: LedgerLineItem | undefined): Pick<NextOrderFacts, 'grams' | 'pieces'> => {
  if (!line) return {};
  const grams = lineGrams(line);
  return grams != null ? { grams } : line.quantityUnits ? { pieces: line.quantityUnits } : {};
};

const shortDay = (iso: string | undefined): string | undefined => {
  const when = iso ? new Date(iso) : null;
  return when && !Number.isNaN(when.getTime()) ? when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : undefined;
};

const carrier = (mode: 'air' | 'sea' | undefined) => mode === 'air' ? 'plane' : mode === 'sea' ? 'boat' : '';

/** "SF …4821": the courier and the end of its tracking number, whichever of the two is known. */
function parcelWords(courier: string | null | undefined, tracking: string | null | undefined): string {
  const number = tracking?.trim() ?? '';
  const tail = number.length > 4 ? `…${number.slice(-4)}` : number;
  return [courier?.trim(), tail].filter(Boolean).join(' ');
}

/**
 * Where an ordered tea is, in the card's words. Null when the shop has no
 * route for its order yet, so the card keeps saying only that it is ordered.
 * A cancelled shipment is no shipment: the tea is back at the forwarder.
 */
export function orderLeg(rows: OrderLegRows | null | undefined): OrderLegFacts | null {
  const order = rows?.order ?? null;
  const shipment = rows?.shipment && rows.shipment.state !== 'cancelled' ? rows.shipment : null;
  if (!order && !shipment) return null;
  const line = rows?.line;
  if (shipment?.state === 'received' || (shipment && line && line.quantity > 0 && line.received_quantity >= line.quantity)) {
    return { leg: 'landed', reach: 4, words: 'Landed, ready to review' };
  }
  if (shipment?.state === 'in_transit' || shipment?.state === 'partially_received') {
    const due = shortDay(shipment.eta ?? undefined);
    return { leg: 'travelling', reach: 3, words: `On the ${carrier(shipment.mode)}${due ? `, due ${due}` : ''}` };
  }
  if (shipment || order?.logistics_arrived_at) {
    const waitsFor = carrier(shipment?.mode ?? rows?.route);
    return { leg: 'at-forwarder', reach: 2, words: `At the forwarder${waitsFor ? `, waiting for the ${waitsFor}` : ''}` };
  }
  const parcel = parcelWords(order?.inbound_courier, order?.inbound_tracking_number);
  return { leg: 'to-forwarder', reach: 1, words: `To the forwarder${parcel ? `, ${parcel}` : ''}` };
}

const SHIPMENT_REACH: Record<LogisticsShipment['state'], number> = { cancelled: -1, draft: 0, in_transit: 1, partially_received: 1, received: 2 };

/**
 * One purchase order's rows picked out of the shop's logistics list. A tea
 * split over several shipments is said to be where its slowest part is.
 */
export function orderLegRows(tracking: { orders: readonly LogisticsOrder[]; shipments: readonly LogisticsShipment[] } | null | undefined, purchaseId: string | undefined, productId?: string | null, route?: 'air' | 'sea'): OrderLegRows | null {
  if (!tracking || !purchaseId) return null;
  const order = tracking.orders.find(row => row.purchase_id === purchaseId) ?? null;
  const lineOn = (shipment: LogisticsShipment) => {
    const lines = shipment.lines.filter(row => row.purchase_id === purchaseId);
    return (productId ? lines.find(row => row.product_id === productId) : undefined) ?? (productId && lines.length > 1 ? undefined : lines[0]);
  };
  const reachOf = (shipment: LogisticsShipment) => {
    const line = lineOn(shipment)!;
    return line.quantity > 0 && line.received_quantity >= line.quantity ? 2 : Math.min(SHIPMENT_REACH[shipment.state], 1);
  };
  const shipment = tracking.shipments.filter(row => row.state !== 'cancelled' && lineOn(row))
    .sort((a, b) => reachOf(a) - reachOf(b))[0] ?? null;
  return order || shipment ? { order, shipment, line: shipment ? lineOn(shipment) : null, route } : null;
}

/** A chosen tea that is not in Stock yet, read from its purchase status and the orders on this device. */
export function nextOrderFacts(entry: { id: string; vendorName?: string | null; draftProductId?: string | null }, status: TeaPurchaseStatus, transactions: readonly LedgerTransaction[], tracking?: Parameters<typeof orderLegRows>[0]): NextOrderFacts {
  const purchases = transactions.filter(tx => tx.direction === 'purchase' && lineOf(tx, entry.id));
  const supplierOf = (tx: LedgerTransaction | undefined) => tx?.counterpartyName?.trim() || entry.vendorName?.trim() || undefined;
  if (status === 'draft') {
    const draft = purchases.find(tx => tx.status === 'draft');
    return { stage: 'next', supplier: supplierOf(draft), ...amountOf(draft && lineOf(draft, entry.id)) };
  }
  if (status === 'ordered' || status === 'partially_received') {
    const placed = purchases.find(tx => tx.status === 'confirmed');
    const leg = orderLeg(orderLegRows(tracking, placed?.purchaseOrderId, (placed && lineOf(placed, entry.id)?.productId) ?? entry.draftProductId, placed?.shipMode));
    return { stage: 'way', supplier: supplierOf(placed), orderedOn: shortDay(placed?.updatedAt), ...amountOf(placed && lineOf(placed, entry.id)), ...(leg ? { leg } : {}) };
  }
  return { stage: 'wanted', supplier: entry.vendorName?.trim() || undefined };
}

/** "200 g", "1 piece"; empty when the line says no amount. */
export function orderAmountWords(facts: Pick<NextOrderFacts, 'grams' | 'pieces'>): string {
  if (facts.grams != null) return `${facts.grams.toLocaleString('en-US')} g`;
  if (facts.pieces != null) return `${facts.pieces} ${facts.pieces === 1 ? 'piece' : 'pieces'}`;
  return '';
}

/** A typed amount as grams, or null when it is not an amount. */
export function typedGrams(text: string): number | null {
  const grams = Number(text.trim().replace(/,/g, ''));
  return text.trim() && Number.isFinite(grams) && grams > 0 ? Math.round(grams * 100) / 100 : null;
}

/**
 * Puts the tea on its supplier's draft order for this many grams, or changes
 * the amount when it is already there. A tea priced by the piece is ordered in
 * whole pieces: the grams become the nearest number of them, never fewer than one.
 * `unit` says the amount is already a number of pieces.
 */
export function addToNextOrder(entryId: string, amount: number, unit: 'g' | 'unit' = 'g'): string | null {
  const txId = addTeaToDraftOrder(entryId);
  if (!txId) return null;
  const ledger = useLedgerStore.getState();
  const line = ledger.transactions.find(tx => tx.id === txId)?.items.find(item => item.compassEntryId === entryId);
  if (!line) return null;
  // A loose tea nobody has priced yet stands on the order as one piece of no weight. Grams said are grams kept.
  const loose = line.unpriced && !line.unitWeightGrams && line.type !== 'Teaware' && !PIECE_FORMS.includes(line.form ?? '');
  if (unit === 'g' && loose) ledger.updateLineItem(txId, line.id, { priceIsPerGram: true, quantityGrams: amount, quantityUnits: undefined });
  else if (unit === 'g' && line.priceIsPerGram) ledger.updateLineItem(txId, line.id, { quantityGrams: amount });
  else ledger.updateLineItem(txId, line.id, { quantityUnits: Math.max(1, Math.round(unit === 'unit' ? amount : amount / (line.unitWeightGrams || amount))) });
  return txId;
}

/** Takes the tea off the draft order. It is still wanted: only the amount is gone. */
export function takeOffNextOrder(entryId: string): void {
  removeTeaFromDraftOrders(entryId);
  useTeaCompassStore.getState().updateEntry(entryId, { decision: 'selected' });
}
