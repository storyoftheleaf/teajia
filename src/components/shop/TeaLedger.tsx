import { Button } from '../shared/Button';
import { Fragment, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Leaf } from 'lucide-react';
import { Icons } from '../Icons';
import { teaStyleWord } from '../../../shared/teaStyle';
import { TeaSaveTile, type TeaPhotoLook } from './TeaSaveTile';
import { shopLeafPhoto } from '../../lib/photoPlaces';
import { mediaUrl } from '../../lib/mediaUrl';
import { TEA_TYPE_HAN } from '../../lib/teaTypeHan';
import { smallShopPhoto } from '../../lib/smallShopPhoto';
import { getTeaLedgerTones } from '../../designTokens';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { formatPersonalTeaMoney } from '../../lib/personalTeaMoney';
import { sellUnitOf, wholePieceOf } from '../../lib/teaPricing';
import { piecePortions, pieceWeightWords } from '../../lib/oldPressedTea';
import { TeaWeighControl, type WeighOption } from './TeaWeighControl';
import { useTheme } from '../../context/ThemeContext';
import type { InventoryItem, SellerPack } from '../../types';
import { packNear } from '../../lib/sellerShop';

const SHOP_RECOMMENDATIONS = new Set([
  '186380ba-6839-448f-baaf-2b84ef7e5556', // Mahei Gushu Red
  '2ec4bcf5-1773-453c-b710-5b859203cb4e', // Aged Liu Bao Tea
  'dddd11d2-7357-4d91-86e8-52a99bb47c51', // Naka Gushu
  'e949b585-5f07-411b-82fb-7da7355edc77', // Yiwu Raw Puerh
]);

export interface TeaLedgerGroup {
  type: string;
  items: InventoryItem[];
  /** The one word the jump row says, where the heading is longer; '' leaves the group out of it. */
  short?: string;
}

interface TeaLedgerProps {
  groups: TeaLedgerGroup[];
  activeType: string;
  specialFilter: string;
  tastingCounts: ReadonlyMap<string, number>;
  priceWeight: number;
  formatPrice: (price: number, pack?: SellerPack) => string;
  favoriteIds: ReadonlySet<string>;
  showShopRecommendations?: boolean;
  onToggleFavorite?: (itemId: string, event: MouseEvent) => void;
  preview?: boolean;
  onOpenProduct: (item: InventoryItem) => void;
  onChooseAmount?: (item: InventoryItem) => void;
  onAddToCart?: (item: InventoryItem, grams: number, totalUsd: number) => void;
  /** A collection link's own amounts and prices for a tea; the shop's when absent. */
  weighOptionsFor?: (item: InventoryItem) => WeighOption[] | undefined;
  /** "You bought 150g" on a tea the signed-in person has bought. */
  boughtFor?: (item: InventoryItem) => string | null;
  /** Puts the teacup under each price; the caller opens the tasting. */
  onTaste?: (item: InventoryItem) => void;
  /**
   * Multiple packs can have distinct row keys but share a shop product.
   * A line sold by name alone has no product, so it has no Keep or teacup.
   */
  productIdFor?: (item: InventoryItem) => string | null | undefined;
  /** How a row shows its tea's photo; absent, no row shows one. */
  photoLook?: TeaPhotoLook;
  /**
   * The public shop's own list (Adrian, 2026-12-19, "it doesn't sit together"):
   * a row of type names to jump between, each type's teas joined in one tray
   * running edge to edge, the tile left for the year alone, and a closing line.
   */
  shopList?: boolean;
  /** "In your order · 50g" on a tea already in the person's order; its Add then reads "Add more". */
  inOrderFor?: (item: InventoryItem) => string | null;
  /** The list holds teaware: what a row says and draws in a tea's place, and its own buy control. */
  ware?: {
    label: (item: InventoryItem) => string | null;
    mark: (item: InventoryItem) => ReactNode;
    trailing: (item: InventoryItem, addWord?: string) => ReactNode;
    /** One piece's price in dollars; null when it cannot be bought. */
    price: (item: InventoryItem) => number | null;
  };
  /** Where the closing line leads ("Teaware for pouring them"). */
  onEnd?: { label: string; go: () => void };
  /** The shop list as rows or squares, and the switch between them (Adrian, 2026-12-19). */
  view?: { current: 'list' | 'squares'; set: (view: 'list' | 'squares') => void };
}

/** The id a type's heading carries, so the jump row can bring it into view. */
export const teaTypeAnchor = (type: string) => `shop-type-${type.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

/**
 * A tea's origin arrives as one comma-joined string ("Mahei, Yiwu,
 * Xishuangbanna, Yunnan, China"). Read left to right it narrows from garden to
 * country, so the first two parts carry the weight and everything past them
 * steps back. Split only: never guess which part is the country, because the
 * catalogue is not consistent enough for that to be safe.
 */
/**
 * The row gives origin one line. China goes, because nearly every tea on the
 * shelf is Chinese and saying so on each row costs the width the place needs;
 * any other country stays. A longer chain keeps its first and last parts, the
 * spot and its province, and the tea's own page carries the full origin.
 */
export function splitOrigin(origin: string): { near: string; mid: string } {
  // A piece with no recorded place is stored with the word "Unknown"; a row
  // says nothing there, as it does for a tea with no place at all.
  let parts = origin.split(',').map(p => p.trim()).filter(p => p && p.toLowerCase() !== 'unknown');
  if (parts.length > 1) parts = parts.filter(p => p.toLowerCase() !== 'china');
  if (parts.length > 2) parts = [parts[0], parts[parts.length - 1]];
  return { near: parts[0] ?? '', mid: parts[1] ?? '' };
}

/**
 * One line for the middle column, and where to find it.
 *
 * `description` used to hold the factual write-up and now holds Adrian's
 * personal notes, present on only some teas, so reading it alone left the
 * middle of every row empty. Terroir leads instead: it is the field about
 * place, and place is what this row is already saying. Processing is the
 * fallback, then whatever personal note exists.
 */
function curatorLine(item: TeaLedgerIdentity): string {
  // A terroir that only names the place ("Wuyi Mountains, Fujian.") says
  // again what the origin line above it already says, so it is passed over.
  const words = (value: string) => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const place = new Set(words(item.origin || ''));
  // "Wuyi Mountains, Fujian province." and "Phoenix Mountain, Chaozhou, Guangdong." still
  // only say where (Adrian, 2026-12-19: the middle column echoed the place line): a place
  // word ("province") or one finer place name beside the origin's own words is no news.
  const placeWords = new Set(['province', 'county', 'city', 'region', 'prefecture', 'district', 'area', 'village', 'mountain', 'mountains', 'of', 'the', 'in', 'from']);
  const restatesOrigin = (line: string) => {
    if (place.size === 0) return false;
    const unknown = words(line).filter(word => !place.has(word) && !placeWords.has(word));
    if (unknown.length === 0) return true;
    // One extra word may stay only when it is itself a place name, written with a capital.
    const names = new Set((line.match(/\p{Lu}[\p{L}\p{N}]*/gu) ?? []).map(word => word.toLowerCase()));
    return unknown.length === 1 && words(line).length <= 5 && names.has(unknown[0]);
  };
  // Sentence by sentence: a terroir that opens "Wuyi Mountains, Fujian." and then
  // says something about the rock gives the row that second sentence.
  const sentences = (value: string) => value.match(/(?:[^.!?]|\.(?=\d))+[.!?]*(\s+|$)/g)?.map(part => part.trim()).filter(Boolean) ?? [];
  for (const field of [item.terroir, item.processingNotes, item.description]) {
    const line = sentences((field || '').trim()).find(sentence => !restatesOrigin(sentence));
    if (line) return line;
  }
  return '';
}

/**
 * One line of plain fact per type, sitting beside the heading it belongs to.
 * Category facts, not brand voice: what the leaf went through, in the register
 * the product descriptions use. Any of these is Adrian's to overwrite.
 */
const TYPE_NOTES: Record<string, string> = {
  Green: 'Unoxidised, fired soon after picking',
  Yellow: 'Fired, then smothered to mellow',
  White: 'Withered and dried, barely handled',
  Oolong: 'Partly oxidised, rolled and roasted',
  Red: 'Oxidised whole leaf, warm and low',
  Dark: 'Post-fermented, aged after pressing',
  Sheng: 'Raw pu-erh, left to age on its own',
  Shou: 'Ripened pu-erh, settled and dark',
  Herbal: 'No tea leaf, brewed the same way',
};

/**
 * The shop list's type heading. It stays under the shop bar while its teas
 * pass (Adrian, 2026-12-23), and takes a solid ground only while it does, so
 * at rest it is still plain words on the page. The unseen line above it is
 * what tells the two apart: once that line has gone under the bar, it is held.
 */
export function ShopTypeHead({ type, count, face, code, note: ownNote }: {
  type: string;
  count: number | string;
  /** The seller's face and code before their name, where the teas are gathered by seller (the picker). */
  face?: ReactNode;
  code?: string;
  /** False for a heading that is not a kind of tea. */
  note?: boolean;
}) {
  const note = ownNote === false ? undefined : TYPE_NOTES[type];
  const line = useRef<HTMLSpanElement>(null);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!line.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => setHeld(!entry.isIntersecting),
      // Open far below the screen, so the only way out is up, under the bar, even on a jump.
      { rootMargin: '0px 0px 100000px 0px' },
    );
    observer.observe(line.current);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <span ref={line} className="tea-ledger-head-line" aria-hidden="true" />
      <div data-held={held || undefined} className={`tea-ledger-head flex justify-between gap-4 ${face ? 'items-center' : 'items-baseline'}`}>
        <div className={`tea-ledger-head-words flex min-w-0 gap-3 ${face ? 'items-center' : 'items-baseline'}`}>
          {face}
          <h2 className="font-display text-ui-26 font-normal tracking-[0.02em] text-tea-text">{type}</h2>
          {TEA_TYPE_HAN[type] && <span className="tea-ledger-head-han" lang="zh" aria-hidden="true">{TEA_TYPE_HAN[type]}</span>}
          {code && <span className="num text-ui-13 text-tea-gold-lt">{code}</span>}
          {note && (
            <p className="hidden truncate font-body text-ui-13 italic leading-snug text-tea-text-sec sm:block">{note}</p>
          )}
        </div>
        <span className="num shrink-0 text-ui-11 text-tea-text-dim tabular-nums">{typeof count === 'string' ? count : `${count} ${count === 1 ? 'tea' : 'teas'}`}</span>
      </div>
      {/* On a phone the note sits below, so it scrolls on and only the name is held. */}
      {note && (
        <p className="tea-ledger-head-note font-body text-ui-13 italic leading-snug text-tea-text-sec sm:hidden">{note}</p>
      )}
    </>
  );
}

export function TeaLedger({
  groups,
  activeType,
  specialFilter,
  tastingCounts,
  priceWeight,
  formatPrice,
  favoriteIds,
  showShopRecommendations,
  onToggleFavorite,
  preview,
  onOpenProduct,
  onChooseAmount,
  onAddToCart,
  weighOptionsFor,
  boughtFor,
  onTaste,
  productIdFor,
  photoLook,
  shopList,
  inOrderFor,
  onEnd,
  view,
  ware,
}: TeaLedgerProps) {
  const noun = (n: number) => ware ? (n === 1 ? 'piece' : 'pieces') : n === 1 ? 'tea' : 'teas';
  const squares = Boolean(shopList && view?.current === 'squares');
  const renderRow = (item: InventoryItem) => {
    const isFavorite = favoriteIds.has(item.id);
    const productId = productIdFor ? productIdFor(item) : item.id;
    const acts = Boolean(productId);
    const collectId = onToggleFavorite && productId ? productId : undefined;
    const linkOptions = weighOptionsFor?.(item);
    const warePrice = ware?.price(item) ?? null;
    const purchase = ware ? (warePrice == null ? null : { grams: 1, totalUsd: warePrice }) : linkOptions ? (linkOptions.length ? linkOptions[0] : null) : teaPurchaseQuote(item, priceWeight);
    const stockG = item.stock_g ?? 0;
    const showType = activeType !== 'All' || specialFilter !== 'None';
    const soldOut = item.category === 'tea' && stockG <= 0;

    const tastingCount = productId ? tastingCounts.get(productId) ?? 0 : 0;
    /* Only leaves: a photo not known to be the dry leaf is not shown at all. A seller's photos name nothing, so their first stands in. */
    const leaf = photoLook ? shopLeafPhoto(item.image, item.additionalImages) ?? (item.seller ? item.image || null : null) : null;
    const inOrder = inOrderFor?.(item) ?? null;
    const solePackInOrder = item.exactPackPriceUsd != null && !item.seller && !!inOrder;

    const trailing = ware ? ware.trailing(item, inOrder ? 'Add more' : undefined) : purchase ? (
      <TeaWeighControl item={item} preferredGrams={priceWeight} formatPrice={formatPrice}
        onAddToCart={solePackInOrder ? undefined : onAddToCart}
        onChooseAmount={solePackInOrder ? undefined : onChooseAmount} options={linkOptions} onTaste={acts ? onTaste : undefined}
        addWord={inOrder ? 'Add more' : undefined} lastOfStock={shopList} />
    ) : (
      <span className="tea-ledger-closed text-ui-11 uppercase tracking-[0.1em] text-tea-text-dim">
        {preview ? 'Unpublished' : item.ordersPaused ? 'Ordering paused' : soldOut ? 'Sold out' : 'Unavailable'}
      </span>
    );
    if (squares) {
      const chooseAmount = item.packs || item.exactPackPriceUsd == null ? onChooseAmount : undefined;
      return (
        <TeaSquare
          key={item.id}
          item={item}
          saved={isFavorite}
          onToggleSave={acts && onToggleFavorite ? event => onToggleFavorite(item.id, event) : undefined}
          collectId={collectId}
          onOpen={() => onOpenProduct(item)}
          inOrder={inOrder}
          bought={boughtFor?.(item)}
          recommended={showShopRecommendations && !!purchase && SHOP_RECOMMENDATIONS.has(item.id)}
          priceWeight={priceWeight}
          formatPrice={formatPrice}
          onAdd={solePackInOrder ? undefined : chooseAmount ?? (item.packs && item.packs.length > 1 ? tea => onOpenProduct(tea) : undefined) ?? (onAddToCart ? (tea, quote) => onAddToCart(tea, quote.grams, quote.totalUsd) : undefined)}
          closed={purchase ? null : trailing}
          ware={ware && { label: ware.label(item), mark: ware.mark(item), quote: purchase && { grams: 1, totalUsd: purchase.totalUsd } }}
        />
      );
    }
    return (
      <TeaLedgerRow
        key={item.id}
        item={item}
        showType={!ware && showType}
        label={ware?.label(item)}
        mark={ware && !item.year ? ware.mark(item) : undefined}
        saved={isFavorite}
        onToggleSave={acts && onToggleFavorite ? event => onToggleFavorite(item.id, event) : undefined}
        collectId={collectId}
        onOpen={() => onOpenProduct(item)}
        tastingCount={tastingCount}
        bought={boughtFor?.(item)}
        inOrder={inOrder}
        kindless={shopList}
        photoLook={photoLook}
        photo={leaf}
        recommended={showShopRecommendations && !!purchase && SHOP_RECOMMENDATIONS.has(item.id)}
        trailing={trailing}
      />
    );
  };
  const headed = activeType === 'All' && specialFilter === 'None';
  const teaCount = groups.reduce((sum, group) => sum + group.items.length, 0);
  return (
    <div className={`flex flex-col${shopList ? ' tea-ledger-shop' : ''}`}>
      {shopList && (headed && groups.length > 1 || view) && (
        <div className="tea-ledger-jump-row">
        {headed && groups.length > 1 && (
          /* Every type in reach from the top: one tap brings its heading up (Adrian, 2026-12-19). */
          <nav aria-label={ware ? 'Teaware kinds' : 'Tea types'} className="tea-ledger-jump">
            {groups.filter(group => group.short !== '').map(group => (
              <a key={group.type} href={`#${teaTypeAnchor(group.type)}`}
                onClick={event => {
                  event.preventDefault();
                  document.getElementById(teaTypeAnchor(group.type))?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
                }}>
                {group.short ?? group.type}
              </a>
            ))}
          </nav>
        )}
        {view && (
          /* Rows or squares, beside the types (Adrian, 2026-12-19). */
          <div role="group" aria-label="View" className="tea-ledger-view">
            {(['list', 'squares'] as const).map(option => (
              <button key={option} type="button" aria-pressed={view.current === option} onClick={() => view.set(option)}>
                {option === 'list' ? 'List' : 'Squares'}
              </button>
            ))}
          </div>
        )}
        {view && (
          /* On a phone the switch is one mark on the types' own line (Adrian, 2026-12-23). */
          <button type="button" className="tea-ledger-view-mark" aria-label={squares ? 'Show as a list' : 'Show as squares'} onClick={() => view.set(squares ? 'list' : 'squares')}>
            {squares ? <Icons.List className="h-4 w-4" aria-hidden="true" /> : <Icons.Grid className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
        </div>
      )}
      {groups.map(group => {
        const rule = headed && <div className="tea-ledger-head-rule -mx-4 px-4 h-px bg-tea-gold/20" aria-hidden="true" />;
        if (shopList) {
          return (
            /* In the shop a type's teas share one tray, so the list reads as sets, not loose cards. */
            <section key={group.type} id={headed ? teaTypeAnchor(group.type) : undefined} className="tea-ledger-group">
              {headed && <ShopTypeHead type={group.type} count={ware ? `${group.items.length} ${noun(group.items.length)}` : group.items.length} />}
              {rule}
              <div className={squares ? 'tea-ledger-squares' : 'tea-ledger-tray'}>{group.items.map(renderRow)}</div>
            </section>
          );
        }
        return (
          <Fragment key={group.type}>
            {headed && (
              <div className="tea-ledger-head flex items-baseline justify-between gap-4 pt-5 first:pt-2 pb-2">
                <div className="tea-ledger-head-words flex min-w-0 items-baseline gap-3">
                  <h2 className="font-display text-ui-26 font-normal tracking-[0.02em] text-tea-text">
                    {group.type}
                  </h2>
                  {TYPE_NOTES[group.type] && (
                    <p className="hidden sm:block truncate font-body text-ui-13 italic leading-snug text-tea-text-sec">
                      {TYPE_NOTES[group.type]}
                    </p>
                  )}
                </div>
                <span className="num shrink-0 text-ui-11 text-tea-text-dim tabular-nums">
                  {String(group.items.length).padStart(2, '0')}
                </span>
              </div>
            )}
            {rule}
            {group.items.map(renderRow)}
          </Fragment>
        );
      })}
      {shopList && onEnd && teaCount > 0 && (
        <div className="tea-ledger-end">
          {teaCount > 1 && <p className="tea-ledger-end-count">That is all {teaCount} {noun(teaCount)}</p>}
          <button type="button" onClick={onEnd.go} className="tea-ledger-end-link">
            {onEnd.label} <span aria-hidden="true">&rarr;</span>
          </button>
        </div>
      )}
    </div>
  );
}

/** A seller often names a tea in words of their own ("Hall of Mosses") and says what it is beside it. */
const styleOf = (item: TeaLedgerIdentity) => teaStyleWord(item) ?? (item.seller ? teaStyleWord({ ...item, name: item.variant }) : null);

export type TeaLedgerIdentity = Pick<InventoryItem, 'name' | 'year' | 'type' | 'origin'>
  & Partial<Pick<InventoryItem, 'variant' | 'seller' | 'description' | 'terroir' | 'processingNotes' | 'chineseName'>>;

interface TeaLedgerRowProps {
  item: TeaLedgerIdentity;
  showType: boolean;
  saved: boolean;
  onToggleSave?: (event: MouseEvent<HTMLButtonElement>) => void;
  onOpen?: () => void;
  tastingCount?: number;
  recommended?: boolean;
  trailing?: ReactNode;
  selected?: boolean;
  expanded?: boolean;
  openLabel?: string;
  headingId?: string;
  /** Leads the second line in place of the type, for a row that is not a tea (teaware's material). */
  label?: string | null;
  /** Drawn in the Save tile when the row has no year to show. */
  mark?: ReactNode;
  /** "You bought 150g": a third line on a tea the person has bought. */
  bought?: string | null;
  /** "In your order · 50g": a tea already in the person's open order. */
  inOrder?: string | null;
  /** The tile holds the year alone: the type is already the heading above (the shop list). */
  kindless?: boolean;
  /** The tile's word in place of Save (an invoice line's "Remove"). */
  tileAction?: string;
  /** The shop tea this row saves, so holding Save offers the person's collections. */
  collectId?: string;
  /** A last line under the identity, for a caller's own words (an invoice line's price). */
  below?: ReactNode;
  /** How the row lays `photo` under itself. Absent, the row is as it always was. */
  photoLook?: TeaPhotoLook;
  /** The tea's photo, drawn only when `photoLook` is set. */
  photo?: string | null;
}

/** The shop's tea row, shared verbatim with Library; actions belong to the caller. */
export function TeaLedgerRow({ item, showType, saved, onToggleSave, onOpen, tastingCount = 0, recommended, trailing, selected, expanded, openLabel, headingId, label, mark, bought, inOrder, kindless, tileAction, below, collectId, photoLook, photo }: TeaLedgerRowProps) {
  /* The shop list's square: with no year, the style the tea's name places it in (Yancha for a Rougui), else only its Keep. */
  const styleWord = kindless && !item.year && mark == null ? styleOf(item) : null;
  /* No year and no style either: the tea's short Chinese name, so no square stands empty (Adrian, 2026-12-23). */
  const han = kindless && !item.year && mark == null && !styleWord ? shortHan(item.chineseName) : null;
  const { theme } = useTheme();
  const rowTones = getTeaLedgerTones(item.type, theme);
  const origin = splitOrigin(item.origin || '');
  const lead = curatorLine(item);
  const shown = photoLook && photo ? photo : null;
  const leading = label ?? (showType ? item.type : null);
  return (
    <div
      data-tea-ledger-row
      style={{
        backgroundImage: `linear-gradient(to right, ${rowTones.wash}, transparent 38%)`,
        ...(photoLook ? { '--tea-row-tint': rowTones.markBg, '--tea-row-ink': rowTones.savedBg } : null),
      } as CSSProperties}
      data-photo-look={photoLook}
      data-has-photo={photoLook ? Boolean(shown) : undefined}
      className={`tea-ledger-row -mx-4 px-4 border-b border-tea-border transition-colors${onOpen ? ' cursor-pointer hover:bg-tea-text/5' : ''}${selected ? ' bg-tea-accent-sub' : ''}`}
      // Preserve taps on the rest of the row without treating other actions as an open.
      onClick={onOpen && (event => {
        if (event.target instanceof Element && !event.target.closest('button, a, input, select, textarea, [role="button"]')) onOpen();
      })}
    >
      <div className="tea-ledger-row-inner flex items-center gap-2 py-3 sm:gap-2.5">
        {/* Every row of a look carries its plate; without a photo the plate holds the kind's tint alone. */}
        {photoLook && (
          <span className="tea-ledger-underlay" aria-hidden="true">
            {shown && (
              <span className="tea-ledger-leaf">
                <img
                  src={smallShopPhoto(mediaUrl(shown))}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  /* A photo that does not load leaves the row as a tea without one. */
                  onError={event => event.currentTarget.closest('[data-tea-ledger-row]')?.setAttribute('data-has-photo', 'false')}
                />
              </span>
            )}
          </span>
        )}
        <TeaSaveTile
          glass={Boolean(shown)}
          year={item.year}
          name={item.name}
          saved={saved}
          background={rowTones.markBg}
          savedColor={rowTones.savedBg}
          onToggle={onToggleSave}
          mark={mark ?? (han ? <span className="tea-save-tile-han" lang="zh" aria-hidden="true">{han}</span> : undefined)}
          type={kindless ? styleWord : item.type}
          kindless={kindless && !styleWord}
          actionLabel={tileAction}
          collectId={collectId}
        />

        <div className="tea-ledger-identity min-w-0 flex-1">
          <div className="flex min-w-0 items-start gap-2">
            <h3
              id={headingId}
              tabIndex={headingId ? -1 : undefined}
              aria-label={onOpen ? item.name : undefined}
              className={`scroll-mt-24 min-w-0 font-display text-ui-18 font-medium leading-tight text-tea-text lg:text-ui-20 ${onOpen ? 'flex break-words' : 'truncate sm:overflow-visible sm:whitespace-normal sm:break-words'}`}
            >
              {onOpen ? (
                <Button variant="plain"
                  type="button"
                  aria-label={openLabel ?? `View ${item.name}`}
                  aria-description={recommended ? 'Adrian’s pick' : undefined}
                  aria-expanded={expanded}
                  aria-current={selected ? true : undefined}
                  className="tap-target -my-1 justify-start text-left focus-visible:outline focus-visible:outline-tea-gold sm:my-0"
                  onClick={onOpen}
                >
                  {item.name}
                </Button>
              ) : item.name}
            </h3>
            {tastingCount > 0 && (
              <span
                className="inline-flex shrink-0 items-center gap-0.5 text-tea-green"
                title={`Tasted ${tastingCount} time${tastingCount > 1 ? 's' : ''}`}
              >
                <Leaf className="w-2.5 h-2.5" />
                {tastingCount > 1 && (
                  <span className="text-ui-9 font-medium leading-none">{tastingCount}</span>
                )}
              </span>
            )}
          </div>
          <div className="tea-ledger-place flex min-w-0 items-center font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">
            {recommended && (
              <span className="tea-ledger-pick shrink-0 font-medium text-tea-text">
                Adrian’s pick
              </span>
            )}
            {/* Each part carries the dot before it, so in the shop a part that does not fit leaves whole, dot and all. */}
            <span className="tea-ledger-place-parts min-w-0 truncate">
              {[...(leading?.split(' \u00b7 ') ?? []), origin.near, origin.mid].map((part, index, parts) => part && (
                <span key={index} className="tea-ledger-place-part whitespace-nowrap">
                  {(recommended || parts.slice(0, index).some(Boolean)) && <span className="px-1.5 text-tea-text-dim" aria-hidden="true">&middot;</span>}
                  <span className={index === 0 ? 'uppercase' : undefined}>{part}</span>
                </span>
              ))}
            </span>
          </div>
          {inOrder && (
            <p className="tea-ledger-in-order break-words text-balance font-sans text-ui-12 tracking-[0.02em] text-tea-gold" data-testid="tea-ledger-in-order">{inOrder}</p>
          )}
          {bought && (
            <p className="tea-ledger-bought break-words text-balance font-sans text-ui-12 tracking-[0.02em] text-tea-gold" data-testid="tea-ledger-bought">{bought}</p>
          )}
          {below}
        </div>

        {/* Not every tea carries a description, and without one
            this column does not render at all, which left the
            price sitting against the name in the middle of the
            row. The price rail pushes itself right instead of
            relying on this column to hold the space.

            The width the shop reclaimed goes to the curator's line
            rather than to blank space. Desktop only: on a phone
            the row stays focused on the title and origin. */}
        {lead && (
          <p className="tea-ledger-description min-w-0 flex-1 pr-4 font-body text-ui-13 italic leading-relaxed text-tea-text-sec">
            {lead}
          </p>
        )}

        <div className="tea-ledger-action ml-auto flex shrink-0 items-center">
          {trailing}
        </div>
      </div>
      {/* After a tap on Save, the "Saved" line opens here, inside the tea's own row (SaveCollectionPicker). */}
      {collectId && <div data-save-slot />}
    </div>
  );
}

interface TeaSquareProps {
  item: InventoryItem;
  saved: boolean;
  onToggleSave?: (event: MouseEvent<HTMLButtonElement>) => void;
  collectId?: string;
  onOpen: () => void;
  inOrder?: string | null;
  bought?: string | null;
  recommended?: boolean;
  priceWeight: number;
  formatPrice: (price: number, pack?: SellerPack) => string;
  /** Add: opens the tea page's amount list, where any amount is chosen. */
  onAdd?: (item: InventoryItem, quote: { grams: number; totalUsd: number }) => void;
  /** What stands in the price's place when the tea cannot be bought (sold out, paused). */
  closed: ReactNode;
  /** A piece of teaware: its material and size, its drawing, and one piece's price. */
  ware?: { label: string | null; mark: ReactNode; quote: { grams: number; totalUsd: number } | null };
}

/** Upright columns of a Chinese name, read right to left, evenly filled (3 + 3, never 4 + 2). */
function hanColumns(name: string): string[][] {
  const parts = name.replace(/\s+/g, '').match(/\d+|[A-Za-z]+\d*|./gu) ?? [];
  const cols = parts.length <= 4 ? 1 : parts.length <= 8 ? 2 : 3;
  const per = Math.ceil(parts.length / cols);
  return Array.from({ length: cols }, (_, index) => parts.slice(index * per, (index + 1) * per));
}

/** Words a tea's Chinese name ends on that say its kind, not which tea it is. */
const HAN_KIND = /(旧?熟普洱茶|旧?普洱熟茶|普洱茶|旧?熟普洱|旧?熟普|旧?熟茶|生普|生茶|红茶|白茶|黑茶|绿茶|黄茶|普洱)$/;

/** A Chinese name short enough for the row's square: its kind words dropped, or null past three characters. */
function shortHan(name?: string | null): string | null {
  const full = (name ?? '').replace(/[^\u4e00-\u9fff]/g, '');
  const trim = (value: string, ending: RegExp) => {
    const rest = value.replace(ending, '');
    return rest.length >= 2 ? rest : value;
  };
  const short = trim(trim(full, HAN_KIND), /古树$/);
  return short && short.length <= 3 ? short : null;
}

/**
 * The shop list as squares (Adrian, 2026-12-19): each tea a framed print, its
 * photo (or its Chinese name in the brush hand), the year or style and Keep on
 * one line, the name and place, and one price: the whole piece for a cake or
 * brick, otherwise the shop's chosen weight. Add opens the tea page's own
 * amount list, so any amount is still one tap away.
 */
function TeaSquare({ item, saved, onToggleSave, collectId, onOpen, inOrder, bought, recommended, priceWeight, formatPrice, onAdd, closed, ware }: TeaSquareProps) {
  const { theme } = useTheme();
  const tones = getTeaLedgerTones(item.type, theme);
  const origin = splitOrigin(item.origin || '');
  const placeParts = ware ? (ware.label ? [ware.label] : []) : [origin.near, origin.mid].filter(Boolean);
  const styleWord = item.year ? null : styleOf(item);
  const photo = item.image || null;
  const piece = sellUnitOf(item.form, item.pieceWeightG, item.soldInWholeUnits) ?? wholePieceOf(item.form, item.pieceWeightG);
  // An old piece with no whole one left shows the largest part the shop has.
  const part = ware ? undefined : piecePortions(item, item.stock_g).at(-1);
  const quote = closed ? null : ware ? ware.quote : teaPurchaseQuote(item, part?.grams ?? piece?.grams ?? priceWeight);
  const fixedPack = item.exactPackPriceUsd != null;
  const pack = packNear(item, priceWeight);
  const stock = Math.floor(item.stock_g ?? 0);
  const amount = !quote ? '' : pack ? pack.label : ware ? (stock <= 1 ? 'Last one' : 'a piece') : part ? `${part.label} · ${pieceWeightWords(item, part.grams, 'g')}` : piece && quote.grams === piece.grams ? `${piece.label} · ${piece.grams}g`
    : quote.grams >= stock && quote.grams < (piece?.grams ?? priceWeight) ? `Last ${quote.grams}g` : `${quote.grams}g`;
  const han = !photo && item.chineseName ? hanColumns(item.chineseName) : null;
  return (
    <div className="tea-square" data-tea-square>
      <div className="tea-square-photo">
        <button type="button" onClick={onOpen} aria-label={`View ${item.name}`} className="tea-square-open">
          {photo ? <img src={smallShopPhoto(mediaUrl(photo))} alt="" loading="lazy" decoding="async" draggable={false} />
            : han ? (
              <span className="tea-square-han" lang="zh" aria-hidden="true">
                {han.map((column, index) => <span key={index}>{column.join('')}</span>)}
              </span>
            ) : <span className="tea-square-word">{ware?.mark || styleWord || item.type}</span>}
        </button>
      </div>
      <div className="tea-square-eyebrow">
        <span className="tea-square-year">{item.year || styleWord || ''}</span>
        {onToggleSave && (
          <span className="tea-square-keep">
            <TeaSaveTile kindless name={item.name} saved={saved} background="transparent" savedColor={tones.savedBg} onToggle={onToggleSave} collectId={collectId} />
          </span>
        )}
      </div>
      <div className="tea-square-text">
        <button type="button" onClick={onOpen} className="tea-square-name">{item.name}</button>
        {(recommended || placeParts.length > 0) && (
          <p className="tea-square-place">
            {recommended && <span className="tea-ledger-pick">Adrian’s pick</span>}
            {/* A part that does not fit beside the first is left off whole. */}
            <span className="tea-square-spot">
              {placeParts.map((part, index) => <span key={part}>{index > 0 && <span className="tea-square-dot" aria-hidden="true">&middot;</span>}{part}</span>)}
            </span>
          </p>
        )}
      </div>
      <p className="tea-square-status" data-testid={inOrder ? 'tea-ledger-in-order' : undefined}>{inOrder || bought || ''}</p>
      <div className="tea-square-buy">
        {quote ? (
          <>
            <span className="tea-square-price">{pack ? formatPrice(pack.usd, pack) : fixedPack ? formatPersonalTeaMoney(quote.totalUsd, 'USD') : formatPrice(quote.totalUsd)}</span>
            <span className="tea-square-amount">{amount}</span>
            {onAdd && (
              <button type="button" className="tea-square-add" aria-haspopup={ware || (fixedPack && !pack) ? undefined : 'dialog'}
                aria-label={ware ? `Add ${item.name} to cart` : fixedPack && !pack ? `Add ${quote.grams}g of ${item.name} to cart` : `Add ${item.name}: choose an amount`}
                onClick={() => onAdd(item, quote)}>
                {inOrder ? 'Add more' : 'Add'}
              </button>
            )}
          </>
        ) : <span className="tea-square-closed">{closed}</span>}
      </div>
      {collectId && <div data-save-slot />}
    </div>
  );
}
