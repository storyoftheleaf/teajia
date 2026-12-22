import { Fragment, Suspense, lazy, useEffect } from 'react';
import { useAppStore } from '../../../../lib/store';
import { useTeaCompassStore } from '../../../../lib/teaCompassStore';
import { hydrateCompassEntries } from '../../../../lib/teaCompassSync';
import type { Product } from '../../../types';
import { deriveInventoryStage, preparationHeadingText, type IncomingInventorySummary, type InventoryStage, type preparationHeadings } from '../domain';
import { curateIdOfRow, isCurateRow } from '../sampleRows';
import { StockTeaCard, type StockCardActions } from './StockTeaCard';

// Curate's own card, so a sample is photographed, tasted, talked about and
// answered here exactly as in Curate. Loaded only when samples show as cards.
const CurateCard = lazy(async () => {
  const [{ BrowseCard }, { CurateRedesignProvider, NEW_CURATE }, { useLibraryPurchases }] = await Promise.all([
    import('../../../../components/TeaCompass/BrowseCard'),
    import('../../../../components/curate/curateRedesign'),
    import('../../../../lib/libraryPurchaseState'),
  ]);
  return { default: ({ entryId, onOpen, selected }: { entryId: string; onOpen: () => void; selected: boolean }) => {
    const entry = useTeaCompassStore(state => state.entries.find(item => item.id === entryId));
    // What is already ordered, so Want stands lit as it does in the Library.
    const purchases = useLibraryPurchases();
    return entry ? <CurateRedesignProvider value={NEW_CURATE}><BrowseCard wide entry={entry} purchaseState={purchases.stateFor({ entryId: entry.id, productId: entry.draftProductId, chosen: entry.decision === 'selected' })} purchaseStatusUnknown={purchases.isError ? 'Purchase status unavailable' : purchases.isLoading ? 'Checking orders…' : undefined} pricePreference={AS_QUOTED} isSelected={selected} onEdit={onOpen} onOpenDetail={onOpen} /></CurateRedesignProvider> : null;
  } };
});

/** A sample's price in the money its seller quoted. */
const AS_QUOTED = { currency: 'source', basis: 'gram' } as const;

/** One group's teas as cards, in the place its table has in the Sheet. */
export function StockCardGrid({ items, stage, needHeadings, incomingByProductId, openId, bySupplier, ...actions }: StockCardActions & {
  items: readonly Product[];
  stage?: InventoryStage;
  needHeadings?: ReturnType<typeof preparationHeadings> | null;
  incomingByProductId: Record<string, IncomingInventorySummary>;
  openId?: string | null;
  bySupplier?: boolean;
}) {
  const accountId = useAppStore(state => state.activeAccountId);
  const entries = useTeaCompassStore(state => state.entries);
  const known = new Set(entries.map(entry => entry.id));
  const missing = items.some(product => isCurateRow(product.id) && !known.has(curateIdOfRow(product.id)));
  useEffect(() => { if (missing) void hydrateCompassEntries(accountId ?? undefined).catch(() => undefined); }, [missing, accountId]);
  return <div className="tea-wide-grid" data-testid="stock-card-grid">
    {items.map(product => {
      const need = needHeadings?.get(product.id);
      const plain = <StockTeaCard product={product} stage={stage ?? deriveInventoryStage(product, incomingByProductId[product.id])} incoming={incomingByProductId[product.id]} selected={openId === product.id} bySupplier={bySupplier} {...actions} />;
      return <Fragment key={product.id}>
        {need && <h3 className="tea-wide-heading" data-preparation-need={need.need}>{preparationHeadingText(need)}</h3>}
        {/* Until Curate's record has arrived, the tea stands as a plain card with what the list knows. */}
        {isCurateRow(product.id) && known.has(curateIdOfRow(product.id))
          ? <Suspense fallback={plain}><CurateCard entryId={curateIdOfRow(product.id)} selected={openId === product.id} onOpen={() => actions.onOpen(product)} /></Suspense>
          : plain}
      </Fragment>;
    })}
  </div>;
}
