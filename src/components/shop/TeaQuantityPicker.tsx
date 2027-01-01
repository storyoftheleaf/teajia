import { useState } from 'react';
import type { InventoryItem } from '../../types';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { maximumCartPackGrams, quoteGrams, sellUnitOf, wholePieceOf } from '../../lib/teaPricing';
import { piecePortions } from '../../lib/oldPressedTea';
import { inOneSize } from '../../lib/sellerShop';
import { sizesHeld } from '../../lib/sellerCart';
import { useAppStore } from '../../lib/store';
import { Modal } from '../shared/Modal';
import { CustomAmountModal } from './alcove/AlcoveModals';
import { AmountCellList, packCell, TeaAmountList } from './alcove/TeaAmountList';
import { useShopPrice } from './shopPrice';
import { useIsWide } from '../../hooks/useIsWide';

interface TeaQuantityPickerProps {
  item: InventoryItem;
  onAddToCart?: (item: InventoryItem, grams: number, total: number) => void;
  onClose: () => void;
  /**
   * A seller choosing an amount for a line (an invoice) rather than a buyer
   * adding to the cart: the grams go here and the list carries the seller's
   * own rungs. Prices follow the shop's curve at the item's own rate.
   */
  onChooseGrams?: (grams: number) => void;
  sentence?: string;
}

/** The product page's price list, opened before a catalogue choice is added. */
export function TeaQuantityPicker({ item, onAddToCart, onClose, onChooseGrams, sentence }: TeaQuantityPickerProps) {
  const [customMode, setCustomMode] = useState(false);
  const shopPrice = useShopPrice();
  // On a phone the list is the tea page's own ledge, rising from behind the bottom bar (Adrian, 2026-12-19).
  const wide = useIsWide(640);
  const cart = useAppStore(state => state.publicCart);
  const sellerCart = useAppStore(state => state.sellerCart);
  const available = teaPurchaseQuote(item);
  const pricePerGram = Number.parseFloat(item.price_per_gram ?? '');
  const stock = Math.floor(item.stock_g ?? 0);
  const sellUnit = sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits);
  const maxGrams = onChooseGrams ? stock : Math.min(stock, maximumCartPackGrams(sellUnit?.grams));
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
    quoteGrams(rate, grams, { wholePieceGrams: wholePiece?.grams }).totalUsd,
  );

  return (
    <>
      <Modal
        isOpen={!customMode}
        onClose={onClose}
        title={wide ? item.name : undefined}
        ariaLabel={wide ? undefined : item.name}
        hideClose={!wide}
        variant="sheet"
        clearBottomNav={false}
        initialFocus="container"
        className={`commerce-price-surface paper-surface dark${wide ? '' : ' tea-amount-sheet'}`}
      >
        <div className={wide ? 'px-4 pb-4' : 'pb-nav'}>
          {wide && <p className={`${T.body} py-3 text-tea-text-sec`}>{sentence ?? 'Choose an amount to add to your cart.'}</p>}
          {item.packs && !onChooseGrams ? (
            <AmountCellList
              countedPieces
              showCurrency
              title={wide ? undefined : item.name}
              cells={item.packs.filter(pack => pack.available).map(pack => packCell(pack, shopPrice, false, () => {
                onAddToCart?.(inOneSize(item, pack), pack.grams ?? 1, pack.usd);
                onClose();
              }))}
              inOrderLabel={sizesHeld(sellerCart, item) || undefined}
              variant={wide ? 'picker' : 'docked'}
            />
          ) : available || onChooseGrams ? (
            <TeaAmountList
              item={item}
              title={wide ? undefined : item.name}
              pricePerGram={pricePerGram}
              maxGrams={maxGrams}
              formatPrice={formatPrice}
              formatPerGram={shopPrice.perGram}
              formatRate={shopPrice.rate}
              formatPlainTotal={shopPrice.plainTotal}
              inOrderLabel={inOrderLabel || undefined}
              onChoose={choose}
              onCustom={() => setCustomMode(true)}
              variant={wide ? 'picker' : 'docked'}
              seller={Boolean(onChooseGrams)}
            />
          ) : <p className={`${T.body} px-4 py-3 text-tea-text-sec`}>This tea is currently unavailable.</p>}
        </div>
      </Modal>
      {customMode && <CustomAmountModal
        onClose={() => setCustomMode(false)}
        sliderMax={maxGrams}
        onConfirm={choose}
        confirmLabel={onChooseGrams ? 'Use this amount' : 'Add to cart'}
        pricePerGram={pricePerGram}
        formatTotal={grams => {
          if (onChooseGrams) return formatPrice(pricePerGram, grams);
          const quote = teaPurchaseQuote(item, grams);
          return quote ? shopPrice.total(quote.totalUsd) : '';
        }}
        wholePiece={wholePiece}
        unitGrams={onChooseGrams ? undefined : sellUnit?.grams}
        byPiece={!onChooseGrams && piecePortions(item, maxGrams).length > 0}
      />}
    </>
  );
}
