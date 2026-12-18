import { useEffect, useMemo, useRef } from 'react';
import type { Product } from '../../../types';
import type { FormPricingChanges } from './FormPricingSheet';
import { plainKey, useShortcutList, useShortcuts, type Shortcut } from '../../../../lib/shortcuts';
import { clearUndo, pushUndo } from '../../../../lib/undo';

// Stock's keys (Adrian, 2026-12-18): one key to search, the arrows through the
// teas, Enter to open one, and the right-click menu's moves on a key each. The
// ? sheet lists them (src/lib/shortcuts.ts).

const ROWS = '[data-testid="inventory-scroll"] tr[data-product-id]';

/** The tea whose line has the keyboard, if any. */
export function focusedTeaId(): string | null {
  return (document.activeElement as HTMLElement | null)?.closest?.('tr[data-product-id]')?.getAttribute('data-product-id') ?? null;
}

/** Move the keyboard to the next or previous tea line, and keep it in view. */
export function stepTea(by: 1 | -1): void {
  const lines = [...document.querySelectorAll<HTMLElement>(ROWS)];
  if (!lines.length) return;
  const at = lines.findIndex(line => line.contains(document.activeElement));
  const next = lines[at < 0 ? (by > 0 ? 0 : lines.length - 1) : Math.max(0, Math.min(lines.length - 1, at + by))];
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: 'nearest' });
}

const FIELD_WORDS: Partial<Record<keyof Product, string>> = {
  productName: 'Name', givenName: 'Shop name', vendor: 'Supplier', vendorId: 'Supplier', costAmount: 'Price',
  costCurrency: 'Currency', quantityPurchased: 'Amount bought', type: 'Type', isPublic: 'Shown', shownInShop: 'In the shop',
  isFeatured: 'Featured', shippingRatePerKg: 'Freight',
};

/** "Price of Lao Ban Zhang", said after ⌘Z. */
export function editUndoLabel(tea: Pick<Product, 'givenName' | 'productName'>, field: keyof Product): string {
  const spaced = String(field).replace(/([A-Z])/g, ' $1').toLowerCase();
  const word = FIELD_WORDS[field] ?? spaced.charAt(0).toUpperCase() + spaced.slice(1);
  return `${word} of ${tea.givenName || tea.productName}`;
}

export function useStockKeys(enabled: boolean, panelOpen: boolean, act: {
  search: () => void; add: () => void; sale: (id: string | null) => void; remove: (id: string) => void;
}): void {
  const keys: Shortcut[] = [
    { keys: ['/'], label: 'Search Stock', match: plainKey('/'), run: act.search },
    { keys: ['↓', 'J'], label: 'Next tea', match: plainKey('ArrowDown', 'j'), run: () => stepTea(1) },
    { keys: ['↑', 'K'], label: 'Previous tea', match: plainKey('ArrowUp', 'k'), run: () => stepTea(-1) },
    { keys: ['N'], label: 'Add a tea', match: plainKey('n'), run: act.add },
    { keys: ['S'], label: 'Quick sale', match: plainKey('s'), run: () => act.sale(focusedTeaId()) },
    { keys: ['⌫'], label: 'Delete the chosen tea…', match: plainKey('Backspace', 'Delete'), run: () => { const id = focusedTeaId(); if (id) act.remove(id); } },
  ];
  // The open tea's panel answers its own arrows; the list keys rest meanwhile.
  useShortcuts('Stock', keys, enabled && !panelOpen);
  useShortcutList('Stock', [
    { keys: ['↵'], label: 'Open the chosen tea' },
    { keys: ['Right-click'], label: 'Everything for one tea' },
    { keys: ['Esc'], label: 'Close' },
  ], enabled);
}

type FieldSave = (id: string, field: keyof Product, value: unknown, options?: { throwOnError?: boolean; noUndo?: boolean }) => Promise<void>;
type PricingSave = (id: string, changes: FormPricingChanges, options?: { noUndo?: boolean }) => Promise<void>;

/** Stock's ⌘Z steps (src/lib/undo.ts). Each step calls the newest save, set on
 *  `saves` every render, and they all leave with Stock. */
export function useStockUndo() {
  const saves = useRef<{ field?: FieldSave; pricing?: PricingSave }>({});
  useEffect(() => () => clearUndo('stock'), []);
  return useMemo(() => {
    const put: FieldSave = (...args) => saves.current.field?.(...args) ?? Promise.resolve();
    return {
      saves,
      /** One field saved: typing into it is one step, back to before the first save. */
      field(tea: Product | undefined, field: keyof Product, value: unknown) {
        if (!tea || tea[field] === value) return;
        const before = tea[field] ?? null;
        pushUndo({ scope: 'stock', mergeKey: `${tea.id}:${String(field)}`, label: editUndoLabel(tea, field),
          undo: () => put(tea.id, field, before, { throwOnError: true, noUndo: true }) });
      },
      /** The price sheet saved several fields at once: they go back together. */
      pricing(tea: Product | undefined, changes: FormPricingChanges) {
        if (!tea) return;
        const back = Object.fromEntries(Object.keys(changes).map(field => [field, (tea as unknown as Record<string, unknown>)[field] ?? null])) as FormPricingChanges;
        pushUndo({ scope: 'stock', label: editUndoLabel(tea, 'costAmount'), undo: () => saves.current.pricing?.(tea.id, back, { noUndo: true }) });
      },
      /** A move to another supplier: its card and its name go back together. */
      move(tea: Product | undefined) {
        if (!tea) return;
        pushUndo({ scope: 'stock', label: `Move of ${tea.givenName || tea.productName}`, undo: async () => {
          await put(tea.id, 'vendorId', tea.vendorId ?? null, { throwOnError: true, noUndo: true });
          await put(tea.id, 'vendor', tea.vendor ?? null, { throwOnError: true, noUndo: true });
        } });
      },
    };
  }, []);
}
