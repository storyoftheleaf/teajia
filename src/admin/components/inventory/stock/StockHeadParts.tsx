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

/** Cards or Table. On a laptop it sits small in the top bar with Edit and Add (Adrian, 2026-12-18). */
export function StockLayoutChoice({ cards, onChoose, top = false }: { cards: boolean; onChoose: (layout: 'cards' | 'table') => void; top?: boolean }) {
  return <div className={`stock-layout-actions${top ? ' stock-layout-top' : ''}`} {...(top ? { role: 'group', 'aria-label': 'Stock layout' } : {})}>
    <button type="button" aria-pressed={cards} onClick={() => onChoose('cards')}>Cards</button>
    <button type="button" aria-pressed={!cards} onClick={() => onChoose('table')}>Table</button>
  </div>;
}
