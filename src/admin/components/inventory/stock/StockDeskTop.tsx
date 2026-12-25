import '../../../../styles/manage-rooms.css';
import type { ReactNode, RefObject } from 'react';
import { Plus, Receipt, Search, SlidersHorizontal } from 'lucide-react';

type Props = {
  search: { value: string; onChange: (value: string) => void; label: string; placeholder?: string; inputRef?: RefObject<HTMLInputElement | null>; extra?: ReactNode };
  onAdd: () => void;
  onSale: () => void;
  /** Opens View options: order, prices, columns, currency and the few tools. */
  onView: () => void;
  /** Things for the whole of Stock, before Quick sale (Notes, Sheet or Cards). */
  tools?: ReactNode;
  /** Sits over the side bar, level with the tabs (Tea or Wares). */
  corner?: ReactNode;
  /** The folder tabs, on the list's top edge. */
  tabs: ReactNode;
  /** Filter chips at the tab row's end. */
  trail?: ReactNode;
};

/** Stock's desktop top (Adrian, 2026-12-23). One bar over everything holds what
 *  is for the whole of Stock: Add, Search, then Notes, Sheet or Cards, Quick
 *  sale and View options. Under it the side bar's Tea or Wares sits level with
 *  the folder tabs, and each tab's own choices sit under the tabs. No menu
 *  hides anything. The tabs do the work of Back and Forward, so there are no
 *  arrows; the browser's own back and forward still walk tabs and panels. */
export function StockDeskTop({ search, onAdd, onSale, onView, tools, corner, tabs, trail }: Props) {
  return <div className="stock-desk" data-testid="inventory-primary-row" data-inventory-header-row>
    <div className="stock-desk-bar">
      <button type="button" onClick={onAdd} aria-label="Add new tea" title="Add" className="stock-desk-icon stock-desk-add"><Plus size={16} aria-hidden="true" /></button>
      <label className="stock-desk-search">
        <Search size={14} aria-hidden="true" />
        <input ref={search.inputRef} value={search.value} onChange={event => search.onChange(event.target.value)}
          onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.blur(); }}
          aria-label={search.label} placeholder={search.placeholder ?? 'Search teas and sellers'} />
        {search.extra}
      </label>
      <span className="stock-desk-gap" aria-hidden="true" />
      {tools}
      <button type="button" data-testid="stock-quick-sale" onClick={onSale} aria-label="Quick sale" title="Quick sale" className="stock-desk-icon"><Receipt size={16} aria-hidden="true" /></button>
      <button type="button" onClick={onView} aria-label="View options" title="View options" aria-haspopup="dialog" className="stock-desk-icon"><SlidersHorizontal size={16} aria-hidden="true" /></button>
    </div>
    <div className="stock-desk-top">
      <div className="stock-desk-tools">{corner}</div>
      {tabs}
      <div className="stock-desk-trail">{trail}</div>
    </div>
  </div>;
}
