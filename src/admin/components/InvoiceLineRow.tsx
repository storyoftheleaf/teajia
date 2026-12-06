import React, { useMemo, useState } from 'react';
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';
import { enteredNumber } from '../productUpdatePayload';
import { TeaLedgerRow } from '../../components/shop/TeaLedger';
import { TeaWeighControl } from '../../components/shop/TeaWeighControl';
import { invoiceAmountOptions, invoiceShopItem } from './invoiceLineAmounts';
import { TeaQuantityPicker } from '../../components/shop/TeaQuantityPicker';
import { fmtShopPrice } from '../../utils/formatNumber';

// An invoice line drawn as the shop's own row (Adrian picked option A, 2026-11-29:
// "It should look more like the store"). The tile, name and price box are the
// shop's parts; the amounts are the shop's list with the seller's extra rungs
// (a sample, half a cake, two cakes, all that is left). The line keeps its own
// rate a gram, which the seller can change, and its total follows the shop's
// curve at that rate, as the cart does (Adrian, 2026-11-29). Teaware is so much each.

interface Props {
  linked: EligibleQuickInvoiceSuggestion;
  quantity: number;
  price: number | null;
  stockLine: string;
  /** Priced on the shop's curve (a tea added from stock); otherwise amount times price, as an old invoice was. */
  curve: boolean;
  onQuantity: (quantity: number) => void;
  onPrice: (price: number | null) => void;
  onRemove: () => void;
}

export const InvoiceLineRow: React.FC<Props> = ({ linked, quantity, price, stockLine, curve, onQuantity, onPrice, onRemove }) => {
  const [choosing, setChoosing] = useState(false);
  const isWare = linked.unit === 'pcs';
  const rate = price ?? 0;
  // The shop's own tea, at this line's rate and the seller's stock, so every
  // part below prices it on the shop's curve without being told how.
  const item = useMemo(() => invoiceShopItem(linked, rate), [linked, rate]);
  const options = useMemo(() => invoiceAmountOptions(linked, rate, quantity, curve), [linked, rate, quantity, curve]);

  const below = (
    <p className="font-body text-ui-13 italic text-tea-text-sec">
      {stockLine} · at $
      <input
        type="number" min={0} step={0.01} inputMode="decimal"
        aria-label={isWare ? 'Price each (USD)' : 'Price per gram (USD)'}
        value={price ?? ''}
        onChange={e => onPrice(enteredNumber(e.target.value))}
        placeholder="0.00"
        className="mx-0.5 w-16 border-0 border-b border-tea-border bg-transparent p-0 text-center font-body text-ui-16 sm:text-ui-13 not-italic text-tea-text outline-none focus:border-tea-gold focus:ring-0 focus:!shadow-none focus:!outline-none"
      />
      {isWare ? 'each' : 'a gram'}
    </p>
  );

  return (
    <div data-testid="invoice-line">
      <TeaLedgerRow
        item={{ ...item, origin: '' }}
        showType={false}
        saved={false}
        onToggleSave={onRemove}
        tileAction="Remove"
        label={linked.code}
        below={below}
        trailing={
          <TeaWeighControl
            item={item}
            preferredGrams={quantity}
            formatPrice={usd => price === null ? '—' : fmtShopPrice(usd)}
            options={options}
            onStep={option => onQuantity(option.grams)}
            onChooseAmount={isWare ? undefined : () => setChoosing(true)}
          />
        }
      />
      {choosing && (
        <TeaQuantityPicker
          item={item}
          onClose={() => setChoosing(false)}
          onChooseGrams={onQuantity}
          sentence="Choose an amount for this line."
        />
      )}
    </div>
  );
};
