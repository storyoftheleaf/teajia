import { useState } from 'react';
import type { InventoryItem } from '../../types';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { quoteGrams, sellUnitOf, wholePieceOf } from '../../lib/teaPricing';
import { useAppStore } from '../../lib/store';
import { Modal } from '../shared/Modal';
import { CustomAmountModal } from './alcove/AlcoveModals';
import { TeaAmountList } from './alcove/TeaAmountList';
import { useShopPrice } from './shopPrice';

interface TeaQuantityPickerProps {
  item: InventoryItem;
  onAddToCart?: (item: InventoryItem, grams: number, total: number) => void;
  onClose: () => void;
  /**
   * A seller choosing an amount for a line (an invoice) rather than a buyer
   * adding to the cart: the grams go here, the list carries the seller's own
   * rungs, and totals come from `totalUsd` (the line's own price).
   */
  onChooseGrams?: (grams: number) => void;
  totalUsd?: (grams: number) => number;
  sentence?: string;
}

/** The product page's price list, opened before a catalogue choice is added. */
export function TeaQuantityPicker({ item, onAddToCart, onClose, onChooseGrams, totalUsd, sentence }: TeaQuantityPickerProps) {
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [, setDraftGrams] = useState(0);
  const shopPrice = useShopPrice();
  const cart = useAppStore(state => state.publicCart);
  const available = teaPurchaseQuote(item);
  const pricePerGram = Number.parseFloat(item.price_per_gram ?? '');
  const maxGrams = Math.floor(item.stock_g ?? 0);
  const sellUnit = sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits);
  const wholePiece = sellUnit ?? wholePieceOf(item.form, item.pieceWeightG);
  const inOrderLabel = cart.filter(line => line.id === item.id).map(line => {
    const grams = line.packGrams ?? line.quantityGrams;
    const packs = line.packs ?? 1;
    return packs > 1 ? `${packs} × ${grams}g` : `${grams}g`;
  }).join(' and ');

  const choose = (grams: number) => {
    if (onChooseGrams) {
      if (grams > 0) onChooseGrams(grams);
      onClose();
      return;
    }
    const quote = teaPurchaseQuote(item, grams);
    if (!quote) return;
    onAddToCart?.(item, quote.grams, quote.totalUsd);
    onClose();
  };
  const formatPrice = (rate: number, grams: number) => shopPrice.total(
    totalUsd ? totalUsd(grams) : quoteGrams(rate, grams, { wholePieceGrams: wholePiece?.grams }).totalUsd,
  );

  return (
    <>
      <Modal isOpen={!customMode} onClose={onClose} title={item.name} initialFocus="container" className="commerce-price-surface paper-surface dark">
        <div className="px-4 pb-nav-gap">
          <p className={`${T.body} py-3 text-tea-text-sec`}>{sentence ?? 'Choose an amount to add to your cart.'}</p>
          {available || onChooseGrams ? (
            <TeaAmountList
              item={item}
              pricePerGram={pricePerGram}
              maxGrams={maxGrams}
              formatPrice={formatPrice}
              formatPerGram={shopPrice.perGram}
              formatRate={shopPrice.rate}
              formatPlainTotal={shopPrice.plainTotal}
              inOrderLabel={inOrderLabel || undefined}
              onChoose={choose}
              onCustom={() => setCustomMode(true)}
              variant="picker"
              seller={Boolean(onChooseGrams)}
              quote={totalUsd ? grams => ({ totalUsd: totalUsd(grams), perGramUsd: grams > 0 ? totalUsd(grams) / grams : 0 }) : undefined}
            />
          ) : <p className={`${T.body} text-tea-text-sec`}>This tea is currently unavailable.</p>}
        </div>
      </Modal>
      <CustomAmountModal
        open={customMode}
        onClose={() => setCustomMode(false)}
        sliderMax={maxGrams}
        customInput={customInput}
        setCustomInput={setCustomInput}
        setGrams={setDraftGrams}
        onConfirm={choose}
        confirmLabel={onChooseGrams ? 'Use this amount' : 'Add to cart'}
        pricePerGram={pricePerGram}
        formatTotal={grams => {
          if (totalUsd) return shopPrice.total(totalUsd(grams));
          const quote = teaPurchaseQuote(item, grams);
          return quote ? shopPrice.total(quote.totalUsd) : '';
        }}
        wholePiece={wholePiece}
        unitGrams={onChooseGrams ? undefined : sellUnit?.grams}
      />
    </>
  );
}
