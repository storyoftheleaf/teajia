// The invoice being built in the preview: its lines, its number and its
// total. The line shape and the pricing are the New Invoice sheet's own
// (QuickLineItem, lineTotalUsd), so any option can be wired to its save.
import React, { createContext, useContext, useMemo, useState } from 'react';
import type { EligibleQuickInvoiceSuggestion } from '../../../admin/components/QuickInvoiceModal';
import { productToInventoryItem } from '../../../admin/utils';
import { buildTeaAmountCells } from '../../../components/shop/alcove/TeaAmountList';
import type { WeighOption } from '../../../components/shop/TeaWeighControl';
import { teaAmountTotalUsd } from '../../../lib/shopPurchase';
import { NEW_INVOICE_NUMBER, OPEN_INVOICES, teaByCode, teaById, type OpenInvoice } from './fixtures';

export interface DraftLine {
  id: string;
  name: string;
  productId?: string;
  quantity: number;
  unit: 'g' | 'pcs';
  price: number | null;
  curve?: boolean;
  /** Already on the opened invoice before this visit. */
  saved?: boolean;
}

type Tea = EligibleQuickInvoiceSuggestion;
const pieces = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;
export const amountWords = (quantity: number, unit: 'g' | 'pcs') => unit === 'pcs' ? pieces(quantity) : `${quantity} g`;
export const money = (usd: number | null) => usd === null ? '—' : `$${Number.isInteger(usd) ? usd : usd.toFixed(2)}`;
export const rateWords = (tea: Tea) => tea.price === null ? '—' : tea.unit === 'pcs' ? `$${tea.price} each` : `$${tea.price.toFixed(2)} a gram`;
export const leftWords = (tea: Tea) => {
  const left = tea.eligibility.available_quantity;
  return left <= 0 ? 'none left' : tea.unit === 'pcs' ? `${left} left` : `${left} g left`;
};

/** The shop's own tea at this rate and the seller's stock, as InvoiceLineRow builds it. */
export function shopItem(tea: Tea, rate = tea.price ?? 0) {
  return {
    ...productToInventoryItem(tea.product), exactPackPriceUsd: undefined, ordersPaused: false,
    price_per_gram: String(rate), stock_g: Math.max(0, tea.eligibility.available_quantity),
  };
}

export function totalFor(tea: Tea, rate: number, amount: number) {
  return tea.unit === 'pcs' ? amount * rate : teaAmountTotalUsd(shopItem(tea, rate), rate, amount);
}

/** The amounts a seller can pick for this tea: the shop's rungs and the seller's extras (InvoiceLineRow's list). */
export function amountOptions(tea: Tea, rate = tea.price ?? 0): WeighOption[] {
  const left = Math.max(0, tea.eligibility.available_quantity);
  if (tea.unit === 'pcs') {
    return Array.from({ length: Math.max(1, Math.min(left, 6)) }, (_, i) => ({ grams: i + 1, totalUsd: (i + 1) * rate, label: pieces(i + 1) }));
  }
  return buildTeaAmountCells({ item: shopItem(tea, rate), pricePerGram: rate, maxGrams: left, seller: true, onChoose: () => undefined, onCustom: () => undefined })
    .flatMap(cell => cell.chooseGrams ? [{ grams: cell.chooseGrams, totalUsd: totalFor(tea, rate, cell.chooseGrams), label: /^\d+g$/.test(cell.label) ? undefined : cell.label }] : []);
}

/** The amount a tea starts at: 50 g when it is offered, one piece for teaware. */
export function startAmount(tea: Tea) {
  if (tea.unit === 'pcs') return 1;
  const options = amountOptions(tea);
  return options.find(o => o.grams === 50)?.grams ?? options[0]?.grams ?? 50;
}

export function lineTotal(line: DraftLine): number | null {
  if (line.price === null) return null;
  const tea = line.productId ? teaById.get(line.productId) : undefined;
  return tea && line.curve ? totalFor(tea, line.price, line.quantity) : line.quantity * line.price;
}

let seq = 0;
const teaLine = (tea: Tea, quantity: number, price = tea.price, saved = false): DraftLine => ({
  id: `l${++seq}`, name: tea.name, productId: tea.productId, quantity, unit: tea.unit, price, curve: true, saved,
});

interface Draft {
  number: string;
  customer: string;
  /** Set when an unpaid invoice was opened by its number. */
  opened: OpenInvoice | null;
  lines: DraftLine[];
  total: number;
  /** Lines added on this visit (all of them on a new invoice). */
  fresh: number;
  /** The amount of a tea on the invoice, or 0. */
  onInvoice: (productId: string) => number;
  addTea: (tea: Tea, quantity: number, price?: number | null) => void;
  addByHand: (name: string, quantity: number, price: number) => void;
  setQuantity: (id: string, quantity: number) => void;
  setPrice: (id: string, price: number | null) => void;
  remove: (id: string) => void;
  open: (number: string) => boolean;
  startNew: () => void;
}

const DraftContext = createContext<Draft | null>(null);
export const useDraft = () => useContext(DraftContext)!;

/** "7", "#7", "tjb-7" or "TJB-00007" as the invoice's number, or null. */
export function readInvoiceNumber(text: string): string | null {
  const match = /^\s*(?:tjb[-\s]?|#)?0*(\d{1,5})\s*$/i.exec(text);
  return match ? `TJB-${match[1].padStart(5, '0')}` : null;
}

export const DraftProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [opened, setOpened] = useState<OpenInvoice | null>(null);
  const value = useMemo<Draft>(() => ({
    number: opened?.number ?? NEW_INVOICE_NUMBER,
    customer: opened?.customer ?? 'Mei Lin',
    opened, lines,
    total: lines.reduce((sum, line) => sum + (lineTotal(line) ?? 0), 0),
    fresh: lines.filter(line => !line.saved).length,
    onInvoice: productId => lines.filter(line => line.productId === productId).reduce((sum, line) => sum + line.quantity, 0),
    // The same tea added again at the same price grows its line.
    addTea: (tea, quantity, price = tea.price) => setLines(list => {
      const same = list.find(line => line.productId === tea.productId && line.price === price && !line.saved);
      return same ? list.map(line => line === same ? { ...line, quantity: line.quantity + quantity } : line) : [...list, teaLine(tea, quantity, price)];
    }),
    addByHand: (name, quantity, price) => setLines(list => [...list, { id: `l${++seq}`, name, quantity, unit: 'pcs', price }]),
    setQuantity: (id, quantity) => setLines(list => list.map(line => line.id === id ? { ...line, quantity } : line)),
    setPrice: (id, price) => setLines(list => list.map(line => line.id === id ? { ...line, price } : line)),
    remove: id => setLines(list => list.filter(line => line.id !== id)),
    open: number => {
      const found = OPEN_INVOICES.find(invoice => invoice.number === number);
      if (!found) return false;
      setOpened(found);
      setLines(found.lines.flatMap(line => { const tea = teaByCode(line.code); return tea ? [teaLine(tea, line.grams, tea.price, true)] : []; }));
      return true;
    },
    startNew: () => { setOpened(null); setLines([]); },
  }), [lines, opened]);
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
};
