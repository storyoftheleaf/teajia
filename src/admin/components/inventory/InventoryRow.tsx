import '../../../styles/manage-rooms.css';
import { stampDay } from '../../../lib/serverStamp';
import { mediaUrl } from '../../../lib/mediaUrl';
import { ThumbImage } from '../../../components/shared/ThumbImage';
import { NotesWaitingMark } from '../../../components/tea/TeaNotes';
import { WrittenMark } from './WrittenMark';
import { CountFreshness, unknownAmount } from './CountFreshness';
import type { FormPricingChanges } from './stock/FormPricingSheet';
import { StockMobileRecord, useStockPhone } from './stock/StockMobileRecord';
import React, { useLayoutEffect, useRef } from 'react';
import { Check, Plus } from 'lucide-react';
import { GhostInput } from '../ProductEditPanel';
import type { Product } from '../../types';
import { fmtNum } from '../../../utils/formatNumber';
import { getThemeTextColor } from '../../themeUtils';
import { TYPE_OPTIONS } from './config';
import type { ColDef } from './types';
import { DRAFT_NAME_ACTION, distinctGivenName, draftDisplayNames, stripMatchingYear } from './helpers';
import { isOutOfStock } from './domain';
import { sampleAcquisitionLabel, stockHoldingLabel } from './stockHoldingLabel';
import { shippingRateUsdFor } from '../../../lib/shippingRate';
import { isSampleRow, joinItemCode, linkedEntryId, notesKeyOfRow, sampleQuote, sampleQuotePerGramUsd, splitItemCode } from './sampleRows';
import { useTeaCompassStore } from '../../../lib/teaCompassStore';
import { TeaCodeButton } from '../../../components/shared/TeaCodeButton';
import { useTeaShortCode } from '../../hooks/useTeaShortCode';
import { HouseNameField, ItemCode, QuoteField } from './phone/SampleDecide';
import { saveSampleRowQuote } from './phone/sampleDecisions';
import { isUnrecordedCurrency, moneyMark, type RateRow } from '../../../lib/currency';
import { startTeaDrag } from './stock/teaDrag';
import { isLowStock } from '../../../../shared/lowStock';

export interface InventoryRowProps {
  priceMode?: 'retail' | 'cost';
  onSavePricing: (id: string, changes: FormPricingChanges) => Promise<void>;
  onSaveField?: (id: string, field: keyof Product, value: unknown) => Promise<void>;
  onQuickTaste?: () => void;
  onQuickJournal?: () => void;
  product: Product;
  globalIdx: number;
  isSelected: boolean;
  focusedCol: number | null;
  isEditMode: boolean;
  visibleCols: readonly ColDef[];
  splitViewCols: readonly ColDef[];
  splitView: boolean;
  /** Mobile horizontal-swipe mode, pins the Product column to the left edge. */
  stickyFirstCol?: boolean;
  /** Mobile swipe table left-aligns every column (numbers included). */
  alignLeft?: boolean;
  /** Restores the exact pre-horizontal-swipe mobile row typography/content. */
  legacyMobileLayout?: boolean;
  /**
   * Units of a tea's cost currency per USD, so the freight column can show
   * the rate in dollars the way its label promises. Returns null, and is null
   * when absent, for a currency the shop has no rate for. Never 1: a caller
   * without an exchange table cannot convert anything, and pretending the rate
   * is 1 prints a yuan figure under a dollar heading.
   */
  costRateToUsd?: (product: Product) => number | null;
  sampleQuoteRates?: readonly RateRow[];
  /** The shop's freight rate in USD/kg, for teas that have not entered one. */
  shopFreightPerKgUsd: number | null;
  rowHeight: number;
  isPanelOpen: boolean;
  /** What an unfinished tea still needs ("needs a cost"), shown beside its name. */
  needLabel?: string;
  /** A few quiet words under the name ("sample here", "on the way, 1,400 g"). */
  mark?: string;
  /** A list with columns of its own (On the way) draws those cells; undefined leaves the column to the row. */
  ownCell?: (colKey: string, product: Product) => { content: React.ReactNode; number?: boolean } | undefined;
  /** The small square before the name: the tea's photo, or a tap to add one. */
  onQuickPhoto?: (product: Product) => void;
  /** Grouped by supplier: the row can be dragged onto another supplier, and
   *  its code shows only T12 under the supplier's V1. */
  inSupplier?: boolean;
  isDropdownOpen: boolean;
  onRowClick: (productId: string, globalIdx: number, e: React.MouseEvent) => void;
  onLongPressSelect: (productId: string, globalIdx: number) => void;
  /** Mobile long-press (touch only) opens the quick-edit sheet for this product. */
  onLongPressQuickEdit: (productId: string, globalIdx: number) => void;
  onProductUpdate: (id: string, field: keyof Product, value: any) => void | Promise<void>;
  onSelectionAwareUpdate: (product: Product, field: keyof Product, value: any) => void;
  onOpenPanel: (product: Product) => void;
  onToggleDropdown: (productId: string | null) => void;
  onStockHistory: (id: string, name: string) => void;
  onStockMovement: (product: Product, trigger: HTMLElement) => void;
  onRestock: (product: Product) => void;
  onDeleteRequest: (product: Product) => void;
  showToast: (msg: string, type: string, opts?: any) => void;
  onOpenSource: (product: Product) => void;
  /** A sample row whose sampling is folded out beneath it. */
  sampleOpen?: boolean;
  draftIdentity?: boolean;
  canEditDraftName?: boolean;
}

// Canonical inventory row, see DesignSystemShowcase § Inventory list (INV_ROWS).
// Serif numerics for year/grams/price, dot+label for type, gold-tinted active row.
// The spreadsheet row selects and uses the shared action rail. Phone cards
// keep photo, tasting and direct field editing beside the tea.
function InventoryRowBase(props: InventoryRowProps) {
  const stockPhone = useStockPhone();
  const {
    product, globalIdx, isSelected, focusedCol, isEditMode, visibleCols, splitViewCols,
    splitView, stickyFirstCol, alignLeft, legacyMobileLayout, costRateToUsd, shopFreightPerKgUsd, rowHeight, isPanelOpen, isDropdownOpen, needLabel, onQuickPhoto, inSupplier,
    onRowClick, onLongPressSelect, onLongPressQuickEdit, onProductUpdate, onSelectionAwareUpdate,
    onOpenPanel, onToggleDropdown, onStockHistory, onStockMovement, onRestock, onDeleteRequest, showToast, onOpenSource, sampleOpen,
  } = props;
  const saveField = props.onSaveField || onProductUpdate;
  void onLongPressSelect; // retained in the prop type; long-press now routes to quick-edit

  const globalIdxRef = useRef(globalIdx);
  useLayoutEffect(() => { globalIdxRef.current = globalIdx; }, [globalIdx]);

  const lpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lpFired = useRef(false);

  const cellId = (colIdx: number) => `cell-${globalIdx}-${colIdx}`;
  const ghostId = (colIdx: number) => `ghost-${globalIdx}-${colIdx}`;

  // Tone tokens: the PRODUCT NAME stays one calm color (text, or text-sec when
  // sold/archived) so the Product column reads consistently. The low-stock signal
  // is confined to the STOCK NUMBER alone (`stockTone`) so it informs without
  // shouting; every other numeric column stays neutral. This keeps the list calm
  // and reserves the loudest treatment for the SELECTED row, not a warning.
  const isOut = isOutOfStock(product);
  // The low-stock threshold is in grams, so it has no meaning for teaware's units.
  const isLow = !isOut && product.type !== 'Teaware' && isLowStock(product);
  const isSold = product.status === 'Archived' || isOut;
  const nameTone = isSold ? 'text-tea-text-sec' : 'text-tea-text';
  // Non-stock numbers (retail, cost) never carry the low-stock tint, low stock
  // has nothing to do with price, so tinting it there was pure noise.
  const numTone = isSold ? 'text-tea-text-dim' : 'text-tea-text';
  // The stock quantity and its Low label share a quiet warning tone. `tea-gold-lt`
  // is a softer bronze than the old `tea-readgold`, so the warning reads as a
  // quiet flag rather than the brightest thing in the row.
  const stockTone = isLow ? 'text-tea-gold-lt' : isSold ? 'text-tea-text-dim' : 'text-tea-text';

  // The Year column already shows the vintage, so a trailing year baked into the
  // name ("Aged Liu Bao 1960") is redundant. Strip it for display ONLY when it
  // matches product.year, never touch a trailing number that isn't the vintage.
  const sampling = isSampleRow(product);
  const sampleEntry = useTeaCompassStore((st) => {
    if (!sampling) return null;
    const id = linkedEntryId(product, st.entries);
    return id ? st.entries.find((e) => e.id === id) ?? null : null;
  });
  const quality = sampleEntry?.tasting?.quality;
  const likedScore = typeof quality === 'number' ? quality : ((product as Product & { sampleScore?: number | null }).sampleScore ?? null);
  const quote = sampling ? sampleQuote(product, sampleEntry) : null;
  const saveQuote = (field: 'amount' | 'grams', text: string) => {
    const entryId = sampleEntry?.id ?? linkedEntryId(product, useTeaCompassStore.getState().entries);
    void saveSampleRowQuote(product.id, entryId, field, text, onProductUpdate)
      .catch(e => showToast(e instanceof Error ? e.message : 'Could not save the quote.', 'error'));
  };
  // The item code ("LKY-PE1") is Adrian's identifier, shown small beside the
  // name and kept when the name is edited, never as the start of the name.
  const coded = splitItemCode(product.productName);
  // The tea's code (V1T12) by its name; tapping it opens the tea (Adrian, 2026-11-28).
  const teaCode = useTeaShortCode(product);
  const displayName = stripMatchingYear(coded.name, product.year);
  const holdingLabel = stockHoldingLabel(product);
  const { draftIdentity = false, canEditDraftName = false } = props;
  const draftNames = draftIdentity ? draftDisplayNames(coded.name, product.givenName, product.year) : null;
  const yearHasColumn = (splitView ? splitViewCols : visibleCols).some(column => column.key === 'year');
  // A laptop table gives the photo its own column after the name (Adrian, 2026-12-18).
  const photoColumn = (splitView ? splitViewCols : visibleCols).some(column => column.key === 'photo');
  const photoButton = onQuickPhoto && !isEditMode ? <button type="button" data-testid="row-photo"
                    onClick={(event) => { event.stopPropagation(); onQuickPhoto(product); }}
                    aria-label={product.imageUrl ? `Photos of ${displayName}` : `Add a photo of ${displayName}`}
                    title={product.imageUrl ? 'Photos' : 'Add a photo'}
                    data-glide="photo" className="stock-row-photo group tap-target shrink-0 justify-center">
                    <span className={`inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-md border border-tea-border ${product.imageUrl ? 'group-hover:border-tea-gold' : 'border-dashed text-tea-text-dim group-hover:text-tea-gold'}`}>
                      {product.imageUrl ? <ThumbImage src={product.imageUrl} size={48} className="h-full w-full object-cover" /> : <Plus size={12} aria-hidden="true" />}
                    </span>
                  </button> : null;
  // On the mobile swipe table numbers left-align (under their header) instead of
  // flush-right. These helpers swap the alignment classes / GhostInput align so
  // every numeric cell follows the same flag without per-cell branching.
  const numCellAlign = alignLeft ? 'text-left' : 'text-right';
  const numInputAlign: 'left' | 'right' = alignLeft ? 'left' : 'right';

  const renderCell = (colKey: string, colIndex: number, columnLabel?: string) => {
    const sampleQuotes = sampling && (columnLabel === 'Quote' || columnLabel === 'Cost/g');
    const fr = focusedCol === colIndex ? 'ring-1 ring-tea-gold/50 rounded' : '';
    const own = props.ownCell?.(colKey, product);
    if (own !== undefined) return <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 text-tea-text-sec align-middle overflow-hidden ${own.number ? `num ${numCellAlign}` : ''} ${fr}`}>{own.content}</td>;
    switch (colKey) {
      case 'productName': {
        // On mobile the name column is pinned while the rest of the row swipes
        // under it, so the cell needs an opaque background matching the row state
        // (selected/panel get a solid gold-tinted mix of the page bg; plain rows
        // the page bg) plus a right-edge shadow that signals "more →". The name
        // itself is dialled back from the bold/large desktop treatment to a
        // calmer weight so the pinned column stops shouting.
        // Unified name treatment: the calmer 15px weight is used on BOTH phone
        // and desktop (alignLeft is set in both) so the two surfaces read the
        // same. The old larger 17px desktop name only applies to legacy non-
        // unified layouts (none currently, but kept as the fallback).
        const nameWeightCls = legacyMobileLayout
          ? 'font-display text-ui-17 leading-tight truncate font-medium'
          : (stickyFirstCol || alignLeft)
          ? 'font-display text-ui-15 leading-tight truncate font-normal'
          : 'font-display text-ui-17 leading-tight truncate font-medium';
        // The pinned column sits ON TOP of the card surface as the rest of the
        // row swipes beneath it, so its opaque background must MATCH the card
        // (tea-surface), using tea-bg here made the Product column read as a
        // lighter slab against a darker data band, the over-separated look we're
        // removing. Selected/panel rows still get a gold-tinted surface mix.
        const stickyNameBg = isPanelOpen
          ? 'color-mix(in srgb, var(--tea-gold) 16%, var(--tea-surface))'
          : isSelected
            ? 'color-mix(in srgb, var(--tea-gold) 18%, var(--tea-surface))'
            : 'var(--tea-surface)';
        // No divider and no shadow between the pinned column and the swipe area.
        // The matching surface background is enough; any line or gradient read as
        // an unwanted hard separation.
        const stickyNameCls = stickyFirstCol
          ? 'sticky left-0 z-[1]'
          : '';
        // Subtitle slot is always rendered (with &nbsp; fallback) so every row
        // has the same height regardless of whether a givenName/form is present.
        const houseName = distinctGivenName(coded.name, product.givenName, product.year);
        const subtitle = draftNames ? (
          <span className="flex min-w-0 items-baseline gap-1.5">
            {!yearHasColumn && product.year && <span data-stock-inline-year className="num opacity-80">{product.year}</span>}
            {canEditDraftName ? <HouseNameField value={draftNames.chosen} emptyLabel={DRAFT_NAME_ACTION}
              aria={`${draftNames.chosen ? 'Edit chosen name' : DRAFT_NAME_ACTION} (${draftNames.primary})`}
              onSave={value => onProductUpdate(product.id, 'givenName', value)} className="text-ui-11" />
              : draftNames.chosen && <span className="truncate" title={draftNames.chosen}>{draftNames.chosen}</span>}
            <ItemCode code={coded.code} />
          </span>
        ) : legacyMobileLayout
          ? product.givenName
            ? <>{product.givenName}{product.form && <span className="ml-1 opacity-70">· {product.form}</span>}</>
            : product.form || ' '
          : <span className="flex items-baseline gap-1.5 min-w-0">
              {!yearHasColumn && product.year && <span data-stock-inline-year className="num opacity-80">{product.year}</span>}
              {houseName && <HouseNameField value={houseName} aria={`House name for ${displayName}`} onSave={(val) => onProductUpdate(product.id, 'givenName', val)} className="text-ui-11" />}
              <ItemCode code={coded.code} />
              {props.mark && <span data-testid="row-mark" className="min-w-0 truncate text-tea-text-sec">{props.mark}</span>}
              {/* The tea's code trails its other name; the name above stands on its own (Adrian, 2026-12-18). */}
              {teaCode && <TeaCodeButton code={teaCode} short={inSupplier} name={displayName} onOpen={() => onOpenPanel(product)} className="stock-row-code" />}
              {likedScore != null && <span aria-label={`Liked ${likedScore} of 10`} className="shrink-0 num text-tea-gold-lt">{likedScore}/10</span>}
              {/* No house name yet: the place to type one shows only while the row is pointed at, so no row reads "Unnamed". */}
              {!houseName && <span className="stock-row-name-empty"><HouseNameField value="" emptyLabel="add a name" aria={`House name for ${displayName}`} onSave={(val) => onProductUpdate(product.id, 'givenName', val)} className="text-ui-11" /></span>}
            </span>;
        return (
          <td
            key={colKey}
            id={cellId(colIndex)}
            className={`px-3 pt-[3px] pb-[5px] align-middle overflow-hidden ${stickyNameCls} ${fr}`}
            style={stickyFirstCol ? { backgroundColor: stickyNameBg } : undefined}
          >
            <div className="stock-row-name flex min-w-0 items-center gap-3">
            {/* Where the table has no Photo column (phones, editing), a teeny square sits before the names. */}
            {!photoColumn && photoButton}
            <div data-glide="name" className="stock-row-lines flex min-w-0 flex-col justify-center">
              {isEditMode ? (
                <div className="flex min-w-0 items-center gap-1">
                  <GhostInput value={displayName} onSave={(val) => saveField(product.id, 'productName', joinItemCode(coded.code, val))} className={`min-w-0 flex-1 ${nameWeightCls} ${nameTone}`} ariaLabel="Product name" />
                  <label className="tap-target inline-flex shrink-0 items-center gap-0.5 text-ui-9 uppercase tracking-[0.06em] text-tea-text-sec hover:text-tea-text" aria-label={`Change type for ${displayName}`}>
                    <Plus size={9} aria-hidden="true" />
                    <select
                      data-testid="inline-type-selector"
                      value=""
                      onChange={(event) => {
                        if (event.target.value) onProductUpdate(product.id, 'type', event.target.value);
                      }}
                      onClick={(event) => event.stopPropagation()}
                      className="w-8 appearance-none bg-transparent text-ui-9 uppercase text-tea-text-sec outline-none cursor-pointer"
                      aria-label={`Change type for ${displayName}`}
                    >
                      <option value="">Type</option>
                      {TYPE_OPTIONS.map((type) => <option key={type} value={type} className="bg-tea-surface text-tea-text">{type}</option>)}
                    </select>
                  </label>
                </div>
              ) : (
                <span className="flex min-w-0 items-baseline">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenPanel(product);
                    }}
                    aria-label={`Open ${displayName} editor`}
                    className={`${nameWeightCls} ${nameTone} self-start w-fit max-w-full text-left hover:text-tea-gold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/50 transition-colors`}
                  >
                    {draftNames?.primary ?? displayName}
                  </button>
                  {/* The name, then the mark that its writing is done (Adrian, 2026-12-17: no dates on this page). */}
                  <span className="ml-1.5 inline-flex shrink-0 items-center text-ui-11"><WrittenMark product={product} /><NotesWaitingMark teaId={notesKeyOfRow(product.id)} /></span>
                </span>
              )}
              <span className="font-sans text-ui-11 text-tea-text-dim mt-0 leading-tight truncate block" style={{ letterSpacing: '0.02em' }}>
                {needLabel && !props.ownCell ? <span className="flex min-w-0 items-baseline gap-1.5"><span data-testid="row-need" className="shrink-0 text-tea-gold">{needLabel} ·</span>{subtitle}</span> : subtitle}
              </span>
              {holdingLabel && !props.ownCell && <span className="text-ui-11 text-tea-text-sec leading-tight">{[holdingLabel, sampleAcquisitionLabel(product)].filter(Boolean).join(' · ')}</span>}
            </div>
            </div>
          </td>
        );
      }
      case 'photo': return (
        <td key={colKey} id={cellId(colIndex)} className={`px-1 py-0 align-middle ${fr}`}>{photoButton}</td>
      );
      case 'type': {
        const typeColor = getThemeTextColor(product.type);
        return (
          <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 text-tea-text-sec align-middle overflow-hidden ${fr}`}>
            {isEditMode ? (
              <span className="font-bold truncate block" style={{ color: typeColor }}>{product.type}</span>
            ) : (
              // The type is carried by the word itself, tinted + bold in the
              // type's colour, the separate colour dot was redundant ink.
              <span className="font-bold truncate block" style={{ color: typeColor }}>{product.type}</span>
            )}
          </td>
        );
      }
      case 'year': return (
        <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 align-middle num overflow-hidden ${fr} ${isSold ? 'text-tea-text-dim' : 'text-tea-text-sec'}`}>
          {isEditMode
            ? <GhostInput id={ghostId(colIndex)} ariaLabel="Year" value={product.year ?? ''} onSave={(val) => saveField(product.id, 'year', val)} type="text" placeholder="YYYY or decade" className="num text-ui-13 text-tea-text-sec" />
            : <span>{product.year || '—'}</span>}
        </td>
      );
      case 'form': return (
        <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 text-tea-text-sec align-middle overflow-hidden ${fr}`}>
          {isEditMode
            ? <GhostInput id={ghostId(colIndex)} ariaLabel="Leaf form" value={product.form || ''} onSave={(val) => saveField(product.id, 'form', val)} className="font-sans text-ui-13 text-tea-text-sec truncate" />
            : <span className="truncate block">{(product.form as string | undefined) === 'Loose Leaf' ? 'Loose' : product.form || ''}</span>}
        </td>
      );
      case 'originRegion': return (
        <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 text-tea-text-sec align-middle overflow-hidden ${fr}`}>
          {isEditMode
            ? <GhostInput id={ghostId(colIndex)} ariaLabel="Origin region" value={product.originRegion} onSave={(val) => saveField(product.id, 'originRegion', val)} className="font-sans text-ui-13 text-tea-text-sec truncate" />
            : <span className="truncate block">{product.originRegion}</span>}
        </td>
      );
      case 'stockGrams': {
        if (sampleQuotes) {
          // A sample's stock does not matter; its quote does: how much, for how
          // many grams, in the money it was quoted in. Both figures are typed here.
          const q = quote;
          if (!q) return <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 ${numCellAlign} text-tea-text-sec`}><span aria-label="Supplier quote unavailable">—</span></td>;
          return (
            <td key={colKey} id={cellId(colIndex)} className={`!px-1 py-1 text-ui-13 ${numCellAlign} num align-middle overflow-hidden ${fr}`}>
              <span className="flex flex-col leading-tight">
                <span className="flex items-baseline gap-0.5 text-tea-text">
                  {!isUnrecordedCurrency(q.currency) && <span className="text-tea-text-sec">{moneyMark(q.currency)}</span>}
                  <QuoteField small value={q.amount} aria={`Quote for ${displayName}`} display={q.amount == null ? <span className="text-tea-text-dim">add</span> : q.amount.toLocaleString()} onSave={(t) => saveQuote('amount', t)} />
                </span>
                <span className="flex flex-wrap items-baseline gap-x-0.5 text-ui-11 text-tea-text-dim">
                  <span>per</span>
                  <QuoteField small value={q.grams} aria={`Grams the quote is for, ${displayName}`} display={q.grams == null ? <span>add</span> : <span className="text-ui-11 text-tea-text-sec">{q.grams.toLocaleString()} g</span>} onSave={(t) => saveQuote('grams', t)} />
                </span>
              </span>
            </td>
          );
        }
        return (
          <td key={colKey} id={cellId(colIndex)} style={{ paddingTop: 0, paddingBottom: 0 }} className={`px-2 py-0 text-ui-13 ${numCellAlign} num align-middle overflow-hidden ${fr} ${stockTone}`}>
            {/* Stock is the gram quantity, editable inline, type a new value
                directly in the cell. The history clock and recount-flag icons
                were removed: stock history opens from the column-header link,
                and the recount flag lives in the side action bar / edit panel.
                The number now gets the full column width so it never clips. */}
            <button
              type="button"
              aria-label={`Change stock for ${product.productName || product.givenName}${isLow ? ", low stock" : ""}`}
              onClick={(event) => { event.stopPropagation(); onStockMovement(product, event.currentTarget); }}
              className={`tap-target flex-col justify-center w-full max-w-full ${alignLeft ? 'items-start' : 'items-end'} ${numCellAlign} num text-ui-13 hover:text-tea-gold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/50 transition-colors ${stockTone}`}
            >
              {/* How current the count is sits beside the number it is about (Adrian, 2026-12-17). */}
              <span className="inline-flex items-center gap-1.5">{/* Nothing counted yet is unknown, not zero (Adrian, 2026-12-20: "don't put zero grams, just question mark"). */}{unknownAmount(product) ? '?' : isOut ? 0 : Number(Number(product.stockGrams).toFixed(2))}<CountFreshness product={product} /></span>
            </button>
          </td>
        );
      }
      case 'costAmount': return (
        <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 ${numCellAlign} num align-middle overflow-hidden ${fr} ${numTone}`}>
          {isEditMode
            ? <GhostInput id={ghostId(colIndex)} ariaLabel="Cost amount" value={product.costAmount ?? ''} onSave={(val) => saveField(product.id, 'costAmount', val)} type="number" align={numInputAlign} className={`num text-ui-13 ${numTone}`} />
            : <span>{product.costAmount == null ? 'Cost needed' : product.costAmount.toLocaleString()}</span>}
        </td>
      );
      case 'costPerGramUSD': return (
        <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 ${numCellAlign} num align-middle overflow-hidden ${fr} ${numTone}`}>
          <span>{product.costPerGramUSD !== null ? fmtNum(product.costPerGramUSD) : '—'}</span>
        </td>
      );
      /* Freight, shown in USD per kilo like the label says. A tea with
         nothing recorded shows the shop rate rather than a dash, because that
         is what it is actually being charged; the dash would say "free", which
         is the reading that cost real money.

         A pinned rate carries a dot. Sorting the column finds the odd numbers,
         but it cannot find a tea pinned to the same figure the shop happens to
         charge today, and that tea stops following the shop the next time the
         rate is renegotiated. The dot is the only thing in the list that
         separates a rate this tea owns from one it is borrowing, and the title
         says it in words so it is not carried by a mark alone. */
      case 'shippingRatePerKg': {
        /* Null when this tea owns a rate and the shop has no rate for the
           currency it is quoted in. There is no dollar figure to print, so the
           cell prints a dash and the title says why, rather than showing the
           yuan number under a dollar heading. */
        const shipUsd = shippingRateUsdFor(product.shippingRatePerKg, costRateToUsd?.(product) ?? null, shopFreightPerKgUsd);
        const pinned = product.type !== 'Teaware' && product.shippingRatePerKg != null;
        return (
          <td
            key={colKey}
            id={cellId(colIndex)}
            title={product.type === 'Teaware'
              ? 'Teaware ships inside its per-piece price'
              : shipUsd === null
                ? pinned
                  ? `Pinned to this tea in ${product.costCurrency}, and the shop has no rate for that, so it cannot be shown in dollars.`
                  : 'Following the shop rate; its exchange rate is unavailable, so it cannot be shown in dollars.'
                : pinned
                  ? 'Pinned to this tea. Clear it on the tea page to follow its service or the shop default.'
                  : 'Following the shop rate'}
            className={`px-3 py-1 text-ui-13 ${numCellAlign} num align-middle overflow-hidden ${fr} ${numTone}`}
          >
            <span>{product.type === 'Teaware' || shipUsd === null ? '—' : fmtNum(shipUsd)}</span>
            {pinned && <span aria-hidden className="ml-1 text-tea-gold">•</span>}
            {pinned && <span className="sr-only"> (pinned to this tea)</span>}
          </td>
        );
      }
      case 'pricePerGramUSD': {
        // A sample has no shelf price yet; what matters is what a gram costs.
        const quotedPerGram = sampleQuotes ? sampleQuotePerGramUsd(quote, props.sampleQuoteRates) : null;
        if (sampling) return (
          <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 ${numCellAlign} num align-middle overflow-hidden ${fr} text-tea-text-sec`}>
            {quotedPerGram != null ? fmtNum(quotedPerGram) : <span aria-label={sampleQuotes ? 'Quote per gram unavailable' : 'Private sample, no retail price'}>—</span>}
          </td>
        );
        const sellingPrice = product.fixedRetailPriceUSD ?? product.pricePerGramUSD;
        // Price-override marker: a soft bronze, not the brightest tone, the
        // selected row is what should stand out, not a per-row price flag.
        const overrideTone = product.fixedRetailPriceUSD != null && !isSold ? 'text-tea-gold-lt' : numTone;
        return (
          <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 ${numCellAlign} num align-middle overflow-hidden ${fr} ${overrideTone}`}>
            {isEditMode
              ? <GhostInput id={ghostId(colIndex)} ariaLabel="Retail price per gram (USD)" value={sellingPrice?.toFixed(2) ?? ''} onSave={(val) => saveField(product.id, 'fixedRetailPriceUSD', val ? Number(val) : null)} type="number" align={numInputAlign} className={`num text-ui-13 ${overrideTone}`} />
              : <span title={product.fixedRetailPriceUSD != null ? 'Price set by hand' : undefined}>{sellingPrice != null ? fmtNum(sellingPrice) : '—'}</span>}
          </td>
        );
      }
      case 'material': return (
        <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 text-tea-text-sec align-middle overflow-hidden ${fr}`}>
          {isEditMode
            ? <GhostInput id={ghostId(colIndex)} ariaLabel="Material" value={product.material || ''} onSave={(val) => saveField(product.id, 'material', val)} className="font-sans text-ui-13 text-tea-text-sec truncate" />
            : <span className="truncate block">{product.material || '—'}</span>}
        </td>
      );
      case 'teawareCategory': return (
        <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 text-tea-text-sec align-middle overflow-hidden ${fr}`}>
          {isEditMode
            ? <GhostInput id={ghostId(colIndex)} ariaLabel="Teaware category" value={product.teawareCategory || ''} onSave={(val) => saveField(product.id, 'teawareCategory', val)} className="font-sans text-ui-13 text-tea-text-sec truncate" />
            : <span className="capitalize truncate block">{product.teawareCategory || '—'}</span>}
        </td>
      );
      case 'capacityMl': return (
        <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 text-ui-13 ${numCellAlign} num align-middle overflow-hidden ${fr} ${numTone}`}>
          {isEditMode
            ? <GhostInput id={ghostId(colIndex)} ariaLabel="Capacity (ml)" value={product.capacityMl || ''} onSave={(val) => saveField(product.id, 'capacityMl', val)} type="number" align={numInputAlign} className={`num text-ui-13 ${numTone}`} />
            : <span>{product.capacityMl ? `${product.capacityMl}ml` : '—'}</span>}
        </td>
      );
      case 'quantityUnits': return (
        <td key={colKey} id={cellId(colIndex)} style={{ paddingTop: 0, paddingBottom: 0 }} className={`px-2 py-0 text-ui-13 ${numCellAlign} num align-middle overflow-hidden ${fr} ${numTone}`}>
          <button type="button" aria-label={`Change stock for ${product.productName || product.givenName}`} onClick={(event) => { event.stopPropagation(); onStockMovement(product, event.currentTarget); }} className={`tap-target w-full max-w-full ${alignLeft ? 'justify-start' : 'justify-end'} ${numCellAlign} num text-ui-13 hover:text-tea-gold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/50 transition-colors ${numTone}`}>
            {product.quantityUnits ?? 0}
          </button>
        </td>
      );
      case 'verified': {
        const isVerified = !!product.stockVerifiedAt;
        return (
          <td key={colKey} id={cellId(colIndex)} className={`px-3 py-1 align-middle text-center ${fr}`}>
            <button
              onClick={(e) => {
                e.stopPropagation();
                const name = product.givenName || product.productName;
                if (!isVerified) {
                  onProductUpdate(product.id, 'stockVerifiedAt', new Date().toISOString());
                  showToast(`${name} verified`, 'success', {
                    duration: 5000,
                    action: { label: 'Undo', onClick: () => onProductUpdate(product.id, 'stockVerifiedAt', null) },
                  });
                } else {
                  onProductUpdate(product.id, 'stockVerifiedAt', null);
                }
              }}
              title={isVerified ? `Verified ${stampDay(product.stockVerifiedAt)}` : 'Mark as verified'}
              aria-label={isVerified ? `Clear verification for ${product.productName}` : `Mark ${product.productName} as verified`}
              className="group/verified"
            >
              <span className={`inline-flex items-center justify-center w-5 h-5 rounded transition-colors ${isVerified ? 'bg-tea-surface text-tea-text group-hover/verified:bg-tea-elevated group-hover/verified:text-tea-text-sec' : 'bg-tea-surface text-tea-border group-hover/verified:text-tea-text-sec group-hover/verified:bg-tea-bg'}`}>
                {isVerified ? <Check size={12} strokeWidth={3} /> : <span className="w-3 h-3 rounded-md border border-current" />}
              </span>
            </button>
          </td>
        );
      }
      case 'vendor': return (
        <td key={colKey} style={{ paddingTop: 0, paddingBottom: 0 }} className="px-3 py-0 text-ui-13 align-middle overflow-hidden">
          {product.vendor
            ? <button
                type="button"
                onClick={(event) => { event.stopPropagation(); onOpenSource(product); }}
                aria-label={`Open supplier ${product.vendor}`}
                className="tap-target w-full max-w-full justify-start text-left text-tea-text-sec hover:text-tea-gold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/50 transition-colors truncate"
              >
                <span className="truncate">{product.vendor}</span>
              </button>
            : <span className="text-tea-text-dim">—</span>}
        </td>
      );
      default: return <td key={colKey} className="px-3 py-1 align-middle text-ui-13 text-tea-text-sec">—</td>;
    }
  };

  // Canonical active-row signature: gold-tinted bg + gold outline (selection or panel open).
  // Every non-active row reads as ONE flat color, no per-row background tints and no
  // whole-row opacity fades (they made the table look like a patchwork of browns).
  // Hidden-from-shop state is carried by the EyeOff icon, not by fading the row.
  const trCls = [
    // An open sample and its fold-out read as one: no line between them, one shade.
    `${sampleOpen ? 'bg-tea-surface' : 'border-b border-tea-border last:border-b-0'} group cursor-pointer select-none transition-colors`,
    isPanelOpen
      ? 'bg-tea-gold/16 outline outline-2 -outline-offset-1 outline-tea-gold/70 shadow-[inset_3px_0_0_0_var(--tea-gold)]'
      : isSelected
        ? 'bg-tea-gold/[0.18] outline outline-2 -outline-offset-1 outline-tea-gold/80 shadow-[inset_3px_0_0_0_var(--tea-gold)]'
        : 'hover:bg-tea-accent-sub',
  ].join(' ');

  return (
    <tr
      data-product-id={product.id}
      data-sample={sampling || undefined}
      draggable={inSupplier && !isEditMode ? true : undefined}
      onDragStart={inSupplier && !isEditMode ? event => startTeaDrag(event, product.id) : undefined}
      className={trCls}
      style={{ height: rowHeight }}
      tabIndex={isEditMode ? -1 : 0}
      aria-selected={isSelected}
      onPointerDown={() => {
        // Pointer events fire for touch, mouse, AND trackpad, so press-and-hold
        // opens the quick-edit sheet whether on a phone or a desktop browser at
        // mobile width. (Touch-only listeners never fired for mouse testing.)
        lpFired.current = false;
        if (lpTimer.current) clearTimeout(lpTimer.current);
        lpTimer.current = setTimeout(() => {
          lpFired.current = true;
          onLongPressQuickEdit(product.id, globalIdxRef.current);
        }, 500);
      }}
      onPointerMove={() => { if (lpTimer.current) { clearTimeout(lpTimer.current); lpTimer.current = null; } }}
      onPointerUp={() => { if (lpTimer.current) { clearTimeout(lpTimer.current); lpTimer.current = null; } }}
      onPointerCancel={() => { if (lpTimer.current) { clearTimeout(lpTimer.current); lpTimer.current = null; } lpFired.current = false; }}
      onClick={(e) => {
        if (lpFired.current) { lpFired.current = false; return; }
        onRowClick(product.id, globalIdxRef.current, e);
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        onRowClick(product.id, globalIdxRef.current, e as unknown as React.MouseEvent);
      }}
    >
      {/* Phone cards keep direct actions; spreadsheet rows use the shared rail. */}
      {stockPhone ? <td className="stock-mobile-cell" colSpan={(splitView ? splitViewCols : visibleCols).length}>
        <StockMobileRecord teaCode={teaCode} onOpenTea={() => onOpenPanel(product)} onOpen={event => onRowClick(product.id, globalIdxRef.current, event)} lowStock={isLow} onDelete={() => onDeleteRequest(product)} onStockChange={trigger => onStockMovement(product, trigger)} product={product} name={displayName} index={globalIdx} editing={isEditMode} draftIdentity={draftIdentity} canEditDraftName={canEditDraftName}
          onEdit={() => onOpenPanel(product)}
          onSavePricing={changes => props.onSavePricing(product.id, changes)}
          onSaveChange={async (field, value) => { await (props.onSaveField ? props.onSaveField(product.id, field, value) : onProductUpdate(product.id, field, value)); }}
          onTaste={() => props.onQuickTaste?.()} onJournal={() => props.onQuickJournal?.()}
          onHistory={() => onStockHistory(product.id, product.productName)}
          freightUsd={product.type === 'Teaware' ? 0 : shippingRateUsdFor(product.shippingRatePerKg, costRateToUsd?.(product) ?? null, shopFreightPerKgUsd)}
          onUpdate={value => onProductUpdate(product.id, 'productName', value)}
          fields={['type', product.type === 'Teaware' ? 'quantityUnits' : 'stockGrams', props.priceMode === 'cost' ? 'costPerGramUSD' : 'pricePerGramUSD'].map((key, colIdx) => {
            const cell = renderCell(key, colIdx) as React.ReactElement<any>;
            return { key, label: key, content: cell.props.children, className: cell.props.className };
          })} />
      </td> : (splitView ? splitViewCols : visibleCols).map((col, colIdx) => React.cloneElement(renderCell(col.key, colIdx, col.label), { 'data-stock-column': col.key }))}
    </tr>
  );
}

export const InventoryRow = React.memo(InventoryRowBase, (prev, next) =>
  prev.product === next.product &&
  prev.priceMode === next.priceMode &&
  prev.draftIdentity === next.draftIdentity &&
  prev.canEditDraftName === next.canEditDraftName &&
  prev.globalIdx === next.globalIdx &&
  prev.isSelected === next.isSelected &&
  prev.focusedCol === next.focusedCol &&
  prev.isEditMode === next.isEditMode &&
  prev.visibleCols === next.visibleCols &&
  prev.splitViewCols === next.splitViewCols &&
  prev.splitView === next.splitView &&
  prev.stickyFirstCol === next.stickyFirstCol &&
  prev.legacyMobileLayout === next.legacyMobileLayout &&
  prev.alignLeft === next.alignLeft &&
  prev.costRateToUsd === next.costRateToUsd &&
  prev.shopFreightPerKgUsd === next.shopFreightPerKgUsd &&
  prev.rowHeight === next.rowHeight &&
  prev.isPanelOpen === next.isPanelOpen &&
  prev.isDropdownOpen === next.isDropdownOpen &&
  prev.needLabel === next.needLabel &&
  prev.mark === next.mark &&
  prev.ownCell === next.ownCell &&
  !!prev.onQuickPhoto === !!next.onQuickPhoto && prev.inSupplier === next.inSupplier
);
