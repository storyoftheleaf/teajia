import { Fragment, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Leaf } from 'lucide-react';
import { TeaSaveTile, type TeaPhotoLook } from './TeaSaveTile';
import { shopLeafPhoto } from '../../lib/photoPlaces';
import { getTeaLedgerTones } from '../../designTokens';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { TeaWeighControl, type WeighOption } from './TeaWeighControl';
import { useTheme } from '../../context/ThemeContext';
import type { InventoryItem } from '../../types';

const SHOP_RECOMMENDATIONS = new Set([
  '186380ba-6839-448f-baaf-2b84ef7e5556', // Mahei Gushu Red
  '2ec4bcf5-1773-453c-b710-5b859203cb4e', // Aged Liu Bao Tea
  'dddd11d2-7357-4d91-86e8-52a99bb47c51', // Naka Gushu
  'e949b585-5f07-411b-82fb-7da7355edc77', // Yiwu Raw Puerh
]);

export interface TeaLedgerGroup {
  type: string;
  items: InventoryItem[];
}

interface TeaLedgerProps {
  groups: TeaLedgerGroup[];
  activeType: string;
  specialFilter: string;
  tastingCounts: ReadonlyMap<string, number>;
  priceWeight: number;
  formatPrice: (price: number) => string;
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
   * False for a row that is not a tea the shop holds (an invoice line sold by
   * name): it carries no Keep and no teacup, because neither could do anything.
   */
  actsOn?: (item: InventoryItem) => boolean;
  /** How a row shows its tea's photo; absent, no row shows one. */
  photoLook?: TeaPhotoLook;
}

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
  const restatesOrigin = (line: string) => place.size > 0 && words(line).every(word => place.has(word));
  const source = [item.terroir, item.processingNotes, item.description]
    .map(v => (v || '').trim())
    .find(line => line && !restatesOrigin(line));
  if (!source) return '';
  const end = source.search(/[.!?](\s|$)/);
  return end === -1 ? source : source.slice(0, end + 1);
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
  actsOn,
  photoLook,
}: TeaLedgerProps) {
  return (
    <div className="flex flex-col">
      {groups.map(group => {
        return (
          <Fragment key={group.type}>
            {activeType === 'All' && specialFilter === 'None' && (
              <div className="flex items-baseline justify-between gap-4 pt-5 first:pt-2 pb-2">
                <div className="flex min-w-0 items-baseline gap-3">
                  <h2 className="font-display text-ui-26 font-normal tracking-[0.02em] text-tea-text">
                    {group.type}
                  </h2>
                  {TYPE_NOTES[group.type] && (
                    <p className="hidden truncate font-body text-ui-13 italic leading-snug text-tea-text-sec sm:block">
                      {TYPE_NOTES[group.type]}
                    </p>
                  )}
                </div>
                <span className="num text-ui-11 text-tea-text-dim tabular-nums">
                  {String(group.items.length).padStart(2, '0')}
                </span>
              </div>
            )}
            {activeType === 'All' && specialFilter === 'None' && (
              <div className="-mx-4 px-4 h-px bg-tea-gold/20" aria-hidden="true" />
            )}

            {group.items.map(item => {
              const isFavorite = favoriteIds.has(item.id);
              const acts = actsOn ? actsOn(item) : true;
              const linkOptions = weighOptionsFor?.(item);
              const purchase = linkOptions ? (linkOptions.length ? linkOptions[0] : null) : teaPurchaseQuote(item, priceWeight);
              const stockG = item.stock_g ?? 0;
              const showType = activeType !== 'All' || specialFilter !== 'None';
              const soldOut = item.category === 'tea' && stockG <= 0;

              const tastingCount = tastingCounts.get(item.id) || 0;
              /* Only leaves: a photo not known to be the dry leaf is not shown at all. */
              const leaf = photoLook ? shopLeafPhoto(item.image, item.additionalImages) : null;

              return (
                <TeaLedgerRow
                  key={item.id}
                  item={item}
                  showType={showType}
                  saved={isFavorite}
                  onToggleSave={acts && onToggleFavorite ? event => onToggleFavorite(item.id, event) : undefined}
                  collectId={acts && onToggleFavorite ? item.id : undefined}
                  onOpen={() => onOpenProduct(item)}
                  tastingCount={tastingCount}
                  bought={boughtFor?.(item)}
                  photoLook={photoLook}
                  photo={leaf}
                  recommended={showShopRecommendations && !!purchase && SHOP_RECOMMENDATIONS.has(item.id)}
                  trailing={purchase ? (
                    <TeaWeighControl item={item} preferredGrams={priceWeight} formatPrice={formatPrice}
                      onAddToCart={onAddToCart} onChooseAmount={onChooseAmount} options={linkOptions} onTaste={acts ? onTaste : undefined} />
                  ) : (
                    <span className="text-ui-11 uppercase tracking-[0.1em] text-tea-text-dim">
                      {preview ? 'Unpublished' : item.ordersPaused ? 'Ordering paused' : soldOut ? 'Sold out' : 'Unavailable'}
                    </span>
                  )}
                />
              );
            })}
          </Fragment>
        );
      })}
    </div>
  );
}

export type TeaLedgerIdentity = Pick<InventoryItem, 'name' | 'year' | 'type' | 'origin'>
  & Partial<Pick<InventoryItem, 'description' | 'terroir' | 'processingNotes'>>;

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
export function TeaLedgerRow({ item, showType, saved, onToggleSave, onOpen, tastingCount = 0, recommended, trailing, selected, expanded, openLabel, headingId, label, mark, bought, tileAction, below, collectId, photoLook, photo }: TeaLedgerRowProps) {
  const { theme } = useTheme();
  const rowTones = getTeaLedgerTones(item.type, theme);
  const origin = splitOrigin(item.origin || '');
  const lead = curatorLine(item);
  const shown = photoLook && photo ? photo : null;
  const leading = label ?? (showType ? item.type : null);
  return (
    <div
      data-tea-ledger-row
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={onOpen ? openLabel ?? `View ${item.name}` : undefined}
      aria-description={recommended ? 'Adrian’s pick' : undefined}
      aria-expanded={expanded}
      aria-current={selected ? true : undefined}
      style={{
        backgroundImage: `linear-gradient(to right, ${rowTones.wash}, transparent 38%)`,
        ...(photoLook ? { '--tea-row-tint': rowTones.markBg, '--tea-row-ink': rowTones.savedBg } : null),
      } as CSSProperties}
      data-photo-look={photoLook}
      data-has-photo={photoLook ? Boolean(shown) : undefined}
      className={`tea-ledger-row -mx-4 px-4 border-b border-tea-border transition-colors${onOpen ? ' cursor-pointer hover:bg-tea-text/5 focus:outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/30' : ''}${selected ? ' bg-tea-accent-sub' : ''}`}
      onClick={onOpen}
      /* The ground and the rule reach back across the shop's
         gutter, so the row is a field the content sits inside
         rather than a band that begins where the block begins.
         Same on both sides, so nothing lands on a rule's end. */
      onKeyDown={event => {
        if (onOpen && event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="tea-ledger-row-inner flex items-center gap-2 py-3 sm:gap-2.5">
        {/* Every row of a look carries its plate; without a photo the plate holds the kind's tint alone. */}
        {photoLook && (
          <span className="tea-ledger-underlay" aria-hidden="true">
            {shown && (
              <span className="tea-ledger-leaf">
                <img
                  src={shown}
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
          mark={mark}
          type={item.type}
          actionLabel={tileAction}
          collectId={collectId}
        />

        <div className="tea-ledger-identity min-w-0 flex-1">
          <div className="flex min-w-0 items-start gap-2">
            <h3 id={headingId} tabIndex={headingId ? -1 : undefined} className="scroll-mt-24 min-w-0 truncate sm:overflow-visible sm:whitespace-normal sm:break-words font-display text-ui-18 font-medium leading-tight text-tea-text lg:text-ui-20">
              {item.name}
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
          <div className="flex min-w-0 items-center font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">
            {recommended && (
              <span className="shrink-0 font-medium text-tea-text">
                Adrian’s pick
                {(leading || origin.near) && <span className="px-1.5 text-tea-text-dim" aria-hidden="true">&middot;</span>}
              </span>
            )}
            <span className="min-w-0 truncate">
            {leading && (
              <>
                <span className="uppercase">{leading}</span>
                {origin.near && <span className="px-1.5 text-tea-text-dim">&middot;</span>}
              </>
            )}
            {origin.near}
            {origin.mid && (
              <>
                <span className="px-1.5 text-tea-text-dim">&middot;</span>
                {origin.mid}
              </>
            )}
            </span>
          </div>
          {bought && (
            <p className="truncate font-sans text-ui-12 tracking-[0.02em] text-tea-gold" data-testid="tea-ledger-bought">{bought}</p>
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

        <div className="ml-auto flex shrink-0 items-center">
          {trailing}
        </div>
      </div>
      {/* After a tap on Save, the "Saved" line opens here, inside the tea's own row (SaveCollectionPicker). */}
      {collectId && <div data-save-slot />}
    </div>
  );
}
