import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Button } from '../../../../components/shared/Button';
import { TeaPlaceSwitch, type PlaceWrite } from '../TeaPlace';
import { CountFreshness } from '../CountFreshness';
import { HouseNameField } from '../phone/SampleDecide';
import { fmtNum } from '../../../../utils/formatNumber';
import type { Product } from '../../../types';
import { useTeaShortCode } from '../../../hooks/useTeaShortCode';

/**
 * A tea opened beside the list takes the rail's place: the few things changed
 * day to day, with everything else one button away (Adrian, 2026-12-18: "take
 * over the left panel... then there's a button to give me the rest"). The list
 * keeps every column and never moves.
 */
export function StockTeaRail({ tea, back, supplierCode, order, onOpen, onClose, onAll, onPhoto, onRecount, onWrite }: {
  tea: Product;
  /** What the rail held before, named on the way back. */
  back: string;
  supplierCode?: string | null;
  /** The teas in the order the list shows them, for the arrows. */
  order: readonly Product[];
  onOpen: (tea: Product) => void;
  onClose: () => void;
  /** The full details; `tab` jumps to a part of them. */
  onAll: (tab?: string) => void;
  onPhoto?: (tea: Product) => void;
  onRecount?: (tea: Product, from: HTMLElement) => void;
  onWrite: (id: string, field: keyof Product, value: unknown) => Promise<void>;
}) {
  const code = useTeaShortCode(tea);
  const at = order.findIndex(product => product.id === tea.id);
  const step = (by: number) => { const next = order[at + by]; if (next) onOpen(next); };
  const photos = [tea.imageUrl, ...(tea.additionalImages ?? [])].filter(Boolean);
  const ware = tea.type === 'Teaware';
  const amount = ware ? `${fmtNum(tea.quantityUnits ?? 0)} pc` : `${Number((Number(tea.stockGrams) || 0).toFixed(2))} g`;
  const line = (label: string, value: React.ReactNode, open?: (event: MouseEvent<HTMLButtonElement>) => void) => (
    <div className="stock-tea-rail-line">
      <span className="stock-switch-label">{label}</span>
      {open ? <Button variant="plain" type="button" className="tap-target stock-tea-rail-value" onClick={open}>{value}</Button> : <span className="stock-tea-rail-value">{value}</span>}
    </div>
  );

  return <aside aria-label={`${tea.productName}: quick details`} data-testid="stock-tea-rail" className="stock-rooms-rail stock-tea-rail custom-scrollbar">
    <div className="stock-tea-rail-top">
      <Button variant="plain" type="button" className="tap-target inline-flex items-center gap-1 text-ui-13 text-tea-text-sec hover:text-tea-text" onClick={onClose}>
        <ChevronLeft size={14} aria-hidden="true" />{back}
      </Button>
      <span className="ml-auto font-mono text-ui-11 tracking-[0.06em] text-tea-text-sec tabular-nums">{code}</span>
      <Button variant="plain" type="button" className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Previous tea" disabled={at <= 0} onClick={() => step(-1)}><ChevronLeft size={16} aria-hidden="true" /></Button>
      <Button variant="plain" type="button" className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Next tea" disabled={at < 0 || at >= order.length - 1} onClick={() => step(1)}><ChevronRight size={16} aria-hidden="true" /></Button>
      <Button variant="plain" type="button" className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Close" onClick={onClose}><X size={16} aria-hidden="true" /></Button>
    </div>

    {photos[0]
      ? <button type="button" className="stock-tea-rail-lead" aria-label="Photos" onClick={() => onPhoto?.(tea)}><img src={photos[0]} alt="" /></button>
      : null}
    <div className="stock-tea-rail-thumbs">
      {photos.slice(1).map(url => <button key={url} type="button" className="tap-target" aria-label="Photos" onClick={() => onPhoto?.(tea)}><span><img src={url} alt="" /></span></button>)}
      {onPhoto && <button type="button" className="tap-target" aria-label="Add a photo" onClick={() => onPhoto(tea)}><span className="stock-tea-rail-add"><Plus size={16} aria-hidden="true" /></span></button>}
    </div>

    <h2 className="stock-tea-rail-name">{tea.productName}</h2>
    <HouseNameField key={tea.id} value={tea.givenName === tea.productName ? '' : tea.givenName} emptyLabel="add a name" aria={`House name for ${tea.productName}`}
      onSave={value => { onWrite(tea.id, 'givenName', value).catch(() => {}); }} className="text-ui-13" />

    <div className="stock-tea-rail-lines">
      {!ware && line('Place', <TeaPlaceSwitch product={tea} count={onRecount ? trigger => onRecount(tea, trigger) : undefined}
        write={(change: PlaceWrite) => onWrite(tea.id, change.field, change.value)} publish={async () => onAll('links')} />)}
      {line('Stock', <span className="inline-flex items-center gap-1.5">{amount}<CountFreshness product={tea} /></span>, onRecount ? event => onRecount(tea, event.currentTarget) : undefined)}
      {line('Price', tea.pricePerGramUSD == null ? 'Set a price' : <>{fmtNum(tea.pricePerGramUSD)}<span className="text-ui-12 text-tea-text-sec"> / {ware ? 'pc' : 'g'}</span></>, () => onAll('money'))}
      {line('Kind', [tea.type, tea.form].filter(Boolean).join(' · ') || 'Choose', () => onAll('details'))}
      {tea.vendor ? line('Supplier', <>{tea.vendor}{supplierCode ? <span className="stock-room-code"> {supplierCode}</span> : null}</>) : null}
    </div>

    <Button variant="plain" type="button" className="stock-tea-rail-all" onClick={() => onAll()}>Everything else<ChevronRight size={14} aria-hidden="true" /></Button>
  </aside>;
}
