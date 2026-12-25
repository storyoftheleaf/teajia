import '../../../../styles/manage-rooms.css';
import { Camera } from 'lucide-react';
import { Button } from '../../../../components/shared/Button';
import { ThumbImage } from '../../../../components/shared/ThumbImage';
import { TeaCup } from '../../../../components/TeaCupIcon';
import { TalkTool } from '../../../../components/tea/TeaNotes';
import { requestRecordOnOpen } from '../../../../components/curate/recordOnOpen';
import { useWaitingNotes } from '../../../../lib/teaNotes';
import { TeaWideCard } from '../../../../components/tea/TeaWideCard';
import { DecisionPair, pairAnswerOf, pairPatch } from '../../../../components/curate/DecisionControl';
import { saveCompassEntry } from '../../../../components/curate/saveCompassEntry';
import { useTeaCompassStore } from '../../../../lib/teaCompassStore';
import type { Product } from '../../../types';
import { productToInventoryItem } from '../../../utils';
import { useShopPrice } from '../../../../components/shop/shopPrice';
import { teaPurchaseQuote } from '../../../../lib/shopPurchase';
import { effectivePurpose, onHandQuantity, type IncomingInventorySummary, type InventoryStage } from '../domain';
import { moneyMark } from '../../../../lib/currency';
import { fmtNum } from '../../../../utils/formatNumber';
import { teawareKindLabel } from '../../../../lib/teawareKinds';
import { isLowStock } from '../../../../../shared/lowStock';
import { linkProductToCurate } from '../phone/sampleDecisions';
import { isCurateRow, isSampleRow, linkedEntryId, splitItemCode } from '../sampleRows';
import { stockNextStepLabel } from './StockCardSections';

export interface StockCardActions {
  onOpen: (product: Product) => void;
  onAction: (product: Product, stage: InventoryStage) => void;
  onPhoto?: (product: Product) => void;
  onTaste?: (product: Product) => void;
}

/** One Stock tea as the horizontal card (Adrian, 2026-12-22). */
export function StockTeaCard({ product, stage, incoming, selected, bySupplier, onOpen, onAction, onPhoto, onTaste }: StockCardActions & {
  product: Product;
  stage: InventoryStage;
  incoming?: IncomingInventorySummary;
  selected?: boolean;
  /** Its supplier already heads the group, so the card leaves it out. */
  bySupplier?: boolean;
}) {
  const price = useShopPrice();
  const waiting = useWaitingNotes();
  const entries = useTeaCompassStore(state => state.entries);
  const name = splitItemCode(product.givenName || product.productName).name || (product.type === 'Teaware' ? 'Unnamed piece' : 'Unnamed tea');
  const isWare = product.type === 'Teaware';
  const curateOnly = isCurateRow(product.id);
  const sample = isSampleRow(product);
  const working = effectivePurpose(product) === 'working';
  const stock = onHandQuantity(product);
  const stockLabel = stock.toLocaleString('en-US', { maximumFractionDigits: isWare ? 0 : 6 });
  const retail = product.fixedRetailPriceUSD ?? product.pricePerGramUSD;
  const low = !isWare && stock > 0 && isLowStock(product);
  const item = productToInventoryItem(product);
  if (!product.stockKnownAt || product.status === 'Sold Out') item.stock_g = 0;
  const quote = !isWare && working ? teaPurchaseQuote(item, 50) : null;
  const total = quote ? price.total(quote.totalUsd) : isWare && retail != null ? price.total(retail) : null;
  const nextStep = stockNextStepLabel(product, stage);
  const entryId = sample ? linkedEntryId(product, entries) : null;
  const entry = entryId ? entries.find(candidate => candidate.id === entryId) : undefined;
  const answer = async (next: Parameters<typeof pairPatch>[1]) => {
    // A shelf tea bought to sample gets its Curate record the first time it is answered.
    const id = entryId ?? await linkProductToCurate(product);
    const current = useTeaCompassStore.getState().getEntry(id);
    if (!current) throw new Error('Open the tea to answer it.');
    await saveCompassEntry(id, pairPatch(current, next));
  };

  return <TeaWideCard
    testId={`stock-card-${product.id}`} glideId={product.id} label={name} teaType={product.type} selected={selected} onOpen={() => onOpen(product)}
    photo={product.imageUrl ? <ThumbImage src={product.imageUrl} size={240} alt="" /> : undefined} chineseName={product.chineseName}
    kind={isWare ? teawareKindLabel(product.teawareCategory) || undefined : product.type} year={product.year || undefined}
    name={<button type="button" onClick={() => onOpen(product)}>{name}</button>}
    place={[isWare ? product.material : product.originRegion || product.originCountry, isWare && product.capacityMl ? `${product.capacityMl} ml` : null, bySupplier ? null : product.vendor].filter(Boolean).join(' · ')}
    figures={<>
      {sample ? product.costAmount != null && <><strong>{moneyMark(product.costCurrency)}{fmtNum(Number(product.costAmount), Number.isInteger(Number(product.costAmount)) ? 0 : 2)}</strong>{product.quantityPurchased ? <span>for {fmtNum(Number(product.quantityPurchased), 0)} {isWare ? 'pc' : 'g'}</span> : null}</>
        : total ? <><strong>{total}</strong><span>{isWare ? 'a piece' : `${quote!.grams} g`}</span></>
        : retail != null && !isWare ? <><strong>{price.total(retail)}</strong><span>a gram</span></> : <span>No price yet</span>}
      {!curateOnly && <span className={`tea-wide-end${low ? ' is-low' : ''}`}>{!product.stockKnownAt ? 'Not counted' : <>{stockLabel}{isWare ? '' : ' g'} on hand</>}</span>}
      {stage === 'incoming' && incoming?.hasOpenIncoming && <span>{fmtNum(incoming.remainingQuantity, 0)} g coming</span>}
    </>}
    foot={<>
      {!curateOnly && <span className="flex">
        {onPhoto && <button type="button" className="tea-wide-tool" aria-label={`${product.imageUrl ? 'Photos of' : 'Add a photo of'} ${name}`} onClick={() => onPhoto(product)}><Camera size={18} aria-hidden="true" /></button>}
        {onTaste && !isWare && <button type="button" className="tea-wide-tool" aria-label={`Taste ${name}`} onClick={() => onTaste(product)}><TeaCup size={19} strokeWidth={1.5} aria-hidden="true" /></button>}
        <TalkTool className="tea-wide-tool" name={name} waiting={waiting.get(product.id) ?? 0} onTalk={() => { onOpen(product); requestRecordOnOpen(product.id); }} />
      </span>}
      {sample && !curateOnly ? <DecisionPair full look={1} label={`Want or reject ${name}`} value={entry ? pairAnswerOf(entry) : null} onChange={answer} />
        : <Button variant="plain" type="button" className="tea-wide-action" onClick={() => (nextStep ? onAction(product, stage) : onOpen(product))}>{nextStep ?? (isWare ? 'Open piece' : 'Open tea')}</Button>}
    </>}
  />;
}
