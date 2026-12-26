import { teaDropTarget } from './teaDrag';
import '../../../../styles/manage-rooms.css';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../../../components/shared/Button';
import type { Product } from '../../../types';
import { PREPARATION_NEED_LABELS, deriveInventoryStage, preparationNeed, type IncomingInventorySummary } from '../domain';
import { STOCK_GROUP_SWITCH } from '../config';
import { Link } from 'react-router-dom';
import { useLiveSearchParams } from '../../../../hooks/useStepParam';
import { withParam } from '../helpers';
import { teaPlace } from '../TeaPlace';
import { isCurateRow } from '../sampleRows';
import { isLow, isUnchecked } from '../phone/groupStock';
import { PhoneTeaSheet } from '../phone/PhoneTeaSheet';
import { StockTeaYours } from './StockTeaYours';
import { QuickPhotoSheet } from './QuickPhotoSheet';
import { stockNextStepLabel, useStockNextStep } from './StockCardSections';

// The rooms' pieces, passed on so InventoryView has one line to import them from.
export { ROOMS_MIN_WIDTH, colsBesideRail, yearUnderName, photoBesideName, useStockRooms } from './StockRooms';
export { RoomShelfTools } from './RoomTabs';

// Stock as a list you change where you read it (Adrian, 2026-11-25): grouped by
// supplier, a plain click opens the tea's editor under its row on the laptop and
// the 2026-10-08 panel on a phone. The pieces live here so InventoryView only
// wires them in.

/** Supplier · Type · Stage, three words beside the filters. Choosing the open
 *  one again goes back to Supplier, the page's starting point. */
export function StockGroupSwitch({ value, onChange, placement }: { value: string; onChange: (value: string) => void; placement: 'bar' | 'line' }) {
  // Above the groups when the page stands as rooms; beside the filters on a
  // narrower laptop; its own line under them on a phone.
  return <div role="group" aria-label="Group teas by" className={`stock-group-switch stock-group-switch-${placement}`} data-testid={`stock-group-switch-${placement}`}>
    {STOCK_GROUP_SWITCH.map(option => {
      const on = value === option.value;
      return <Button key={option.value} variant="plain" type="button" aria-pressed={on}
        onClick={() => onChange(on && option.value !== 'vendor' ? 'vendor' : option.value)}>{option.label}</Button>;
    })}
  </div>;
}

const STOCK_PLACES = [
  { value: 'private', label: 'Tea chest' }, // the private teas (Adrian, 2026-12-23)
  { value: 'shop', label: 'Shop' },
  { value: 'published', label: 'Published' },
] as const;
export type StockPlaceFilter = typeof STOCK_PLACES[number]['value'];

/** The place Stock is narrowed to, read from the address (?place=private|shop|published). */
export function readStockPlace(params: URLSearchParams): StockPlaceFilter | null {
  const value = params.get('place');
  return STOCK_PLACES.some(option => option.value === value) ? value as StockPlaceFilter : null;
}

/** Does a tea sit in the chosen place? No place chosen keeps every tea. */
export function inStockPlace(product: Product, place: StockPlaceFilter | null): boolean {
  return !place || teaPlace(product) === place;
}

/** Tea chest · Shop · Published, three words that narrow Stock to one place
 *  (Adrian, 2026-12-17: "only show stock in store vs personal"). Choosing the
 *  open one again shows every tea. The 'path' placement is the far left of
 *  Stock's top row (2026-12-19), with Samples first: it opens Stock's Samples view. 'line' is the phone's own line;
 *  'tabs' is the desktop list's folder tabs, each with its count. */
/** Stock's Samples view, shown as its own tab: on when that view is open. The
 *  tab is a step in the address (?view=samples); `leave` drops a remembered
 *  Samples view that the address does not name. */
export type StockSamplesTab = { on: boolean; count?: number; leave: () => void };
export function StockPlaceSwitch({ placement, products, allLabel = 'All teas', samples, way }: { placement: 'line' | 'path' | 'tabs'; products?: readonly Product[]; allLabel?: string; samples?: StockSamplesTab;
  /** The On the way tab: a step like Samples (?view=way). A tea dropped on Private while it is open has arrived. */
  way?: { on: boolean; count?: number; arrived: (productId: string) => void } }) {
  const [params, setParams] = useLiveSearchParams();
  const value = readStockPlace(params);
  const path = placement === 'path';
  const tabs = placement === 'tabs';
  const count = (place: StockPlaceFilter | null) => tabs && products ? <span className="stock-tab-count">{products.filter(product => !isCurateRow(product.id) && inStockPlace(product, place)).length}</span> : null;
  // The Notes and To write lists show teas wherever they stand, so choosing a place leaves it.
  // One write each time, so choosing a place is one step.
  const choose = (place: StockPlaceFilter | null) => {
    // Needs you is a list of its own over every place, so choosing a place leaves it too.
    // A list tapped a moment ago may not be drawn yet, so the address is asked too.
    const view = new URLSearchParams(window.location.search).get('view') ?? '';
    if (samples?.on || way?.on || ['samples', 'way', 'needs'].includes(view)) {
      samples?.leave();
      setParams(current => withParam(withParam(withParam(withParam(current, 'view', null), 'step', null), 'way', null), 'place', place));
    } else setParams(current => withParam(current.get('view') === 'write' ? withParam(current, 'view', null) : current, 'place', place), { replace: true }); // history: refine
  };
  const openView = (view: 'samples' | 'way') => setParams(current => ['triage', 'place', 'step', 'way'].reduce((next, key) => withParam(next, key, null), withParam(current, 'view', view)));
  const openSamples = () => { if (!samples?.on) openView('samples'); };
  const words = STOCK_PLACES.map(option => {
    const on = value === option.value && !samples?.on && !way?.on;
    return <Button key={option.value} variant="plain" type="button" aria-pressed={on} className={path ? 'stock-path-word' : tabs ? 'stock-tab' : undefined}
      {...(way?.on && option.value === 'private' ? teaDropTarget(way.arrived) : {})}
      onClick={() => choose(on && !tabs ? null : option.value)}>{option.label}{count(option.value)}</Button>;
  });
  // Folder tabs on the list's top edge (Adrian, 2026-12-20): All teas first,
  // its tab joined to a square corner of the list below it.
  if (tabs) return <nav aria-label="Where teas are on their path" className="stock-tabs" data-testid="stock-path-words">
    <Button variant="plain" type="button" aria-pressed={!value && !samples?.on && !way?.on} className="stock-tab" onClick={() => choose(null)}>{allLabel}{count(null)}</Button>
    {samples
      ? <Button variant="plain" type="button" aria-pressed={samples.on} className="stock-tab" onClick={openSamples}>Samples{samples.on && samples.count != null ? <span className="stock-tab-count">{samples.count}</span> : null}</Button>
      : <Link to="/admin/stock?view=samples" className="stock-tab">Samples</Link>}
    {way ? <Button variant="plain" type="button" aria-pressed={way.on} className="stock-tab" onClick={() => { if (!way.on) openView('way'); }}>On the way{way.on && way.count != null ? <span className="stock-tab-count">{way.count}</span> : null}</Button> : null}{words}
  </nav>;
  if (path) return <nav aria-label="Where teas are on their path" className="stock-path-words" data-testid="stock-path-words">
    <Link to="/admin/stock?view=samples" className="stock-path-word">Samples</Link>{words}
  </nav>;
  return <div role="group" aria-label="Show teas in" className="stock-group-switch stock-group-switch-line" data-testid="stock-place-switch-line">{words}</div>;
}

/** Tea | Wares over the supplier list, level with the tabs (Adrian, 2026-12-23):
 *  each side has its own suppliers, so the switch sits with them. */
export function StockCorpusSwitch({ value, onChange }: { value: 'tea' | 'teaware'; onChange: (value: 'tea' | 'teaware') => void }) {
  return <div role="group" aria-label="Tea or wares" className="stock-group-switch stock-group-switch-rail" data-testid="stock-corpus-switch">
    {([['tea', 'Tea'], ['teaware', 'Wares']] as const).map(([key, label]) => <Button key={key} variant="plain" type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{label}</Button>)}
  </div>;
}

/** The group line's warnings: how many are low and how many were never counted. */
export function StockGroupFlags({ items }: { items: readonly Product[] }) {
  const low = items.filter(isLow).length;
  const uncounted = items.filter(isUnchecked).length;
  if (!low && !uncounted) return null;
  return <span className="stock-group-flags" data-testid="stock-group-flags">
    {low > 0 && <span className="text-tea-gold">{low} low</span>}
    {uncounted > 0 && <span>{uncounted} uncounted</span>}
  </span>;
}

/** The visible way to give supplier-less teas a supplier. */
export function AssignSupplierButton({ onClick }: { onClick: () => void }) {
  return <Button variant="plain" type="button" data-testid="assign-supplier" onClick={onClick}
    className="tap-target !text-tea-gold hover:!text-tea-gold-lt text-ui-12 whitespace-nowrap px-2">Assign a supplier</Button>;
}

/** "needs a cost", "needs a bag weight"... for a tea still in Needs preparation. */
export function needLabelFor(product: Product, incoming?: IncomingInventorySummary): string | undefined {
  if (deriveInventoryStage(product, incoming) !== 'needs_preparation') return undefined;
  const label = PREPARATION_NEED_LABELS[preparationNeed(product)];
  return label.charAt(0).toLowerCase() + label.slice(1);
}

interface RowEditingOptions {
  groupBy: string | null;
  category: string;
  products: readonly Product[];
  allProducts: readonly Product[];
  incoming: Readonly<Record<string, IncomingInventorySummary>>;
  isMobile: boolean;
  setExpandedRowId: (update: (prev: string | null) => string | null) => void;
  openRecord: (product: Product) => void;
  openSupplier: (product: Product) => void;
  openListingReview: (id: string) => void;
  startTasting: (product: Product) => void;
  onUpdate: (id: string, field: keyof Product, value: any, options?: { throwOnError?: boolean }) => unknown;
  onMovementRecorded: (productId: string, afterBalance: number, unit: 'g' | 'unit') => void;
}

export function useStockRowEditing(o: RowEditingOptions) {
  const [phoneSheetId, setPhoneSheetId] = useState<string | null>(null);
  const [photoProduct, setPhotoProduct] = useState<Product | null>(null);
  const isMobileRef = useRef(o.isMobile);
  useLayoutEffect(() => { isMobileRef.current = o.isMobile; }, [o.isMobile]);
  const { setExpandedRowId } = o;
  const latest = useRef(o);
  useLayoutEffect(() => { latest.current = o; });

  /** A plain click opens the tea without moving the list: its room on the right
   *  on a laptop, the panel on a phone. The editor under the row stays on a long press. */
  const openTea = useCallback((productId: string) => {
    if (isMobileRef.current) { setPhoneSheetId(prev => (prev === productId ? null : productId)); return; }
    const { products, allProducts, openRecord } = latest.current;
    const product = products.find(candidate => candidate.id === productId) ?? allProducts.find(candidate => candidate.id === productId);
    if (product) { setExpandedRowId(() => null); openRecord(product); }
  }, [setExpandedRowId]);

  // The Stage grouping heads these runs itself, so the marks are for every other grouping.
  const needLabelById = useMemo(() => {
    const labels = new Map<string, string>();
    if (o.groupBy === 'stage' || o.category !== 'tea') return labels;
    for (const product of o.products) {
      // A missing count is already the ring beside the stock number; no words for it (Adrian, 2026-12-18).
      if (preparationNeed(product) === 'count') continue;
      const label = needLabelFor(product, o.incoming[product.id]);
      if (label) labels.set(product.id, label);
    }
    return labels;
  }, [o.groupBy, o.category, o.products, o.incoming]);

  const nextStep = useStockNextStep(o.openRecord, o.openListingReview);
  const editorExtras = (product: Product) => {
    const stage = deriveInventoryStage(product, o.incoming[product.id]);
    const label = stockNextStepLabel(product, stage);
    const close = () => setExpandedRowId(() => null);
    return {
      // A sample's photos are kept on its Curate record, so its record opens instead.
      onPhoto: (p: Product) => { close(); if (isCurateRow(p.id)) o.openRecord(p); else setPhotoProduct(p); },
      onTaste: (p: Product) => { close(); o.startTasting(p); },
      nextStep: label ? { label, run: () => { close(); nextStep(product, stage); } } : null,
    };
  };

  const sheetProduct = o.isMobile && phoneSheetId
    ? o.products.find(product => product.id === phoneSheetId) ?? o.allProducts.find(product => product.id === phoneSheetId)
    : undefined;
  const sheets: ReactNode = <>
    {photoProduct && <QuickPhotoSheet product={photoProduct}
      onSave={async (field, value) => { await o.onUpdate(photoProduct.id, field, value, { throwOnError: true }); }}
      onClose={() => setPhotoProduct(null)} />}
    {sheetProduct && <PhoneTeaSheet product={sheetProduct} onClose={() => setPhoneSheetId(null)}
      onOpenEditor={product => { setPhoneSheetId(null); o.openRecord(product); }}
      onOpenSource={o.openSupplier} onUpdate={(id, field, value) => { void o.onUpdate(id, field, value); }}
      yours={<StockTeaYours key={sheetProduct.id} tea={sheetProduct} onTaste={editorExtras(sheetProduct).onTaste} onPhoto={editorExtras(sheetProduct).onPhoto} />}
      onMovementRecorded={o.onMovementRecorded} />}
  </>;

  return { openTea, needLabelById, editorExtras, sheets };
}
