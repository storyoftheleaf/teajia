import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, type OrderJourney } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { useMyBoughtTeas, type BoughtTea } from '../../lib/myBoughtTeas';
import { useInventory } from '../../context/InventoryContext';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { buildPublicProductHref, DEFAULT_PUBLIC_STORE_SLUG } from '../../lib/publicProductNavigation';
import type { InventoryItem } from '../../types';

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

/** Whether this person is greeted as a returning buyer: signed in, with a last invoice to show. */
export function useReturningBuyer(): boolean {
  const authUser = useAppStore(s => s.authUser);
  const { teas } = useMyBoughtTeas();
  return Boolean(authUser) && lastOrderTeas(teas.filter(tea => tea.unit === 'g')).length > 0;
}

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
  href: buildPublicProductHref({ id: tea.product_id }, DEFAULT_PUBLIC_STORE_SLUG),
  image: tea.tea.image_url || null,
  grams: tea.unit === 'g' ? tea.last_quantity : null,
});

/** Everything the welcome reads, gathered once. */
function useWelcome(onAddToOrder?: AddToOrder) {
  const authUser = useAppStore(s => s.authUser);
  const cart = useAppStore(s => s.publicCart);
  const openOrder = useAppStore(s => s.setIsCartOpen);
  const { teas } = useMyBoughtTeas();
  const { inventory } = useInventory();
  const [added, setAdded] = React.useState(false);
  // The same read the order history page makes, under the same key.
  const { data: orderData } = useQuery({
    queryKey: ['me', 'orders'],
    queryFn: () => api.me.orders(),
    enabled: Boolean(authUser),
    staleTime: 60_000,
    retry: false,
  });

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
  if (cart.length > 0) {
    now = { kind: 'cart', teas: cart.map(line => ({ key: line.lineKey ?? line.id, name: line.name, href: line.category === 'tea' ? buildPublicProductHref({ id: line.id }, line.storeSlug || DEFAULT_PUBLIC_STORE_SLUG) : null, image: line.image || null, grams: line.category === 'tea' ? line.quantityGrams : null })) };
  } else if (liveOrder?.journey) {
    const onIt = teas.filter(tea => tea.invoice_numbers.includes(liveOrder.invoice_number));
    now = { kind: 'order', stage: liveOrder.journey.stage as LiveStage, teas: onIt.map(boughtAsNow) };
  } else if (last.length > 0) {
    now = { kind: 'last', teas: last.map(boughtAsNow) };
  }

  const linkWords = 'font-display italic text-tea-gold transition-colors duration-300 hover:text-tea-gold-lt';
  /** The one thing to do next. */
  const action = (size: string): React.ReactNode => {
    if (!now) return null;
    const cls = `tap-target shrink-0 whitespace-nowrap ${linkWords} ${size}`;
    if (now.kind === 'cart') return <button type="button" onClick={() => openOrder(true)} className={cls}>Open your order</button>;
    if (now.kind === 'order') return <Link to="/account/orders" className={cls}>See your order</Link>;
    if (onShelf.length === 0 || !onAddToOrder) return null;
    return added
      ? <span role="status" className={`shrink-0 whitespace-nowrap font-display italic text-tea-gold ${size}`}>In your order</span>
      : <button type="button" onClick={orderAgain} className={cls}>{ORDER_AGAIN_LABEL}</button>;
  };

  return { authUser, now, action };
}

/**
 * Your teas, in the contents (Adrian, 2026-11-29: "Be critical, how would a
 * good website do this?" He chose to take the welcome off the cover). The cover
 * stays the brand's alone; a returning buyer finds their teas one scroll down,
 * a row of the contents under the doors, in the doors' columns and hairline:
 * two lines, "Your teas" with what is happening now, then the teas' names and
 * the one action, and the first tea's picture at the right where a door's
 * picture stands, large enough to read (Adrian, 2026-11-29: "2 lines with a
 * bigger thumbnail").
 * Their name sits at the account icon instead of a greeting. Signed out, or
 * with nothing to show, there is no row: the account icon is the way in.
 */
export const HomeYourTeas: React.FC<{ onAddToOrder?: AddToOrder; className?: string }> = ({ onAddToOrder, className = '' }) => {
  const { authUser, now, action } = useWelcome(onAddToOrder);
  if (!authUser || !now) return null;
  const first = now.teas[0];

  return (
    <section aria-label="Your teas" data-testid="home-your-teas" className={className}>
      <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_3.75rem] items-center gap-x-3 border-b border-tea-border py-5 lg:grid-cols-[2.25rem_minmax(0,1fr)_4.5rem] lg:py-7">
        <span aria-hidden="true" />
        <div className="min-w-0">
          <p className="flex min-w-0 items-baseline justify-between gap-x-4">
            <span className="min-w-0 truncate">
              <span className="type-subtitle text-tea-text">Your teas</span>
              <span className="ml-3 hidden font-display text-ui-16 italic text-tea-text-dim sm:inline">{stateWords(now)}</span>
            </span>
            {action('text-ui-16')}
          </p>
          <p className="mt-1 truncate">
              {now.teas.map((tea, i) => (
                <React.Fragment key={tea.key}>
                  {i > 0 && <span aria-hidden="true" className="font-display text-ui-16 text-tea-text-dim">{' · '}</span>}
                  {tea.href
                    ? <Link to={tea.href} title={tea.name} className="font-display text-ui-16 italic text-tea-text-sec transition-colors duration-300 hover:text-tea-gold">{tea.name}</Link>
                    : <span className="font-display text-ui-16 italic text-tea-text-sec">{tea.name}</span>}
                </React.Fragment>
              ))}
          </p>
        </div>
        <span aria-hidden="true" className="flex aspect-square w-full items-center justify-center overflow-hidden bg-tea-surface font-display text-ui-20 italic text-tea-gold">
          {first?.image ? <img src={first.image} alt="" loading="lazy" className="h-full w-full object-cover saturate-[.85]" /> : (first?.name.charAt(0) ?? '')}
        </span>
      </div>
    </section>
  );
};
