import '../../../../styles/manage-rooms.css';
import { useState, type ReactNode, type RefObject } from 'react';
import { MoreHorizontal, Plus, Receipt, Search } from 'lucide-react';
import { AnchoredMenu } from '../../../../components/shared/AnchoredMenu';

type Props = {
  search: { value: string; onChange: (value: string) => void; label: string; inputRef?: RefObject<HTMLInputElement | null>; extra?: ReactNode };
  onAdd: () => void;
  onSale: () => void;
  more: { open: boolean; onOpenChange: (open: boolean) => void; items: ReactNode };
  /** The folder tabs, on the list's top edge. */
  tabs: ReactNode;
  /** Filter chips at the tab row's end. The tabs do the work of Back and
   *  Forward here, so the row carries no arrows (Adrian, 2026-12-23); the
   *  browser's own back and forward still walk tabs and panels. */
  trail?: ReactNode;
};

/** Stock's desktop top row beside the supplier list (Adrian, 2026-12-20): over
 *  the side bar, Add, Search, Quick sale and More as icons; over the list, its
 *  folder tabs. The left cell is exactly the side bar's width, so the first tab
 *  starts where the list does. Add comes first and Search is a button that
 *  opens into a typing field (Adrian, 2026-12-22); it stays open while it
 *  holds words. */
export function StockDeskTop({ search, onAdd, onSale, more, tabs, trail }: Props) {
  const [typing, setTyping] = useState(false);
  const open = typing || search.value !== '';
  return <div className="stock-desk-top" data-testid="inventory-primary-row" data-inventory-header-row>
    <div className="stock-desk-tools">
      <button type="button" onClick={onAdd} aria-label="Add new tea" title="Add" className="stock-desk-icon stock-desk-add"><Plus size={16} aria-hidden="true" /></button>
      {open
        ? <label className="stock-desk-search">
          <Search size={14} aria-hidden="true" />
          <input ref={search.inputRef} autoFocus={typing} value={search.value} onChange={event => search.onChange(event.target.value)}
            onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
            onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.blur(); }}
            aria-label={search.label} placeholder="Search" />
          {search.extra}
        </label>
        : <button type="button" onClick={() => setTyping(true)} aria-label="Search inventory" title="Search" className="stock-desk-icon"><Search size={16} aria-hidden="true" /></button>}
      <span className="stock-desk-gap" aria-hidden="true" />
      <button type="button" data-testid="stock-quick-sale" onClick={onSale} aria-label="Quick sale" title="Quick sale" className="stock-desk-icon"><Receipt size={16} aria-hidden="true" /></button>
      <AnchoredMenu align="left" width={208} open={more.open} onOpenChange={more.onOpenChange}
        trigger={props => <button {...props} aria-label="Open inventory actions" title="More" className="stock-desk-icon"><MoreHorizontal size={16} aria-hidden="true" /></button>}>
        {() => <div className="flex flex-col py-1">{more.items}</div>}
      </AnchoredMenu>
    </div>
    {tabs}
    <div className="stock-desk-trail">{trail}</div>
  </div>;
}
