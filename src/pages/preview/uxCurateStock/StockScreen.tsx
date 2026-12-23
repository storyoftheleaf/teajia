// The phone's Stock screen, from the shop's own parts (StockBrowseBar's phone
// row, PhoneGroupSwitch, PhoneStockList with its PhoneTeaSheet and
// PhoneTeaTools, StockViewOptions, StockCountBar) over the preview's made-up
// teas. This file stands in for InventoryView, which needs the whole admin to
// render: it holds the list's state and answers its saves in memory.
// Version 1 adds the count reader, the T codes and the sheet as steps;
// version 2 adds Count to the View sheet. Nothing else changes.
import '../../../styles/manage-rooms.css';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Product } from '../../../admin/types';
import { StockBrowseBar } from '../../../admin/components/inventory/stock/StockBrowseBar';
import { StockViewOptions } from '../../../admin/components/inventory/stock/StockViewOptions';
import { StockCountBar } from '../../../admin/components/inventory/stock/StockCount';
import { useSupplierOrder } from '../../../admin/components/inventory/supplierOrder';
import { PhoneTeaTools } from '../../../admin/components/inventory/stock/PhoneTeaTools';
import { PhoneGroupSwitch, PhoneStockList, type PhoneSortKey } from '../../../admin/components/inventory/phone/PhoneStockList';
import type { PhoneGroupBy } from '../../../admin/components/inventory/phone/groupStock';
import { useSearchParams } from 'react-router-dom';
import { parseShortCode } from '../../../lib/shortCodes';
import { readCount } from './countWords';
import { supplierByName, type PreviewTea } from './fixtures';
import { usePreviewShop } from './previewStore';
import { useOpenStep } from './useOpenStep';
import { useTypedParam } from './useTypedParam';

const VIEWS = [{ value: 'all', label: 'All', filter: 'All' }];
const SORTS = [['productName', 'Name'], ['year', 'Year'], ['stockGrams', 'Stock'], ['pricePerGramUSD', 'Price']] as const;
const GROUPS = [{ value: 'vendor', label: 'Supplier' }, { value: 'type', label: 'Type' }, { value: 'none', label: 'None' }];
const noop = () => {};

/** Today's Stock search: names and suppliers. */
const todaysSearch = (tea: PreviewTea, q: string) =>
  tea.product.productName.toLowerCase().includes(q) || (tea.product.vendor ?? '').toLowerCase().includes(q) || tea.product.givenName.toLowerCase().includes(q);

/** Version 1: the Library's code reader too, so V1T3 and V17 find their teas. */
const codeSearch = (tea: PreviewTea, q: string) => {
  const code = parseShortCode(q);
  if (code) return tea.supplier === code.vendor && (code.tea == null || tea.code === `${code.vendor}T${code.tea}`);
  return todaysSearch(tea, q);
};

function sortTeas(products: Product[], key: PhoneSortKey | null, dir: 'asc' | 'desc'): Product[] {
  if (!key) return products;
  const value = (p: Product): number | string => key === 'productName' ? p.productName.toLowerCase()
    : key === 'year' ? p.year ?? 0 : key === 'stockGrams' ? p.stockGrams
    : key === 'pricePerGramUSD' ? p.pricePerGramUSD ?? 0 : p.costPerGramUSD ?? 0;
  const sorted = [...products].sort((a, b) => (value(a) < value(b) ? -1 : value(a) > value(b) ? 1 : 0));
  return dir === 'asc' ? sorted : sorted.reverse();
}

/** The teas on screen, top to bottom, as Count mode walks them. */
const rowsOnScreen = () => [...document.querySelectorAll('[data-testid="inventory-scroll"] div[data-product-id]')]
  .map(row => row.getAttribute('data-product-id') || '').filter(Boolean);

export function StockScreen({ version }: { version: 'now' | '1' | '2' }) {
  const teas = usePreviewShop(s => s.teas);
  const setTotal = usePreviewShop(s => s.setTotal);
  const setSplit = usePreviewShop(s => s.setSplit);
  const updateField = usePreviewShop(s => s.updateField);
  const [query, setQuery] = useTypedParam('q');
  const [, setParams] = useSearchParams();
  const [groupBy, setGroupBy] = useState<PhoneGroupBy>('vendor');
  const [sortKey, setSortKey] = useState<PhoneSortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [priceMode, setPriceMode] = useState<'retail' | 'cost'>('retail');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const steps = version !== 'now';
  const supplierOrder = useSupplierOrder(useMemo(() => teas.map(tea => tea.product), [teas]), false);

  // Today the View sheet is the page's own state; in the versions it is a step.
  const [ownView, setOwnView] = useState(false);
  const viewStep = useOpenStep('view');
  const viewOpen = steps ? !!viewStep.value : ownView;
  const setViewOpen = (open: boolean) => { if (!steps) setOwnView(open); else if (open) viewStep.open('1'); else viewStep.close(); };

  // Version 1 and 2: the open tea sheet is a step, and in 1 so is its count line.
  const sheetStep = useOpenStep('tea');
  const lineStep = useOpenStep('line');
  const countStep = useOpenStep('count');

  const matches = version === '1' ? codeSearch : todaysSearch;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortTeas(teas.filter(t => !q || matches(t, q)).map(t => t.product), sortKey, sortDir);
  }, [teas, query, matches, sortKey, sortDir]);

  const teaOf = useCallback((id: string) => teas.find(t => t.product.id === id), [teas]);
  // One reader for the sheet (1) and Count mode (2): sums and place words.
  const reader = useMemo(() => ({
    read: (typed: string, product: Product) => {
      const tea = teaOf(product.id);
      const result = readCount(typed, tea ? { shop: tea.shop, house: tea.house } : { shop: product.stockGrams, house: 0 });
      return result.ok ? { total: result.total, says: result.summary } : { error: result.reason };
    },
    saved: (product: Product, typed: string) => {
      const tea = teaOf(product.id);
      const result = readCount(typed, tea ? { shop: tea.shop, house: tea.house } : { shop: product.stockGrams, house: 0 });
      if (result.ok) setSplit(product.id, result.shop, result.house);
    },
  }), [teaOf, setSplit]);

  // Count mode walks the teas in view; arriving on ?count= reads them once drawn.
  const [countIds, setCountIds] = useState<string[]>([]);
  useEffect(() => {
    if (version === '2' && countStep.value && !countIds.includes(countStep.value)) setCountIds(rowsOnScreen());
  }, [version, countStep.value, countIds]);
  const startCount = () => {
    const ids = rowsOnScreen();
    setCountIds(ids);
    if (!ids[0]) { viewStep.close(); return; }
    // The View sheet closes into Count mode: one step in place of the other, so Back returns to the list.
    setParams(current => { const next = new URLSearchParams(current); next.delete('view'); next.set('count', ids[0]); return next; }, { replace: true }); // history: refine (the View sheet becomes Count mode)
  };

  return (
    <div className="stock-view stock-phone-tone flex min-h-0 flex-1 flex-col bg-tea-bg" data-testid="stock-screen">
      <div className="flex h-11 items-center gap-3 px-3">
        <span className="font-display text-ui-20 font-medium leading-none text-tea-gold">Tea</span>
        <span className="font-display text-ui-20 font-medium leading-none text-tea-text-sec">Teaware</span>
      </div>
      <StockBrowseBar
        tea type="" types={[]} onType={noop} supplier="" suppliers={[]} onSupplier={noop}
        view="all" views={VIEWS} onView={noop} tasting="" onTasting={noop}
        phone={{ onView: () => setViewOpen(true), search: { value: query, onChange: setQuery, label: 'Search stock' } }}
      >
        <PhoneGroupSwitch value={groupBy} onChange={setGroupBy} />
      </StockBrowseBar>
      <div data-testid="inventory-scroll" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-nav">
        <PhoneStockList
          products={shown}
          emptyText={query ? `Nothing in stock matches "${query}".` : 'Nothing on the shelf yet.'}
          groupBy={groupBy}
          supplierOrder={supplierOrder}
          priceMode={priceMode}
          searchActive={!!query}
          selectedIds={selected}
          incomingByProductId={{}}
          onToggleSelect={id => setSelected(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; })}
          onOpenEditor={noop}
          onOpenSource={noop}
          onUpdate={updateField}
          onMovementRecorded={(id, after) => setTotal(id, after)}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={key => { if (key === sortKey) setSortDir(d => (d === 'asc' ? 'desc' : 'asc')); else { setSortKey(key); setSortDir('asc'); } }}
          supplierCard={name => {
            const supplier = supplierByName(name);
            return supplier ? { id: supplier.id, code: supplier.code } : null;
          }}
          tools={product => <PhoneTeaTools product={product} onSavePricing={async () => {}} onSaveChange={async () => {}}
            onTaste={noop} onJournal={noop} onHistory={noop} onDelete={noop} onEdit={noop} onCount={noop}
            costRateToUsd={() => null} shopFreightPerKgUsd={null} />}
          sheet={steps ? { id: sheetStep.value, onChange: id => { if (id) { if (sheetStep.value) sheetStep.move(id); else sheetStep.open(id); } else sheetStep.close(); } } : undefined}
          codeOf={version === '1' ? product => teaOf(product.id)?.code : undefined}
          sheetCount={version === '1' ? {
            readCount: reader,
            countStep: { open: lineStep.value === 'count', onChange: open => { if (open) lineStep.open('count'); else lineStep.close(); } },
          } : undefined}
        />
      </div>
      <StockViewOptions
        open={viewOpen}
        onOpenChange={setViewOpen}
        group={{ value: groupBy, options: GROUPS, onChange: value => setGroupBy(value as PhoneGroupBy) }}
        sortValue={sortKey ?? 'productName'}
        sortDirection={sortDir}
        sortOptions={SORTS}
        onSortChange={value => setSortKey(value as PhoneSortKey)}
        onSortDirectionChange={setSortDir}
        priceMode={priceMode}
        onPriceModeChange={setPriceMode}
        onColumnChange={noop}
        filters={<StockBrowseBar tea type="" types={[]} onType={noop} supplier="" suppliers={[]} onSupplier={noop}
          view="all" views={VIEWS} onView={noop} tasting="" onTasting={noop} sheet />}
        previewCurrency={{ value: 'USD', options: ['USD'], onChange: noop }}
        onCount={version === '2' ? startCount : undefined}
      />
      {version === '2' && countStep.value && countIds.length > 0 && (
        <StockCountBar key={`count-${countIds[0]}`} phone rows='[data-testid="inventory-scroll"] div'
          ids={countIds} from={Math.max(0, countIds.indexOf(countStep.value))}
          find={id => teaOf(id)?.product}
          onCounted={(id, after) => setTotal(id, after)}
          readAmount={reader}
          onAt={id => { if (id && id !== countStep.value) countStep.move(id); }}
          onClose={countStep.close} />
      )}
    </div>
  );
}
