import { VendorFacePhotoButton } from '../../../../components/vendors/VendorFacePhotoButton';
import type { Product } from '../../../types';

export { moveTeaToSupplier, teaDropTarget } from './teaDrag';

/** The supplier's face, small, before its name; drop a new picture on it to
 *  change it (Adrian, 2026-12-18). Nothing when the supplier has no card yet. */
export function SupplierFace({ label, items, cardOf }: {
  label: string; items: readonly Product[];
  cardOf: (name: string, vendorId: string | undefined) => { id: string; photo?: string } | null;
}) {
  const card = cardOf(label, items.find(product => product.vendorId)?.vendorId);
  return card ? <VendorFacePhotoButton look="avatar" vendorId={card.id} vendorName={label} hasFace={Boolean(card.photo)} photoUrl={card.photo} className="stock-group-face" /> : null;
}

/** The supplier's V number after its name; its teas below show only T12
 *  (Adrian, 2026-12-18). Nothing until the supplier has a number. */
export function supplierCodeOf(label: string, items: readonly { vendorId?: string }[],
  cardOf: ((name: string, vendorId: string | undefined) => { code?: string } | null) | undefined): string | undefined {
  return cardOf?.(label, items.find(product => product.vendorId)?.vendorId)?.code;
}

/** The supplier's face photo, for places that show it without the drop-to-change button (the rail). */
export function supplierPhotoOf(label: string, items: readonly { vendorId?: string }[],
  cardOf: ((name: string, vendorId: string | undefined) => { photo?: string } | null) | undefined): string | undefined {
  return cardOf?.(label, items.find(product => product.vendorId)?.vendorId)?.photo;
}

export function SupplierCode({ label, items, cardOf }: {
  label: string; items: readonly Product[];
  cardOf: (name: string, vendorId: string | undefined) => { code?: string } | null;
}) {
  const code = supplierCodeOf(label, items, cardOf);
  return code ? <span className="stock-group-code" data-testid="stock-group-code">{code}</span> : null;
}

/** Samples he turned down stay out of the list until asked for. */
export function RejectedSamplesToggle({ count, shown, onToggle }: { count: number; shown: boolean; onToggle: () => void }) {
  return count > 0 ? <button type="button" onClick={onToggle} aria-pressed={shown} className="block w-full px-5 py-2.5 text-left text-ui-12 text-tea-text-sec hover:text-tea-text border-b border-tea-border">
    {shown ? 'Hide rejected' : `Rejected ${count}, show`}
  </button> : null;
}

/** Sheet or Cards: the same teas, two ways to look (Adrian, 2026-12-22). It
 *  stands at the end of the filter row, over the list it changes. */
export function StockLayoutChoice({ cards, onChoose }: { cards: boolean; onChoose: (layout: 'cards' | 'table') => void }) {
  return <div className="stock-layout-pair" role="group" aria-label="Sheet or Cards">
    {(['table', 'cards'] as const).map(layout => <button key={layout} type="button" aria-pressed={cards === (layout === 'cards')} onClick={() => onChoose(layout)}>{layout === 'cards' ? 'Cards' : 'Sheet'}</button>)}
  </div>;
}
