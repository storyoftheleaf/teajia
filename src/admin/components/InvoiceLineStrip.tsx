// One line of an invoice being made, as a single strip: amount, name, total
// (Adrian picked Fable's option 3, 2026-12-06). Tapping it opens it in place
// with every amount the tea offers, its price a gram or each (the override,
// with the shop's own price beside it once changed), and Remove.
import React, { useMemo } from 'react';
import { Button } from '../../components/shared/Button';
import { enteredNumber } from '../productUpdatePayload';
import { fmtShopPrice } from '../../utils/formatNumber';
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';
import { invoiceAmountOptions } from './invoiceLineAmounts';

const CAPS = 'text-ui-10 uppercase tracking-[0.2em]';
const FIELD = 'border-0 border-b border-tea-border bg-transparent p-0 text-center text-tea-text outline-none focus:border-tea-gold focus:ring-0 focus:!shadow-none focus:!outline-none';
const CHIP = 'flex min-h-tap min-w-0 flex-col items-center justify-center rounded-md border px-1 transition-colors';

const amountWords = (quantity: number, unit: 'g' | 'pcs') => unit === 'pcs' ? `${quantity} ${quantity === 1 ? 'piece' : 'pieces'}` : `${Number(quantity.toFixed(2))} g`;

interface Props {
  name: string;
  quantity: number;
  unit: 'g' | 'pcs';
  price: number | null;
  total: number | null;
  /** The tea from stock this line sells, when it is one. */
  linked?: EligibleQuickInvoiceSuggestion;
  /** Priced on the shop's curve (a tea added from stock). */
  curve: boolean;
  /** What stock says about it, in a few words, or a warning. */
  stockLine?: string;
  /** Added on this visit to an invoice that already had lines. */
  isNew?: boolean;
  open: boolean;
  onToggle: () => void;
  onName?: (name: string) => void;
  onQuantity: (quantity: number) => void;
  onPrice: (price: number | null) => void;
  onRemove: () => void;
}

export const InvoiceLineStrip: React.FC<Props> = ({
  name, quantity, unit, price, total, linked, curve, stockLine, isNew, open, onToggle, onName, onQuantity, onPrice, onRemove,
}) => {
  const options = useMemo(() => linked
    ? invoiceAmountOptions(linked, price ?? 0, quantity, curve)
    : Array.from({ length: 4 }, (_, i) => ({ grams: i + 1, totalUsd: (i + 1) * (price ?? 0), label: amountWords(i + 1, 'pcs') })),
  [linked, price, quantity, curve]);
  const shopRate = linked?.price ?? null;
  return (
    <div data-testid="invoice-line" className={`-mx-4 border-b border-tea-border px-4 ${open ? 'bg-tea-accent-sub' : ''}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-tap w-full items-center gap-2 py-1 text-left">
        <span className="num w-[4.5rem] shrink-0 text-ui-12 tabular-nums text-tea-text-dim">{amountWords(quantity, unit)}</span>
        <span className="min-w-0 flex-1 truncate font-display text-ui-18 leading-tight text-tea-text">
          {name || 'A line by hand'}
          {isNew && <span className={`${CAPS} ml-2 text-tea-gold`}>new</span>}
        </span>
        <span className="num shrink-0 text-ui-13 font-medium tabular-nums text-tea-text">{total === null ? 'set price' : fmtShopPrice(total)}</span>
      </button>
      {stockLine && <p className="-mt-1 pb-1 pl-[5rem] font-body text-ui-12 italic text-tea-text-sec">{stockLine}</p>}
      {open && (
        <div className="pb-3" data-testid="invoice-line-edit">
          {onName && (
            <input value={name} onChange={e => onName(e.target.value)} placeholder="What is it?" aria-label="Line name"
              className={`mb-2 min-h-tap w-full text-left font-display text-ui-18 ${FIELD}`} />
          )}
          <div className="grid grid-cols-4 gap-1.5">
            {options.map(option => {
              const on = option.grams === quantity;
              return (
                <button key={option.grams} type="button" aria-pressed={on} onClick={() => onQuantity(option.grams)}
                  className={`${CHIP} ${on ? 'border-tea-gold bg-tea-gold/10' : 'border-tea-border hover:border-tea-gold'}`}>
                  <span className={`num max-w-full truncate text-ui-13 tabular-nums ${on ? 'text-tea-gold-lt' : 'text-tea-text'}`}>{option.label ?? `${option.grams} g`}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
            <p className="font-body text-ui-13 italic text-tea-text-sec">
              <input type="number" min={0} step={unit === 'pcs' ? 1 : 'any'} inputMode="decimal"
                aria-label={unit === 'pcs' ? 'How many pieces' : 'How many grams'} value={quantity}
                onChange={e => onQuantity(enteredNumber(e.target.value) ?? 0)}
                className={`mr-1 min-h-tap w-14 font-body text-ui-18 not-italic ${FIELD}`} />
              {unit === 'pcs' ? 'at $' : 'g at $'}
              <input type="number" min={0} step={0.01} inputMode="decimal" aria-label={unit === 'pcs' ? 'Price each (USD)' : 'Price per gram (USD)'}
                value={price ?? ''} onChange={e => onPrice(enteredNumber(e.target.value))} placeholder="0.00"
                className={`mx-1 min-h-tap w-20 font-body text-ui-18 not-italic ${FIELD}`} />
              {unit === 'pcs' ? 'each' : 'a gram'}
              {shopRate !== null && price !== shopRate && <span className="ml-2 text-tea-text-dim">shop ${unit === 'pcs' ? Number(shopRate.toFixed(2)) : shopRate.toFixed(2)}</span>}
            </p>
            <Button variant="quiet" size="sm" onClick={onRemove}>Remove</Button>
          </div>
        </div>
      )}
    </div>
  );
};
