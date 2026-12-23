// The amounts a seller can put on an invoice line, and what each costs: the
// shop's own rungs with the seller's extras (a sample, half a cake, two cakes,
// all that is left), priced on the shop's curve at the line's rate, as the
// cart prices it (Adrian, 2026-11-29). Teaware is so much each. One list for
// the line row and the invoice grid.
import { productToInventoryItem } from '../utils';
import { buildTeaAmountCells } from '../../components/shop/alcove/TeaAmountList';
import type { WeighOption } from '../../components/shop/TeaWeighControl';
import { teaAmountTotalUsd } from '../../lib/shopPurchase';
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';

/** An amount in words: "3 pieces" or "50 g". */
export const amountWords = (quantity: number, unit: 'g' | 'pcs') => unit === 'pcs' ? `${quantity} ${quantity === 1 ? 'piece' : 'pieces'}` : `${Number(quantity.toFixed(2))} g`;

const pieceLabel = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;

/** The shop's own tea at this line's rate and the seller's stock. */
export function invoiceShopItem(tea: EligibleQuickInvoiceSuggestion, rate: number) {
  return {
    ...productToInventoryItem(tea.product), exactPackPriceUsd: undefined, ordersPaused: false,
    price_per_gram: String(rate), stock_g: Math.max(0, tea.eligibility.available_quantity),
  };
}

/** What `amount` of this tea costs at `rate`: the shop's curve for a tea on it, else amount times rate. */
export function invoiceAmountTotal(tea: EligibleQuickInvoiceSuggestion, rate: number, amount: number, curve = true): number {
  return tea.unit === 'pcs' || !curve ? amount * rate : teaAmountTotalUsd(invoiceShopItem(tea, rate), rate, amount);
}

/** Every amount offered for this tea at `rate`; a typed `quantity` the list lacks shows as itself. */
export function invoiceAmountOptions(tea: EligibleQuickInvoiceSuggestion, rate: number, quantity?: number, curve = true): WeighOption[] {
  const left = Math.max(0, tea.eligibility.available_quantity);
  const total = (amount: number) => invoiceAmountTotal(tea, rate, amount, curve);
  const list: WeighOption[] = tea.unit === 'pcs'
    ? Array.from({ length: Math.max(1, Math.min(left, 6)) }, (_, i) => ({ grams: i + 1, totalUsd: total(i + 1), label: pieceLabel(i + 1) }))
    : buildTeaAmountCells({
        item: invoiceShopItem(tea, rate), pricePerGram: rate, maxGrams: left, seller: true,
        onChoose: () => undefined, onCustom: () => undefined,
      }).flatMap(cell => cell.chooseGrams ? [{ grams: cell.chooseGrams, totalUsd: total(cell.chooseGrams), label: /^\d+g$/.test(cell.label) ? undefined : cell.label }] : []);
  if (quantity && quantity > 0 && !list.some(o => o.grams === quantity)) {
    list.push({ grams: quantity, totalUsd: total(quantity), label: tea.unit === 'pcs' ? pieceLabel(quantity) : undefined });
    list.sort((a, b) => a.grams - b.grams);
  }
  return list;
}

/** The amount a tea starts at: 50 g when offered, else the first rung; one piece for teaware. */
export function invoiceStartAmount(tea: EligibleQuickInvoiceSuggestion): number {
  if (tea.unit === 'pcs') return 1;
  const options = invoiceAmountOptions(tea, tea.price ?? 0);
  return options.find(o => o.grams === 50)?.grams ?? options[0]?.grams ?? 50;
}

/**
 * One tea on several lines (two prices), told to be `amount` in all: each keeps
 * its own amount, the last takes what is added, and what is taken away comes off the end.
 */
export function spreadAmount(quantities: number[], amount: number): number[] {
  let rest = amount;
  return quantities.map((quantity, at) => {
    const take = at === quantities.length - 1 ? rest : Math.min(quantity, rest);
    rest = Number((rest - take).toFixed(6));
    return take;
  });
}
