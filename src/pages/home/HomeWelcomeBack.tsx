import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api, type OrderJourney } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { boughtTeaHref, useMyBoughtTeas, type BoughtTea } from '../../lib/myBoughtTeas';
import { useInventory } from '../../context/InventoryContext';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { buildPublicProductHref, DEFAULT_PUBLIC_STORE_SLUG } from '../../lib/publicProductNavigation';
import type { InventoryItem } from '../../types';
import { MY_SEATS_KEY, type MySeat } from '../../lib/mySeatsTypes';
import { fetchMySeats } from '../../lib/mySeatsApi';
import { dayWords } from '../../components/AccountPanel/ledger/ledgerParts';

export type AddToOrder = (item: InventoryItem, grams: number, totalUsd: number) => void;

/** The teas on the person's newest invoice: those whose latest invoice is the newest of all. */
export function lastOrderTeas(teas: BoughtTea[]): BoughtTea[] {
  const newest = teas.reduce<BoughtTea | null>((best, tea) => (
    !best || (tea.last_bought_at ?? '') > (best.last_bought_at ?? '') ? tea : best
  ), null);
  const invoice = newest?.invoice_numbers[0];
  if (!newest || !invoice) return newest ? [newest] : [];
  return teas.filter(tea => tea.invoice_numbers[0] === invoice);
}

/** Placeholder, Adrian to name. */
export const ORDER_AGAIN_LABEL = 'Order these again';

/** One tea the welcome names: its words, its page, and its picture when it has one. */
interface NowTea { key: string; name: string; href: string | null; image: string | null; grams: number | null }

/** The stages of an order that are still happening. A sent or closed order is the past: the welcome falls back to the teas themselves. */
type LiveStage = Exclude<OrderJourney['stage'], 'sent' | 'closed'>;

/**
 * What the person is doing right now, the first of these that is true:
 * teas waiting in their order, an order on its way through the shop, or the
 * teas they last took home.
 */
type Now =
  | { kind: 'cart'; teas: NowTea[] }
  | { kind: 'order'; stage: LiveStage; teas: NowTea[] }
  | { kind: 'last'; teas: NowTea[] };

/** The kicker over the person's next held seat. Placeholder, Adrian to name. */
export const NEXT_SEAT_LABEL = 'Your next seat';

/** The few words for each state. Placeholders, Adrian to name. */
const STATE_WORDS: Record<'cart' | 'last' | LiveStage, string> = {
  cart: 'In your order now',
  received: 'Your request is with us',
  confirmed: 'Being put together for you',
  awaiting_payment: 'Ready for you to pay',
  part_paid: 'Part paid',
  paid: 'Paid, and being prepared',
  last: 'Last on your table',
};

const stateWords = (now: Now) => STATE_WORDS[now.kind === 'order' ? now.stage : now.kind];

const boughtAsNow = (tea: BoughtTea): NowTea => ({
  key: tea.product_id,
  name: tea.tea.name,
  href: boughtTeaHref(tea),
  image: tea.tea.image_url || null,
  grams: tea.unit === 'g' ? tea.last_quantity : null,
});

/** The plain way to act: gold serif words with an arrow, a full-height tap, no box. */
const PLAIN_ACTION = 'group inline-flex whitespace-nowrap min-h-tap items-center gap-2 font-display text-tea-gold transition-colors duration-300 hover:text-tea-gold-lt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/40 focus-visible:ring-offset-2 focus-visible:ring-offset-tea-bg';
/** The cover's own kicker: small spaced gold capitals. */
const KICKER = 'font-sans text-ui-10 leading-[1.5] uppercase tracking-[0.14em] text-tea-gold';
const NAME_LINK = 'transition-colors duration-300 hover:text-tea-gold focus-visible:outline-none focus-visible:text-tea-gold';

/** Everything the welcome reads, gathered once. */
function useWelcome(onAddToOrder?: AddToOrder) {
  const authUser = useAppStore(s => s.authUser);
  const cart = useAppStore(s => s.publicCart);
  const sellerCart = useAppStore(s => s.sellerCart);
  const openOrder = useAppStore(s => s.setIsCartOpen);
  const { teas } = useMyBoughtTeas();
  const { inventory } = useInventory(Boolean(authUser));
  const [added, setAdded] = React.useState(false);
  // The same read the order history page makes, under the same key.
  const { data: orderData } = useQuery({
    queryKey: ['me', 'orders'],
    queryFn: () => api.me.orders(),
    enabled: Boolean(authUser),
    staleTime: 60_000,
    retry: false,
  });
  // The person's own seats: the same read, under the same key, as the Ledger's "Your next seat".
  const { data: seatData } = useQuery({
    queryKey: MY_SEATS_KEY,
    queryFn: fetchMySeats,
    enabled: Boolean(authUser),
    staleTime: 60_000,
    retry: false,
  });
  const nextSeat: MySeat | null = authUser ? seatData?.next?.[0] ?? null : null;

  const last = lastOrderTeas(teas.filter(tea => tea.unit === 'g'));
  const onShelf = last
    .map(tea => ({ tea, item: inventory.find(item => item.id === tea.product_id && item.category === 'tea' && (item.stock_g ?? 0) > 0) }))
    .filter((row): row is { tea: BoughtTea; item: InventoryItem } => Boolean(row.item));
  const orderAgain = () => {
    if (!onAddToOrder) return;
    for (const { tea, item } of onShelf) {
      const quote = teaPurchaseQuote(item, tea.last_quantity);
      if (quote) onAddToOrder(item, quote.grams, quote.totalUsd);
    }
    setAdded(true);
  };

  // The newest order that is still happening, and the teas the person's invoices say are on it.
  const liveOrder = (orderData?.orders ?? [])
    .filter(order => order.journey && order.journey.stage !== 'sent' && order.journey.stage !== 'closed')
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];

  let now: Now | null = null;
  if (cart.length + sellerCart.length > 0) {
    const fromSellers = sellerCart.map(line => ({ key: line.packId, name: line.name, href: buildPublicProductHref({ id: line.productId, slug: line.slug }), image: line.image || null, grams: null }));
    now = { kind: 'cart', teas: [...cart.map(line => ({ key: line.lineKey ?? line.id, name: line.name, href: line.category === 'tea' ? buildPublicProductHref({ id: line.id }, line.storeSlug || DEFAULT_PUBLIC_STORE_SLUG) : null, image: line.image || null, grams: line.category === 'tea' ? line.quantityGrams : null })), ...fromSellers] };
  } else if (liveOrder?.journey) {
    const onIt = teas.filter(tea => tea.invoice_numbers.includes(liveOrder.invoice_number));
    now = { kind: 'order', stage: liveOrder.journey.stage as LiveStage, teas: onIt.map(boughtAsNow) };
  } else if (last.length > 0) {
    now = { kind: 'last', teas: last.map(boughtAsNow) };
  }

  /** The one thing to do next: gold words and an arrow, no box. */
  const action = (size: string): React.ReactNode => {
    if (!now) return null;
    const cls = `${PLAIN_ACTION} ${size}`;
    const words = (text: string) => <>{text}<ArrowRight aria-hidden="true" strokeWidth={1.25} className="h-[1em] w-[1em] shrink-0 transition-transform duration-300 group-hover:translate-x-1" /></>;
    if (now.kind === 'cart') return <button type="button" onClick={() => openOrder(true)} className={cls}>{words('Open your order')}</button>;
    if (now.kind === 'order') return <Link to="/account/orders" className={cls}>{words('See your order')}</Link>;
    if (onShelf.length === 0 || !onAddToOrder) return null;
    return added
      ? <span role="status" className={`inline-flex min-h-tap items-center font-display text-tea-text-sec ${size}`}>In your order</span>
      : <button type="button" onClick={orderAgain} className={cls}>{words(ORDER_AGAIN_LABEL)}</button>;
  };

  return { authUser, now, action, nextSeat };
}

/**
 * Your teas, right under the cover for a returning buyer, as a line of type
 * (Adrian, 2026-11-29, chose look 3 of three: "Look three is good"). No box,
 * no picture, no italics: what is happening now in the cover's gold capitals,
 * the teas' names in full as one centred serif sentence, and the one way to
 * act under it as gold words with an arrow. A seat the person holds at a
 * table follows as one line, or stands alone when there are no teas to show.
 * The account icon stays a person; signed out, or with nothing to show,
 * there is no row.
 */
export const HomeYourTeas: React.FC<{ onAddToOrder?: AddToOrder; className?: string }> = ({ onAddToOrder, className = '' }) => {
  const { authUser, now, action, nextSeat } = useWelcome(onAddToOrder);
  if (!authUser || (!now && !nextSeat)) return null;
  return (
    <section aria-label="Your teas" data-testid="home-your-teas" className={className}>
      <div className="flex flex-col items-center border-b border-tea-border pb-3 pt-5 text-center lg:pb-5 lg:pt-7">
        {now && (
          <>
            <p className={KICKER}>{stateWords(now)}</p>
            <p className="mt-1.5 max-w-[36ch] font-display text-ui-15 font-light leading-[1.25] text-tea-text lg:max-w-[52ch] lg:text-ui-20" style={{ textWrap: 'balance' }}>
              {now.teas.map((tea, i) => (
                <React.Fragment key={tea.key}>
                  {i > 0 && (i === now.teas.length - 1 ? <span className="text-tea-text-sec"> and </span> : ', ')}
                  {tea.href ? <Link to={tea.href} className={NAME_LINK}>{tea.name}</Link> : <span>{tea.name}</span>}
                </React.Fragment>
              ))}
            </p>
            <p className="mt-1 lg:mt-2">{action('text-ui-13')}</p>
          </>
        )}
        {nextSeat && <NextSeatLine seat={nextSeat} />}
      </div>
    </section>
  );
};

/** The next seat: the Ledger's own address for it, its title in serif, and its day. */
function NextSeatLine({ seat }: { seat: MySeat }) {
  const day = dayWords(seat.event_date, seat.timezone);
  return (
    <p data-testid="home-next-seat" className="mt-1 flex flex-wrap items-center justify-center gap-x-2 text-ui-13 text-tea-text-sec lg:mt-2">
      <span className={KICKER}>{NEXT_SEAT_LABEL}</span>
      <Link to={`/event/${encodeURIComponent(seat.slug)}`} className={`inline-flex min-h-tap items-center font-display text-ui-15 text-tea-text ${NAME_LINK}`}>{seat.title}</Link>
      {day && <time dateTime={seat.event_date}>{day}</time>}
    </p>
  );
}
