import '../../../../styles/manage-rooms.css';
import type { ReactNode, RefObject } from 'react';
import { MoreHorizontal, Plus, Receipt, Search } from 'lucide-react';
import { AnchoredMenu } from '../../../../components/shared/AnchoredMenu';
import { AdminHistoryArrows } from '../../AdminHistoryBar';

type Props = {
  search: { value: string; onChange: (value: string) => void; label: string; inputRef?: RefObject<HTMLInputElement | null>; extra?: ReactNode };
  onAdd: () => void;
  onSale: () => void;
  more: { open: boolean; onOpenChange: (open: boolean) => void; items: ReactNode };
  /** The folder tabs, on the list's top edge. */
  tabs: ReactNode;
  /** Filter chips and anything else that ends the tab row. */
  trail?: ReactNode;
};

/** Stock's desktop top row beside the supplier list (Adrian, 2026-12-20): over
 *  the side bar, search with Add, Quick sale and More as icons; over the list,
 *  its folder tabs. The left cell is exactly the side bar's width, so the first
 *  tab starts where the list does. */
export function StockDeskTop({ search, onAdd, onSale, more, tabs, trail }: Props) {
  return <div className="stock-desk-top" data-testid="inventory-primary-row" data-inventory-header-row>
    <div className="stock-desk-tools">
      <AdminHistoryArrows size={16} />
      <label className="stock-desk-search">
        <Search size={14} aria-hidden="true" />
        <input ref={search.inputRef} value={search.value} onChange={event => search.onChange(event.target.value)}
          onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.blur(); }}
          aria-label={search.label} placeholder="Search" />
        {search.extra}
      </label>
      <button type="button" onClick={onAdd} aria-label="Add new tea" title="Add" className="stock-desk-icon stock-desk-add"><Plus size={16} aria-hidden="true" /></button>
      <button type="button" data-testid="stock-quick-sale" onClick={onSale} aria-label="Quick sale" title="Quick sale" className="stock-desk-icon"><Receipt size={16} aria-hidden="true" /></button>
      <AnchoredMenu align="left" width={208} open={more.open} onOpenChange={more.onOpenChange}
        trigger={props => <button {...props} aria-label="Open inventory actions" title="More" className="stock-desk-icon"><MoreHorizontal size={16} aria-hidden="true" /></button>}>
        {() => <div className="flex flex-col py-1">{more.items}</div>}
      </AnchoredMenu>
    </div>
    {tabs}
    {trail && <div className="stock-desk-trail">{trail}</div>}
  </div>;
}
