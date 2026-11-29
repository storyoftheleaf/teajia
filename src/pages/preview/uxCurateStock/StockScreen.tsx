// The phone's Stock screen as the shop has it, built from the shop's own parts
// (StockBrowseBar's phone row, PhoneGroupSwitch, PhoneStockList) over the
// preview's made-up teas. Each version passes what it changes.
import React, { useMemo, useState } from 'react';
import type { Product } from '../../../admin/types';
import { StockBrowseBar } from '../../../admin/components/inventory/stock/StockBrowseBar';
import { PhoneGroupSwitch, PhoneStockList, type PhoneSortKey, type PhoneStockListProps } from '../../../admin/components/inventory/phone/PhoneStockList';
import type { PhoneGroupBy } from '../../../admin/components/inventory/phone/groupStock';
import { useStepParam } from '../../../hooks/useStepParam';
import { supplierByName, type PreviewTea } from './fixtures';
import { usePreviewShop } from './previewStore';

const VIEWS = [{ value: 'all', label: 'All', filter: 'All' }];
const noop = () => {};

type Extra = Pick<PhoneStockListProps, 'codeOf' | 'stockCell' | 'belowRow' | 'groupActions'>;

export interface StockScreenProps extends Extra {
  /** Whether a tea answers the search box. */
  matches: (tea: PreviewTea, query: string) => boolean;
  searchLabel?: string;
  /** Above the list, inside the scroll (the count box, the morning's suppliers). */
  top?: React.ReactNode;
  /** Where a supplier's face leads. */
  supplierHref?: (code: string) => string | null;
  emptyText?: string;
}

function sortTeas(products: Product[], key: PhoneSortKey | null, dir: 'asc' | 'desc'): Product[] {
  if (!key) return products;
  const value = (p: Product): number | string => key === 'productName' ? p.productName.toLowerCase()
    : key === 'year' ? p.year ?? 0 : key === 'stockGrams' ? p.stockGrams
    : key === 'pricePerGramUSD' ? p.pricePerGramUSD ?? 0 : p.costPerGramUSD ?? 0;
  const sorted = [...products].sort((a, b) => (value(a) < value(b) ? -1 : value(a) > value(b) ? 1 : 0));
  return dir === 'asc' ? sorted : sorted.reverse();
}

export function StockScreen({ matches, searchLabel = 'Search stock', top, supplierHref, emptyText, ...extra }: StockScreenProps) {
  const teas = usePreviewShop(s => s.teas);
  const setTotal = usePreviewShop(s => s.setTotal);
  const updateField = usePreviewShop(s => s.updateField);
  const [query, setQuery] = useStepParam('q');
  const [groupBy, setGroupBy] = useState<PhoneGroupBy>('vendor');
  const [sortKey, setSortKey] = useState<PhoneSortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const shown = useMemo(() => sortTeas(teas.filter(t => matches(t, query)).map(t => t.product), sortKey, sortDir), [teas, query, matches, sortKey, sortDir]);

  return (
    <div className="stock-view stock-phone-tone flex min-h-0 flex-1 flex-col bg-tea-bg">
      <div className="flex h-11 items-center gap-3 px-3">
        <span className="font-display text-ui-20 font-medium leading-none text-tea-gold">Tea</span>
        <span className="font-display text-ui-20 font-medium leading-none text-tea-text-sec">Teaware</span>
      </div>
      <StockBrowseBar
        tea type="" types={[]} onType={noop} supplier="" suppliers={[]} onSupplier={noop}
        view="all" views={VIEWS} onView={noop} tasting="" onTasting={noop}
        // history: refine (typing a search replaces the entry)
        phone={{ onView: noop, search: { value: query, onChange: value => setQuery(value, { refine: true }), label: searchLabel } }}
      >
        <PhoneGroupSwitch value={groupBy} onChange={setGroupBy} />
      </StockBrowseBar>
      <div data-testid="inventory-scroll" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-nav">
        {top}
        <PhoneStockList
          products={shown}
          emptyText={emptyText ?? (query ? `Nothing in stock matches "${query}".` : 'Nothing on the shelf yet.')}
          groupBy={groupBy}
          priceMode="retail"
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
            return supplier ? { id: supplier.id, code: supplier.code, href: supplierHref?.(supplier.code) ?? '' } : null;
          }}
          {...extra}
        />
      </div>
    </div>
  );
}
