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
import type { TeaPurchaseStatus } from '../../../shared/needsYou/teaPath';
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

/** A chosen tea that is not in Stock yet, read from its purchase status and the orders on this device. */
export function nextOrderFacts(entry: { id: string; vendorName?: string | null }, status: TeaPurchaseStatus, transactions: readonly LedgerTransaction[]): NextOrderFacts {
  const purchases = transactions.filter(tx => tx.direction === 'purchase' && lineOf(tx, entry.id));
  const supplierOf = (tx: LedgerTransaction | undefined) => tx?.counterpartyName?.trim() || entry.vendorName?.trim() || undefined;
  if (status === 'draft') {
    const draft = purchases.find(tx => tx.status === 'draft');
    return { stage: 'next', supplier: supplierOf(draft), ...amountOf(draft && lineOf(draft, entry.id)) };
  }
  if (status === 'ordered' || status === 'partially_received') {
    const placed = purchases.find(tx => tx.status === 'confirmed');
    return { stage: 'way', supplier: supplierOf(placed), orderedOn: shortDay(placed?.updatedAt), ...amountOf(placed && lineOf(placed, entry.id)) };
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
 */
export function addToNextOrder(entryId: string, grams: number): string | null {
  const txId = addTeaToDraftOrder(entryId);
  if (!txId) return null;
  const ledger = useLedgerStore.getState();
  const line = ledger.transactions.find(tx => tx.id === txId)?.items.find(item => item.compassEntryId === entryId);
  if (!line) return null;
  if (line.priceIsPerGram) ledger.updateLineItem(txId, line.id, { quantityGrams: grams });
  else ledger.updateLineItem(txId, line.id, { quantityUnits: Math.max(1, Math.round(grams / (line.unitWeightGrams || grams))) });
  return txId;
}

/** Takes the tea off the draft order. It is still wanted: only the amount is gone. */
export function takeOffNextOrder(entryId: string): void {
  removeTeaFromDraftOrders(entryId);
  useTeaCompassStore.getState().updateEntry(entryId, { decision: 'selected' });
}
