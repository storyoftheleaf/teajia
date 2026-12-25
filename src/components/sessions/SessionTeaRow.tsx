import { Link, useNavigate } from 'react-router-dom';
import { Heart, ShoppingBag } from 'lucide-react';
import type { PublicSessionTea } from '../../../shared/sessionTea';
import { publicProductToInventoryItem } from '../../lib/adapters';
import { useAppStore } from '../../lib/store';
import { normalizeProduct } from '../../lib/storefrontApi';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import { formatPersonalTeaMoney } from '../../lib/personalTeaMoney';
import type { InventoryItem } from '../../types';
import { useShopPrice } from '../shop/shopPrice';
import { TeaLedgerRow } from '../shop/TeaLedger';
import { TeaWeighControl } from '../shop/TeaWeighControl';
import { SaveCollectionPicker } from '../shop/SaveCollectionPicker';
import { TeaCup } from '../TeaCupIcon';
import { mediaUrl } from '../../lib/mediaUrl';
import { shopLeafPhoto } from '../../lib/photoPlaces';
import type { TeaPhotoLook } from '../shop/TeaSaveTile';

// One tea row everywhere a person's teas appear: teas for sale on a profile,
// poured teas on a session, poured teas on a recap. It is the shop's own row
// (year plate with Save, name, type and place) with the shop's price box and
// count beneath it when the tea is for sale. "Pack" counts a personal offer,
// "Weigh" a shop tea; both open the tea's page, where it is bought. A tea not
// for sale keeps the row and leaves the price side empty. A typed name lines
// up with the rest, with no plate and no link.

export type SaleCount = 'pack' | 'weigh';

/** The shop's public product as the shop's own row reads it. */
export function sessionOfferItem(product: Record<string, unknown>): InventoryItem {
  return publicProductToInventoryItem(normalizeProduct(product));
}

type RowIdentity = Pick<InventoryItem, 'name' | 'year' | 'type' | 'origin'>;

/** The WhatsApp link behind every "Ask" on a poured tea (the row and the Tea table card). */
export function askAboutTeaUrl(ask: string, name: string, by: string | undefined, priced: boolean): string {
  const first = by?.split(/\s+/)[0];
  return buildWhatsAppUrl(ask, priced ? `Hello${first ? ` ${first}` : ''}, I would like to buy ${name}.` : `Hello, I would like to ask about ${name}.`);
}

/**
 * "Ask about this tea": WhatsApp to the shop, for a tea with no price on the
 * row. A tea a pourer brought and offered to the gathering's guests (`price`,
 * gatheringPourers.ts) shows its price and asks the pourer by name instead.
 */
export function AskAboutTea({ name, ask, by, price }: {
  name: string; ask: string; by?: string; price?: { amount: number; currency: string; grams: number };
}) {
  const first = by?.split(/\s+/)[0];
  const link = (
    <a href={askAboutTeaUrl(ask, name, by, !!price)}
      target="_blank" rel="noreferrer" data-testid="ask-about-tea"
      className="tap-target shrink-0 whitespace-nowrap text-ui-13 text-tea-text-sec underline underline-offset-4 hover:text-tea-text">
      {price && first ? `Ask ${first}` : 'Ask about this tea'}
    </a>
  );
  if (!price) return link;
  return (
    <span className="flex shrink-0 flex-col items-end" data-testid="brought-tea-price">
      <span className="font-sans text-ui-13 tabular-nums text-tea-text">{formatPersonalTeaMoney(price.amount, price.currency)} · {price.grams} g</span>
      {link}
    </span>
  );
}

/** The dry leaf the shop's row shows for a tea, as the shop list reads it. */
function leafOf(sale: InventoryItem): string | null {
  const leaf = shopLeafPhoto(sale.image, sale.additionalImages);
  return leaf ? mediaUrl(leaf) : null;
}

/** A real tea in the shop's row; for sale when `sale` carries the product. */
export function SaleTeaRow({ identity, sale, href, count, onOpen, onTaste, ask, by, price, photoLook }: {
  identity: RowIdentity;
  sale?: InventoryItem | null;
  href: string | null;
  count?: SaleCount;
  /** Opens the tea in place (a link's own tea page) instead of leaving for its page. */
  onOpen?: () => void;
  /** Opens the tea's page at its tasting: a quiet Taste under the place line. */
  onTaste?: () => void;
  /** The shop's WhatsApp number, for a tea that is not for sale here; a pourer's for a tea they offered. */
  ask?: string;
  /** Who brought it, and its price for this gathering's guests (SessionTeaAsk). */
  by?: string;
  price?: { amount: number; currency: string; grams: number };
  /** The shop list's look: the row on its plate, with the tea's dry leaf behind it when it has that photo. */
  photoLook?: TeaPhotoLook;
}) {
  const navigate = useNavigate();
  const shopPrice = useShopPrice();
  const favorites = useAppStore(state => state.favoriteTeas);
  const toggleFavorite = useAppStore(state => state.toggleFavoriteTea);
  const saveId = sale?.id ?? null;
  return (
    <div data-testid="session-tea-row" data-tea-kind={sale ? 'sale' : 'tea'}>
      <TeaLedgerRow
        item={identity}
        showType
        saved={Boolean(saveId && favorites.includes(saveId))}
        onToggleSave={saveId ? () => toggleFavorite(saveId) : undefined}
        collectId={saveId ?? undefined}
        onOpen={onOpen ?? (href ? () => navigate(href) : undefined)}
        openLabel={`Open ${identity.name}`}
        photoLook={photoLook}
        photo={photoLook && sale ? leafOf(sale) : null}
        below={onTaste ? (
          <button type="button" data-testid="session-tea-taste"
            onClick={event => { event.stopPropagation(); onTaste(); }}
            className="tap-target justify-start text-left font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec hover:text-tea-gold-lt">
            Taste
          </button>
        ) : by ? (
          <span className="font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec" data-testid="brought-by">Brought by {by}</span>
        ) : undefined}
        trailing={sale && href ? (
          <TeaWeighControl item={{ ...sale, name: identity.name }} preferredGrams={50} formatPrice={shopPrice.symbolTotal}
            href={href} count={count ?? (sale.exactPackPriceUsd == null ? 'weigh' : 'pack')} />
        ) : ask ? <AskAboutTea name={identity.name} ask={ask} by={by} price={price} /> : undefined}
      />
    </div>
  );
}

/** A typed name on the shop list's plate, so a list of plates reads as one; it opens its Wisdom page where it has one. */
function NameTeaPlate({ tea, photoLook }: { tea: PublicSessionTea; photoLook: TeaPhotoLook }) {
  const navigate = useNavigate();
  const wisdom = tea.wisdom;
  return (
    <div data-testid="session-tea-row" data-tea-kind="name">
      <TeaLedgerRow item={{ name: tea.name, year: '', type: '', origin: '' }} showType={false} saved={false} photoLook={photoLook}
        mark={<TeaCup aria-hidden="true" className="h-5 w-5 text-tea-text-sec" strokeWidth={1.25} />}
        onOpen={wisdom ? () => navigate(wisdom) : undefined} openLabel={`Open ${tea.name}`}
        trailing={tea.ask ? <AskAboutTea name={tea.name} ask={tea.ask} /> : undefined} />
    </div>
  );
}

/** One poured tea, in the order it was poured. */
export function SessionTeaRow({ tea, onOpen, onTaste, photoLook }: {
  tea: PublicSessionTea; onOpen?: () => void; onTaste?: () => void; photoLook?: TeaPhotoLook;
}) {
  if (tea.kind === 'name' && photoLook) return <NameTeaPlate tea={tea} photoLook={photoLook} />;
  if (tea.kind === 'name') {
    return (
      <div data-testid="session-tea-row" data-tea-kind="name" className="tea-ledger-row -mx-4 border-b border-tea-border px-4">
        <div className="flex min-h-tap items-center gap-2 py-3 sm:gap-2.5">
          {/* An empty plate keeps the name in line with the rows that have one. */}
          <span className="tea-save-tile invisible shrink-0" aria-hidden="true" />
          <h3 className="min-w-0 flex-1 break-words font-display text-ui-18 font-medium leading-tight text-tea-text lg:text-ui-20">
            {tea.wisdom ? <Link to={tea.wisdom} className="hover:text-tea-gold">{tea.name}</Link> : tea.name}
          </h3>
          {tea.ask && <AskAboutTea name={tea.name} ask={tea.ask} />}
        </div>
      </div>
    );
  }
  const sale = tea.offer ? sessionOfferItem(tea.offer.product) : null;
  return (
    <SaleTeaRow
      identity={{ name: tea.name, year: tea.year ?? '', type: tea.type ?? '', origin: tea.place ?? '' }}
      sale={sale}
      href={tea.href ?? tea.wisdom ?? null}
      count={tea.offer?.count}
      onOpen={onOpen}
      onTaste={onTaste}
      ask={tea.offer ? undefined : tea.ask}
      by={tea.by}
      price={tea.offer ? undefined : tea.price}
      photoLook={photoLook}
    />
  );
}

const CARD_ACTION = 'tap-target flex min-h-tap items-center justify-center gap-2 font-sans text-ui-14 text-tea-text hover:bg-tea-accent-sub hover:text-tea-gold-lt';

/**
 * One poured tea as a porcelain card (Tea table, Adrian 2026-12-15, "porcelain
 * cards"): its picture, name and characters, and under a hairline the three
 * things someone who sat might want: Taste (the tea's page at its tasting),
 * Save (Likes, held for a collection, as the shop's Save) and Order (the
 * shop's own page; for a tea a pourer offered, their WhatsApp). No price on
 * the card: it is on the tea's page. A tap on the name opens the tea.
 */
export function SessionTeaCard({ tea, onOpen, onTaste }: { tea: PublicSessionTea; onOpen?: () => void; onTaste?: () => void }) {
  const favorites = useAppStore(state => state.favoriteTeas);
  const toggleFavorite = useAppStore(state => state.toggleFavoriteTea);
  const sale = tea.kind === 'tea' && tea.offer ? sessionOfferItem(tea.offer.product) : null;
  const saved = Boolean(sale && favorites.includes(sale.id));
  const picture = sale?.image ? mediaUrl(sale.image) : null;
  const sub = sale?.chineseName || (tea.kind === 'tea' ? [tea.type, tea.place].filter(Boolean).join(' · ') : '');
  const first = tea.by?.split(/\s+/)[0];
  const order = sale && onOpen
    ? <button type="button" className={CARD_ACTION} onClick={onOpen} data-testid="session-tea-order"><ShoppingBag aria-hidden="true" className="h-4 w-4 text-tea-gold" strokeWidth={1.5} />Order</button>
    : tea.ask
      ? <a className={CARD_ACTION} target="_blank" rel="noreferrer" data-testid="ask-about-tea"
          href={askAboutTeaUrl(tea.ask, tea.name, tea.by, !!tea.price)}>
          <ShoppingBag aria-hidden="true" className="h-4 w-4 text-tea-gold" strokeWidth={1.5} />{first ? `Ask ${first}` : 'Ask about it'}
        </a>
      : null;
  const actions = [
    onTaste ? <button key="taste" type="button" className={CARD_ACTION} onClick={onTaste} data-testid="session-tea-taste"><TeaCup aria-hidden="true" className="h-4 w-4 text-tea-gold" strokeWidth={1.5} />Taste</button> : null,
    sale ? (
      <SaveCollectionPicker key="save" productId={sale.id} name={tea.name}>
        {hold => (
          <button {...hold.props} type="button" className={CARD_ACTION} aria-pressed={saved} data-testid="session-tea-save"
            onClick={() => { if (hold.swallowClick()) return; toggleFavorite(sale.id); hold.afterTap(saved); }}>
            <Heart aria-hidden="true" className="h-4 w-4 text-tea-gold" strokeWidth={1.5} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Kept' : 'Keep'}
          </button>
        )}
      </SaveCollectionPicker>
    ) : null,
    order ? <span key="order" className="contents">{order}</span> : null,
  ].filter(Boolean);
  const title = (
    <>
      <span className="block break-words font-display text-ui-20 leading-tight text-tea-text">{tea.name}</span>
      {sub && <span className="mt-0.5 block break-words font-body text-ui-14 text-tea-text-sec">{sub}</span>}
    </>
  );
  return (
    <div data-testid="session-tea-card" data-tea-ledger-row="" className="overflow-hidden rounded-md border border-tea-border bg-tea-surface">
      <div className="flex items-center gap-4 p-3">
        <span className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-tea-border bg-tea-elevated" aria-hidden="true">
          {picture && <img src={picture} alt="" loading="lazy" className="h-full w-full object-cover" />}
        </span>
        {onOpen ? <button type="button" onClick={onOpen} className="block min-h-tap min-w-0 flex-1 text-left hover:text-tea-gold">{title}</button>
          : tea.kind === 'name' && tea.wisdom ? <Link to={tea.wisdom} className="min-w-0 flex-1">{title}</Link>
          : <span className="min-w-0 flex-1">{title}</span>}
      </div>
      {actions.length > 0 && (
        <div className={`grid border-t border-tea-border ${actions.length === 3 ? 'grid-cols-3' : actions.length === 2 ? 'grid-cols-2' : 'grid-cols-1'} [&>*+*]:border-l [&>*+*]:border-tea-border`}>
          {actions}
        </div>
      )}
      <div data-save-slot="" className="px-3" />
    </div>
  );
}
