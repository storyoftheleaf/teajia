import React, { useMemo, useState } from 'react';
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';
import { productToInventoryItem } from '../utils';
import { enteredNumber } from '../productUpdatePayload';
import { TeaLedgerRow } from '../../components/shop/TeaLedger';
import { TeaWeighControl, type WeighOption } from '../../components/shop/TeaWeighControl';
import { TeaQuantityPicker } from '../../components/shop/TeaQuantityPicker';
import { buildTeaAmountCells } from '../../components/shop/alcove/TeaAmountList';
import { fmtShopPrice } from '../../utils/formatNumber';

// An invoice line drawn as the shop's own row (Adrian picked option A, 2026-11-29:
// "It should look more like the store"). The tile, name and price box are the
// shop's parts; the amounts are the shop's list with the seller's extra rungs
// (a sample, half a cake, two cakes, all that is left). The line keeps its own
// price per gram, which the seller can change, and the total is grams times it.

interface Props {
  linked: EligibleQuickInvoiceSuggestion;
  quantity: number;
  price: number | null;
  stockLine: string;
  onQuantity: (quantity: number) => void;
  onPrice: (price: number | null) => void;
  onRemove: () => void;
}

const pieceLabel = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;

export const InvoiceLineRow: React.FC<Props> = ({ linked, quantity, price, stockLine, onQuantity, onPrice, onRemove }) => {
  const [choosing, setChoosing] = useState(false);
  const item = useMemo(() => ({ ...productToInventoryItem(linked.product), exactPackPriceUsd: undefined }), [linked.product]);
  const isWare = linked.unit === 'pcs';
  const left = Math.max(0, linked.eligibility.available_quantity);
  const rate = price ?? 0;

  const options = useMemo<WeighOption[]>(() => {
    const list: WeighOption[] = isWare
      ? Array.from({ length: Math.max(1, Math.min(left, 6)) }, (_, i) => ({ grams: i + 1, totalUsd: (i + 1) * rate, label: pieceLabel(i + 1) }))
      : buildTeaAmountCells({
          item, pricePerGram: rate, maxGrams: left, seller: true,
          onChoose: () => undefined, onCustom: () => undefined,
        }).flatMap(cell => cell.chooseGrams ? [{ grams: cell.chooseGrams, totalUsd: cell.chooseGrams * rate, label: /^\d+g$/.test(cell.label) ? undefined : cell.label }] : []);
    // A typed amount the list does not hold still shows as itself.
    if (quantity > 0 && !list.some(o => o.grams === quantity)) {
      list.push({ grams: quantity, totalUsd: quantity * rate, label: isWare ? pieceLabel(quantity) : undefined });
      list.sort((a, b) => a.grams - b.grams);
    }
    return list;
  }, [isWare, item, left, rate, quantity]);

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
            formatPrice={fmtShopPrice}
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
          totalUsd={grams => grams * rate}
          sentence="Choose an amount for this line."
        />
      )}
    </div>
  );
};
