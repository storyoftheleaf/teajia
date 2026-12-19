/**
 * Undo a stock change for a short while after it (Adrian, 2026-12-04: "if I
 * say deduct this much, I have a certain amount of time that I could
 * undeduct it, in case I put the wrong number").
 *
 * One rule, read by the worker (which enforces it) and by Manage's Change
 * stock panel (which shows the Undo line):
 * - only a change made in the Change stock panel (a typed movement), never a
 *   paid invoice, a sale, a receipt from Curate or a transfer, which have their
 *   own way back (void_invoice, reject the arrival, transfer back);
 * - only the tea's latest change, so nothing that happened after it is undone
 *   with it;
 * - only within UNDO_WINDOW_MINUTES of the change;
 * - never an undo itself.
 *
 * The undo is a new movement the other way, at the same place, with reason
 * UNDO, so the history keeps both lines.
 */

export const UNDO_WINDOW_MINUTES = 15;
export const UNDO_REASON = 'UNDO';

/** Typed movements that the panel records and that can be undone. */
const UNDOABLE_TYPES = new Set(['receipt', 'sample_use', 'gift', 'waste', 'return', 'recount']);

export interface UndoableRow {
  reason: string | null;
  movement_type: string | null;
  delta: number | string;
  created_at: string | null;
  source_invoice_id?: string | null;
  /** Set on a receipt received against an incoming line, or tied to a Curate field note: those have their own way back. */
  inventory_receipt_line_id?: string | null;
  source_compass_entry_id?: string | null;
}

/** D1's datetime('now') is "YYYY-MM-DD HH:MM:SS" in UTC; ISO strings pass through. */
export function ledgerTime(value: string | null | undefined): number {
  if (!value) return NaN;
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? `${value.replace(' ', 'T')}Z` : value;
  return Date.parse(iso);
}

/** When the chance to undo this change ends (ms), or null when it cannot be undone at all. */
export function undoEndsAt(row: UndoableRow): number | null {
  if (!row.movement_type || !UNDOABLE_TYPES.has(row.movement_type)) return null;
  if (row.reason !== row.movement_type.toUpperCase()) return null;
  if (row.source_invoice_id || row.inventory_receipt_line_id || row.source_compass_entry_id) return null;
  if (!Number(row.delta)) return null;
  const at = ledgerTime(row.created_at);
  if (!Number.isFinite(at)) return null;
  return at + UNDO_WINDOW_MINUTES * 60_000;
}

export type UndoRefusal = 'not_undoable' | 'undo_expired' | 'not_latest';

/** Can this change be undone now? `isLatest`: no later change to the same tea. */
export function undoRefusal(row: UndoableRow, now: number, isLatest: boolean): UndoRefusal | null {
  const ends = undoEndsAt(row);
  if (ends === null) return 'not_undoable';
  if (now > ends) return 'undo_expired';
  if (!isLatest) return 'not_latest';
  return null;
}

export const UNDO_MESSAGES: Record<UndoRefusal, string> = {
  not_undoable: 'This change cannot be undone here.',
  undo_expired: `Undo lasts ${UNDO_WINDOW_MINUTES} minutes. Recount the tea instead.`,
  not_latest: 'The stock changed again since. Recount the tea instead.',
};

/** The movement that takes a change back: the same amount the other way. */
export function undoMovement(row: UndoableRow): { movement_type: 'return' | 'waste'; quantity: number } {
  const delta = Number(row.delta);
  return { movement_type: delta < 0 ? 'return' : 'waste', quantity: Math.abs(delta) };
}
