// The invoice's one free-words line, always under the thumb: "teapot at
// $100", "2 cups at $15 each", "V1T2 50g", or an invoice number to open it.
// It says what the words will do before they do it. Reading: invoiceWords.ts.
import React, { useMemo, useRef, useState } from 'react';
import { Button } from '../../components/shared/Button';
import { fmtShopPrice } from '../../utils/formatNumber';
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';
import { readInvoiceWords } from './invoiceWords';
import { invoiceAmountTotal, invoiceStartAmount } from './invoiceLineAmounts';

const FIELD = 'border-0 border-b border-tea-border bg-transparent p-0 text-tea-text outline-none focus:border-tea-gold focus:ring-0 focus:!shadow-none focus:!outline-none';
const amountWords = (quantity: number, unit: 'g' | 'pcs') => unit === 'pcs' ? `${quantity} ${quantity === 1 ? 'piece' : 'pieces'}` : `${quantity} g`;

interface Props {
  teas: EligibleQuickInvoiceSuggestion[];
  /** The account's invoice prefix ("TJB"), so "TJB-7" and "#7" open its invoice 7. */
  prefix: string | null;
  onAddTea: (tea: EligibleQuickInvoiceSuggestion, quantity: number) => void;
  onAddByHand: (name: string, quantity: number, price: number) => void;
  onOpenInvoice: (number: string) => void;
  onFocusChange?: (focused: boolean) => void;
}

export const InvoiceWordsLine: React.FC<Props> = ({ teas, prefix, onAddTea, onAddByHand, onOpenInvoice, onFocusChange }) => {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const result = useMemo(() => readInvoiceWords(text, teas, prefix), [text, teas, prefix]);
  const teaAmount = result?.kind === 'tea' ? result.quantity ?? invoiceStartAmount(result.tea) : 0;
  const act = () => {
    if (!result) return;
    if (result.kind === 'tea') onAddTea(result.tea, teaAmount);
    else if (result.kind === 'hand') onAddByHand(result.name, result.quantity, result.price);
    else onOpenInvoice(result.number);
    setText('');
    inputRef.current?.focus();
  };
  const says = !result ? null
    : result.kind === 'tea' ? {
      name: result.tea.name,
      rest: `${amountWords(teaAmount, result.tea.unit)}${result.tea.code ? ` · ${result.tea.code}` : ''}`,
      total: result.tea.price === null ? '' : fmtShopPrice(invoiceAmountTotal(result.tea, result.tea.price, teaAmount)),
      action: 'Add',
    }
    : result.kind === 'hand' ? {
      name: result.name,
      rest: `${amountWords(result.quantity, 'pcs')} at ${fmtShopPrice(result.price)} each · by hand`,
      total: fmtShopPrice(result.quantity * result.price),
      action: 'Add',
    }
    : { name: result.number, rest: 'Open it and keep adding', total: '', action: 'Open' };
  return (
    <div data-testid="invoice-words">
      {text.trim() && (
        <div className="mb-1.5 flex items-center gap-2.5 rounded-md border border-tea-border bg-tea-elevated px-3 py-2" data-testid="invoice-words-says">
          {says ? (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-ui-18 font-medium leading-tight text-tea-text">{says.name}</span>
                <span className="block truncate font-body text-ui-13 italic text-tea-text-sec">{says.rest}</span>
              </span>
              {says.total && <span className="num shrink-0 text-ui-13 font-medium tabular-nums text-tea-text">{says.total}</span>}
              <Button size="sm" className="shrink-0" onMouseDown={e => e.preventDefault()} onClick={act}>{says.action}</Button>
            </>
          ) : (
            <p className="font-body text-ui-13 italic text-tea-text-sec">Say a code and an amount, or a thing and its price.</p>
          )}
        </div>
      )}
      <input
        ref={inputRef}
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); act(); } }}
        onFocus={() => onFocusChange?.(true)}
        onBlur={() => onFocusChange?.(false)}
        placeholder="Say it: V1T2 50g, teapot at $100"
        aria-label="Add a line in words"
        autoCapitalize="off"
        autoCorrect="off"
        enterKeyHint="done"
        className={`min-h-tap w-full px-0 font-display text-ui-18 placeholder:text-tea-text-dim ${FIELD}`}
      />
    </div>
  );
};
