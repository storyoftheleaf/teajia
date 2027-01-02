import { useState } from 'react';
import type { InventoryItem } from '../../types';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { isTwoPlaceTea } from '../../lib/twoPlaceTea';
import { maximumCartPackGrams, sellUnitOf, wholePieceOf } from '../../lib/teaPricing';
import { Button } from '../shared/Button';
import { CustomAmountModal } from './alcove/AlcoveModals';
import { useShopPrice } from './shopPrice';
import { startingIndex, weighOptions, type WeighOption } from './TeaWeighControl';

const QUICK = 3;

/** The three amounts offered first: 25, 50 and 100g where the tea has them, else its own nearest three (whole units, or what is left). */
export function quickAmounts(item: InventoryItem): WeighOption[] {
  const all = weighOptions(item);
  if (all.some(option => option.label)) return all.slice(0, QUICK);
  const usual = all.filter(option => option.grams >= 25 && option.grams <= 100);
  return (usual.length ? usual : all).slice(0, QUICK);
}

/**
 * The amounts of one tea as tiles, each with its price: three quick ones, then
 * any amount (Adrian, 2026-12-24: "about 25 50 100 let's do the quick and then
 * the custom"). Prices are the cart's own quote; any amount opens the tea
 * page's own custom amount.
 */
export function TeaAmountTiles({ item, grams, onChange }: { item: InventoryItem; grams: number | null; onChange: (grams: number) => void }) {
  const [custom, setCustom] = useState(false);
  const shopPrice = useShopPrice();
  const quick = quickAmounts(item);
  if (!quick.length) return null;
  const chosen = grams ?? quick[startingIndex(quick, 50)].grams;
  const own = quick.some(option => option.grams === chosen) ? null : teaPurchaseQuote(item, chosen);
  const sellUnit = sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits);
  const tile = 'num flex min-h-tap min-w-0 flex-col items-center justify-center border px-1 py-2 font-sans text-ui-14 leading-snug text-tea-text transition-colors';
  const look = (on: boolean) => `${tile} ${on ? 'border-tea-text-sec bg-tea-surface' : 'border-tea-border hover:bg-tea-accent-sub'}`;
  const price = 'text-ui-12 text-tea-text-sec';
  return (
    <>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={`Amount of ${item.name}`} data-testid="tea-amount-tiles">
        {quick.map(option => (
          <Button key={option.grams} variant="plain" type="button" aria-pressed={option.grams === chosen} className={look(option.grams === chosen)} onClick={() => onChange(option.grams)}>
            <span>{option.label ?? `${option.grams}g`}</span><span className={price}>{shopPrice.total(option.totalUsd)}</span>
          </Button>
        ))}
        {item.exactPackPriceUsd == null && !isTwoPlaceTea(item.id) && (
          <Button variant="plain" type="button" aria-pressed={Boolean(own)} aria-haspopup="dialog" className={look(Boolean(own))} onClick={() => setCustom(true)}>
            {own ? <><span>{own.grams}g</span><span className={price}>{shopPrice.total(own.totalUsd)}</span></> : <><span>Any</span><span className={price}>amount</span></>}
          </Button>
        )}
      </div>
      {custom && (
        <CustomAmountModal
          onClose={() => setCustom(false)}
          onConfirm={onChange}
          confirmLabel="Use this amount"
          sliderMax={Math.min(Math.floor(item.stock_g ?? 0), maximumCartPackGrams(sellUnit?.grams))}
          pricePerGram={Number.parseFloat(item.price_per_gram ?? '')}
          formatTotal={amount => { const quote = teaPurchaseQuote(item, amount); return quote ? shopPrice.total(quote.totalUsd) : ''; }}
          wholePiece={sellUnit ?? wholePieceOf(item.form, item.pieceWeightG)}
          unitGrams={sellUnit?.grams}
        />
      )}
    </>
  );
}
