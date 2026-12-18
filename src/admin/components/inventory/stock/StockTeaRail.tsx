import { ChevronLeft, ChevronRight, ExternalLink, Plus, Receipt, Share2, X } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../../components/shared/Button';
import { TeaCup } from '../../../../components/TeaCupIcon';
import { TeaPlaceSwitch, type PlaceWrite } from '../TeaPlace';
import { CountFreshness } from '../CountFreshness';
import { WrittenMark } from '../WrittenMark';
import { HouseNameField, moneyMark } from '../phone/SampleDecide';
import { StockLedgerPanel } from '../../StockLedgerPanel';
import { teaMissingItems, type TeaPageSection } from './TeaPage';
import { getTeaReadiness } from '../domain';
import { fmtNum } from '../../../../utils/formatNumber';
import { api } from '../../../../lib/api';
import { stockPlacesKey } from '../../../../lib/stockPlacesApi';
import { buildPublicProductHref } from '../../../../lib/publicProductNavigation';
import type { Product } from '../../../types';
import { useTeaShortCode } from '../../../hooks/useTeaShortCode';

/**
 * A tea opened beside the list takes the rail's place: what is changed day to
 * day, the things done to one tea, and everything else one button away
 * (Adrian, 2026-12-18: "take over the left panel... then there's a button to
 * give me the rest"; then "a taste button, add to invoice, a share button...
 * let's do it all like this"). The list keeps every column and never moves.
 */
export function StockTeaRail({ tea, back, supplierCode, order, onOpen, onClose, onAll, onPhoto, onRecount, onTaste, onInvoice, onShare, onWrite }: {
  tea: Product;
  /** What the rail held before, named on the way back. */
  back: string;
  supplierCode?: string | null;
  /** The teas in the order the list shows them, for the arrows. */
  order: readonly Product[];
  onOpen: (tea: Product) => void;
  onClose: () => void;
  /** The full details, opened at one of its parts. */
  onAll: (part?: TeaPageSection) => void;
  onPhoto?: (tea: Product) => void;
  onRecount?: (tea: Product, from: HTMLElement) => void;
  onTaste?: (tea: Product) => void;
  /** The quick invoice, with this tea on it. */
  onInvoice?: () => void;
  /** The share sheet, with this tea in it. */
  onShare?: () => void;
  onWrite: (id: string, field: keyof Product, value: unknown) => Promise<void>;
}) {
  const code = useTeaShortCode(tea);
  const at = order.findIndex(product => product.id === tea.id);
  const step = (by: number) => { const next = order[at + by]; if (next) onOpen(next); };
  const photos = [tea.imageUrl, ...(tea.additionalImages ?? [])].filter(Boolean);
  const ware = tea.type === 'Teaware';
  const unit = ware ? 'pc' : 'g';
  const amount = ware ? fmtNum(tea.quantityUnits ?? 0) : Number((Number(tea.stockGrams) || 0).toFixed(2));
  const missing = teaMissingItems(tea, getTeaReadiness(tea).missing);
  // Where it is kept, from the same read the Place switch and Change stock use.
  const places = useQuery({ queryKey: stockPlacesKey(tea.id), queryFn: () => api.stockPlaces.forProduct(tea.id), enabled: !ware && !!tea.stockVerifiedAt, staleTime: 60_000 });
  const keptAt = (places.data?.stock_places?.places ?? []).filter(row => row.amount > 0).map(row => row.name).join(', ');
  const subline = [tea.chineseName, tea.year].filter(Boolean).join(' · ');

  const line = (label: string, value: ReactNode, open?: (event: MouseEvent<HTMLButtonElement>) => void, note?: ReactNode) => (
    <div className="stock-tea-rail-line">
      <span className="stock-switch-label">{label}</span>
      <span className="stock-tea-rail-right">
        {open ? <Button variant="plain" type="button" className="tap-target stock-tea-rail-value" onClick={open}>{value}</Button> : <span className="stock-tea-rail-value">{value}</span>}
        {note ? <span className="stock-tea-rail-note">{note}</span> : null}
      </span>
    </div>
  );
  const act = (label: string, icon: ReactNode, run?: () => void) => run
    ? <Button variant="plain" type="button" className="stock-tea-rail-act" onClick={run}>{icon}<span>{label}</span></Button> : null;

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

    {photos[0] ? <button type="button" className="stock-tea-rail-lead" aria-label="Photos" onClick={() => onPhoto?.(tea)}><img src={photos[0]} alt="" /></button> : null}
    <div className="stock-tea-rail-thumbs">
      {photos.slice(1).map(url => <button key={url} type="button" className="tap-target" aria-label="Photos" onClick={() => onPhoto?.(tea)}><span><img src={url} alt="" /></span></button>)}
      {onPhoto && <button type="button" className="tap-target" aria-label="Add a photo" onClick={() => onPhoto(tea)}><span className="stock-tea-rail-add"><Plus size={16} aria-hidden="true" /></span></button>}
    </div>

    <h2 className="stock-tea-rail-name">{tea.productName} <WrittenMark product={tea} /></h2>
    {subline ? <p className="stock-tea-rail-sub">{subline}</p> : null}
    <HouseNameField key={tea.id} value={tea.givenName === tea.productName ? '' : tea.givenName} emptyLabel="add a name" aria={`House name for ${tea.productName}`}
      onSave={value => { onWrite(tea.id, 'givenName', value).catch(() => {}); }} className="text-ui-13" />

    {missing.length > 0 ? <div className="stock-tea-rail-missing">
      {missing.map(item => <Button key={item.key} variant="plain" type="button" onClick={() => item.key === 'photo' && onPhoto ? onPhoto(tea) : onAll(item.section)}>{item.label}<ChevronRight size={12} aria-hidden="true" /></Button>)}
    </div> : null}

    <div className="stock-tea-rail-acts">
      {act('Taste', <TeaCup size={16} aria-hidden="true" />, onTaste ? () => onTaste(tea) : undefined)}
      {act('Invoice', <Receipt size={16} aria-hidden="true" />, onInvoice)}
      {act('Share', <Share2 size={16} aria-hidden="true" />, onShare)}
      {tea.isPublic ? <a className="stock-tea-rail-act" href={buildPublicProductHref({ id: tea.id })} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" /><span>Shop</span></a> : null}
    </div>

    <div className="stock-tea-rail-lines">
      {!ware && line('Place', <TeaPlaceSwitch product={tea} count={onRecount ? trigger => onRecount(tea, trigger) : undefined}
        write={(change: PlaceWrite) => onWrite(tea.id, change.field, change.value)} publish={async () => onAll('listed')} />)}
      {line('Stock', <span className="inline-flex items-center gap-1.5">{amount} {unit}<CountFreshness product={tea} /></span>, onRecount ? event => onRecount(tea, event.currentTarget) : undefined, keptAt || undefined)}
      {line('Price', tea.pricePerGramUSD == null ? 'Set a price' : <>${fmtNum(tea.pricePerGramUSD)}<span className="text-ui-12 text-tea-text-sec"> / {unit}</span></>, () => onAll('price'))}
      {line('Cost', tea.costAmount == null ? 'Add the cost' : `${moneyMark(tea.costCurrency)}${fmtNum(tea.costAmount)}`, () => onAll('price'),
        tea.costPerGramUSD == null ? undefined : `$${fmtNum(tea.costPerGramUSD)} / ${unit}`)}
      {line('Kind', [tea.type, tea.form].filter(Boolean).join(' · ') || 'Choose', () => onAll('tea'))}
      {tea.vendor ? line('Supplier', <>{tea.vendor}{supplierCode ? <span className="stock-room-code"> {supplierCode}</span> : null}</>) : null}
    </div>

    <div className="stock-tea-rail-recent">
      <StockLedgerPanel productId={tea.id} productName={tea.productName} recent={3} onSeeAll={() => onAll('stock')} />
    </div>

    <Button variant="plain" type="button" className="stock-tea-rail-all" onClick={() => onAll()}>Everything else<ChevronRight size={14} aria-hidden="true" /></Button>
  </aside>;
}
