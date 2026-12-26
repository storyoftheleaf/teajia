import { ChevronLeft, ChevronRight, ExternalLink, Plus, Receipt, Share2, X } from 'lucide-react';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../../components/shared/Button';
import { TeaCup } from '../../../../components/TeaCupIcon';
import { TeaPlaceSwitch, countedOn, type PlaceWrite } from '../TeaPlace';
import { CountFreshness, unknownAmount } from '../CountFreshness';
import { WrittenMark } from '../WrittenMark';
import { moneyMark } from '../../../../lib/currency';
import { HouseNameField } from '../phone/SampleDecide';
import { CollectionPill } from '../../collections/CollectionPill';
import { teaMissingItems, type TeaPageSection } from './TeaPage';
import { getTeaReadiness, missingListingFacts } from '../domain';
import { TEAWARE_KINDS, teawareKindId, teawareKindLabel } from '../../../../lib/teawareKinds';
import { fmtNum, fmtShopPrice } from '../../../../utils/formatNumber';
import { api } from '../../../../lib/api';
import { stockPlacesKey } from '../../../../lib/stockPlacesApi';
import { buildPublicProductHref } from '../../../../lib/publicProductNavigation';
import { useStepParam } from '../../../../hooks/useStepParam';
import type { Product } from '../../../types';
import { useTeaShortCode } from '../../../hooks/useTeaShortCode';
import { GhostInput, GhostTextarea } from '../../ProductEditPanel';
import { TYPE_OPTIONS } from '../config';
import { RailAddToOrder } from './RailAddToOrder';
import { DevelopTea } from '../../../../components/curate/DevelopTea';
import { StockTeaSource, useTeaSource } from './StockTeaSource';
import { StockTeaYours, TeaSideSwitch, useTalkOpensYours } from './StockTeaYours';
import { mediaUrl } from '../../../../lib/mediaUrl';
import { WHOLE_UNIT_LABEL, quoteGrams } from '../../../../lib/teaPricing';

/**
 * A tea opened beside the list takes the rail's place, for editing, not for
 * show (Adrian, 2026-12-19: "The whole point of this section is editing
 * information"). One row of photos, the name typed over in place, then a
 * Quick | Deep | Mine switch: Quick holds what is changed day to day, Deep the
 * names, origin, story, quote and orders, with Everything else for the rest, and
 * Mine what a person says and tastes. The list never moves.
 */
export function StockTeaRail({ tea, back, supplierCode, order, onOpen, onClose, onAll, onPhoto, onRecount, onTaste, onShare, onWrite, onRemove }: {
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
  /** The share sheet, with this tea in it. */
  onShare?: () => void;
  onWrite: (id: string, field: keyof Product, value: unknown) => Promise<void>;
  /** Delete this tea, after the page's own confirmation (Adrian, 2026-12-19: "a good way to delete"). */
  onRemove?: (tea: Product) => void;
}) {
  const code = useTeaShortCode(tea);
  const at = order.findIndex(product => product.id === tea.id);
  const step = (by: number) => { const next = order[at + by]; if (next) onOpen(next); };
  // Stored photos name the old media host; mediaUrl serves them from this site, or they show broken.
  const photos = [tea.imageUrl, ...(tea.additionalImages ?? [])].filter((url): url is string => !!url).map(url => mediaUrl(url));
  const ware = tea.type === 'Teaware';
  const unit = ware ? 'pc' : 'g';
  const kind = teawareKindId(tea.teawareCategory);
  const amount = ware ? fmtNum(tea.quantityUnits ?? 0, 0) : Number((Number(tea.stockGrams) || 0).toFixed(2));
  const missing = teaMissingItems(tea, ware ? missingListingFacts(tea) : getTeaReadiness(tea).missing);
  // Where it is kept, from the same read the Place switch and Change stock use.
  const places = useQuery({ queryKey: stockPlacesKey(tea.id), queryFn: () => api.stockPlaces.forProduct(tea.id), enabled: !!tea.stockVerifiedAt, staleTime: 60_000 });
  const keptAt = (places.data?.stock_places?.places ?? []).filter(row => row.amount > 0).map(row => row.name).join(', ');
  const [ordering, setOrdering] = useState(false);
  // Quick or Deep is a step in the address, so Back walks it (Adrian, 2026-12-19: "I like Toggle. For quick or deep").
  const [side, setSide] = useStepParam('side');
  const source = useTeaSource(tea);
  useTalkOpensYours(tea.id, setSide);
  const deep = side === 'deep';
  // The third side holds what a person puts in: talking, tasting, photos (Adrian, 2026-12-23:
  // "this is where I talk into it and where I taste it"). Quick and Deep are filled by machine and corrected.
  const yours = side === 'yours';
  // Last counted, in words: no stock history here (Adrian, 2026-12-19: "We can just have a simple last counted").
  const counted = tea.stockVerifiedAt ? `Counted ${countedOn(tea.stockVerifiedAt)}` : 'Never counted';
  // Every value shown here is typed over in place (Adrian, 2026-12-18: "All the things that are displaying should be editable").
  const save = (field: keyof Product) => (value: unknown) => onWrite(tea.id, field, value);
  const edit = (field: keyof Product, value: string | number | null | undefined, label: string, type: 'text' | 'number' = 'text', placeholder = '') =>
    <GhostInput key={`${tea.id}-${String(field)}`} value={value ?? ''} onSave={save(field)} ariaLabel={`${label} for ${tea.productName}`} type={type} placeholder={placeholder} align={type === 'number' ? 'right' : 'left'} className="stock-tea-rail-edit" />;
  const selling = tea.fixedRetailPriceUSD ?? tea.pricePerGramUSD;
  // A cake, brick or box is bought and sold by the piece: its weight, the price and cost of one, and how many are here (Adrian, 2026-12-20).
  const pieceWord = ware ? undefined : WHOLE_UNIT_LABEL[tea.form ?? ''] ?? (tea.soldInWholeUnits ? 'Piece' : undefined);
  const piece = pieceWord && tea.pieceWeightG && tea.pieceWeightG > 0 ? tea.pieceWeightG : null;
  const pieceName = pieceWord?.toLowerCase();
  // The shared formatter, whole when whole and cents otherwise.
  const shown = (value: number, most: number) => fmtNum(Math.round(value * 10 ** most) / 10 ** most, Number.isInteger(Math.round(value * 10 ** most) / 10 ** most) ? 0 : most);
  const plain = (value: number) => shown(value, 1);
  const money = (value: number) => shown(value, 2);
  const pieces = (grams: number) => `${plain(grams / (piece ?? 1))} ${pieceName}${Math.abs(grams - (piece ?? 0)) < 0.05 ? '' : 's'}`;
  const paidFor = tea.quantityPurchased > 0 ? tea.quantityPurchased : null;
  const costEach = piece && paidFor && tea.costAmount != null ? tea.costAmount / paidFor * piece : null;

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
    <div className="stock-tea-rail-top" data-tea-rail-head="">
      <Button variant="plain" type="button" className="tap-target inline-flex items-center gap-1 text-ui-13 text-tea-text-sec hover:text-tea-text" onClick={onClose}>
        <ChevronLeft size={14} aria-hidden="true" />{back}
      </Button>
      <span className="ml-auto font-mono text-ui-11 tracking-[0.06em] text-tea-text-sec tabular-nums">{code}</span>
      <Button variant="plain" type="button" className="tap-target text-tea-text-sec hover:text-tea-text" aria-label={ware ? 'Previous piece' : 'Previous tea'} disabled={at <= 0} onClick={() => step(-1)}><ChevronLeft size={16} aria-hidden="true" /></Button>
      <Button variant="plain" type="button" className="tap-target text-tea-text-sec hover:text-tea-text" aria-label={ware ? 'Next piece' : 'Next tea'} disabled={at < 0 || at >= order.length - 1} onClick={() => step(1)}><ChevronRight size={16} aria-hidden="true" /></Button>
      <Button variant="plain" type="button" className="tap-target text-tea-text-sec hover:text-tea-text" aria-label="Close" onClick={onClose}><X size={16} aria-hidden="true" /></Button>
    </div>

    {/* One row of photos: a small square, the others beside it, then add (Adrian, 2026-12-19). */}
    <div className="stock-tea-rail-photos">
      {photos.map((url, index) => <button key={url} type="button" className={index === 0 ? 'stock-tea-rail-lead' : 'stock-tea-rail-thumb'} aria-label="Photos" onClick={() => onPhoto?.(tea)}><img src={url} alt="" /></button>)}
      {onPhoto && <button type="button" className="stock-tea-rail-thumb stock-tea-rail-add" aria-label="Add a photo" onClick={() => onPhoto(tea)}><Plus size={16} aria-hidden="true" /></button>}
    </div>

    <h2 className="stock-tea-rail-name"><span className="min-w-0 flex-1">{edit('productName', tea.productName, 'Name')}</span> <WrittenMark product={tea} /></h2>

    <TeaSideSwitch sides={['quick', 'deep', 'yours']} side={side} onSide={setSide} label="Quick, deep or mine" className="stock-group-switch stock-group-switch-rail stock-tea-rail-side" />

    {yours ? <StockTeaYours key={tea.id} tea={tea} onTaste={onTaste} onPhoto={onPhoto} /> : deep ? <>
      {missing.length > 0 ? <div className="stock-tea-rail-missing">
        {missing.map(item => <Button key={item.key} variant="plain" type="button" onClick={() => item.key === 'photo' && onPhoto ? onPhoto(tea) : onAll(item.section)}>{item.label}<ChevronRight size={12} aria-hidden="true" /></Button>)}
      </div> : null}
      <div className="stock-tea-rail-lines">
        {line('中文', edit('chineseName', tea.chineseName, 'Chinese name', 'text', 'Add'))}
        {line('House name', <HouseNameField key={tea.id} value={tea.givenName === tea.productName ? '' : tea.givenName} emptyLabel="Add" aria={`House name for ${tea.productName}`}
          onSave={value => { onWrite(tea.id, 'givenName', value).catch(() => {}); }} className="text-ui-14" />)}
        {line('Region', edit('originRegion', tea.originRegion, 'Region', 'text', 'Add'))}
        {line('Country', edit('originCountry', tea.originCountry, 'Country', 'text', 'Add'))}
      </div>
      <div className="stock-tea-rail-story">
        <span className="stock-switch-label">Story</span>
        <GhostTextarea key={`${tea.id}-story`} variant="bordered" ariaLabel={`Introduction for ${tea.productName}`} value={tea.description || ''} placeholder={`Your introduction to this ${ware ? 'piece' : 'tea'}…`} rows={5} onSave={value => onWrite(tea.id, 'description', value)} />
      </div>
      {source.id ? <StockTeaSource tea={tea} source={source} line={line} /> : <DevelopTea product={tea} className="stock-tea-rail-all" />}
      <Button variant="plain" type="button" className="stock-tea-rail-all" onClick={() => onAll()}>Everything else<ChevronRight size={14} aria-hidden="true" /></Button>
    </> : <>
      <div className="stock-tea-rail-acts">
        {act('Taste', <TeaCup size={15} aria-hidden="true" />, onTaste && !ware ? () => onTaste(tea) : undefined)}
        {act(ordering ? 'Close' : 'Add to order', <Receipt size={15} aria-hidden="true" />, () => setOrdering(value => !value))}
        {act('Share', <Share2 size={15} aria-hidden="true" />, onShare)}
        {tea.isPublic ? <a className="stock-tea-rail-act" href={buildPublicProductHref({ id: tea.id })} target="_blank" rel="noreferrer"><ExternalLink size={15} aria-hidden="true" /><span>Shop</span></a> : null}
      </div>

      {ordering ? <RailAddToOrder key={tea.id} tea={tea} /> : null}

      <div className="stock-tea-rail-lines">
        {line('Place', <TeaPlaceSwitch product={tea} countLine={false} write={(change: PlaceWrite) => onWrite(tea.id, change.field, change.value)} publish={async () => onAll('listed')} />)}
        {pieceWord ? line(pieceWord, <span className="stock-tea-rail-money">{edit('pieceWeightG', tea.pieceWeightG ?? null, `${pieceWord} weight`, 'number', 'Weight')}<span className="text-ui-12 text-tea-text-sec">g</span></span>) : null}
        {line('Stock', <span className="inline-flex items-center gap-1.5">{unknownAmount(tea) ? '?' : <>{amount} {unit}{piece ? <span className="text-tea-text-sec">· {pieces(Number(tea.stockGrams) || 0)}</span> : null}</>}<CountFreshness product={tea} /></span>, onRecount ? event => onRecount(tea, event.currentTarget) : undefined, [counted, keptAt].filter(Boolean).join(' · ') || undefined)}
        {line('Price', <span className="stock-tea-rail-money">$<GhostInput key={`${tea.id}-price`} value={selling == null ? '' : selling.toFixed(2)} onSave={value => onWrite(tea.id, 'fixedRetailPriceUSD', value === '' ? null : Number(value))}
          ariaLabel={`Price per ${unit} for ${tea.productName}`} type="number" align="right" placeholder="Set" className="stock-tea-rail-edit" /><span className="text-ui-12 text-tea-text-sec">/{unit}</span></span>, undefined,
          piece && selling != null && !ware ? `${fmtShopPrice(quoteGrams(selling, piece, { wholePieceGrams: piece }).totalUsd)} / ${pieceName}` : undefined)}
        {line('Cost', <span className="stock-tea-rail-money">{moneyMark(tea.costCurrency)}{edit('costAmount', tea.costAmount, 'Cost', 'number', 'Add')}</span>, undefined,
          [costEach == null ? '' : `${moneyMark(tea.costCurrency)}${money(costEach)} / ${pieceName}`,
            tea.costPerGramUSD == null ? '' : `$${fmtNum(tea.costPerGramUSD)} / ${unit}`].filter(Boolean).join(' · ') || undefined)}
        {/* Read only: changing what the cost bought moves the shop price, which stays in Everything else. */}
        {piece && paidFor != null ? line('Paid for', <span className="stock-tea-rail-money">{pieces(paidFor)}</span>, undefined, `${plain(paidFor)} g`) : null}
        {ware ? line('Kind', <span className="stock-tea-rail-money"><select aria-label={`Kind of ${tea.productName}`} value={kind} onChange={event => { onWrite(tea.id, 'teawareCategory', event.target.value).catch(() => {}); }} className="stock-tea-rail-select">
          {kind ? null : <option value="">Choose</option>}{TEAWARE_KINDS.map(option => <option key={option.id} value={option.id}>{option.one}</option>)}
          {kind && !TEAWARE_KINDS.some(option => option.id === kind) ? <option value={kind}>{teawareKindLabel(kind)}</option> : null}</select>{edit('material', tea.material, 'Material', 'text', 'Material')}</span>)
        : line('Kind', <span className="stock-tea-rail-money"><select aria-label={`Type of ${tea.productName}`} value={tea.type} onChange={event => { onWrite(tea.id, 'type', event.target.value).catch(() => {}); }} className="stock-tea-rail-select">
          {[...new Set([tea.type, ...TYPE_OPTIONS])].filter(Boolean).map(type => <option key={type} value={type}>{type}</option>)}</select>{edit('form', tea.form, 'Leaf', 'text', 'Leaf')}</span>)}
        {ware ? line('Size', <span className="stock-tea-rail-money">{edit('capacityMl', tea.capacityMl, 'Size', 'number', 'Add')}<span className="text-ui-12 text-tea-text-sec">ml</span></span>) : null}
        {line('Year', <span className="stock-tea-rail-money">{edit('year', tea.year, 'Year', 'text', 'Add')}</span>)}
        {line('Supplier', tea.vendor ? <>{tea.vendor}{supplierCode ? <span className="stock-room-code"> {supplierCode}</span> : null}</> : 'Choose', () => onAll('tea'))}
        {line('Collections', <CollectionPill productId={tea.id} />)}
      </div>
      {onRemove ? <Button variant="plain" type="button" className="stock-tea-rail-delete" onClick={() => onRemove(tea)}>Delete this {ware ? 'piece' : 'tea'}…</Button> : null}
    </>}
  </aside>;
}
