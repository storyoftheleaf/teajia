import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, type OrderJourney } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import { useSignedIn } from '../../hooks/useMayHost';
import { useMyBoughtTeas, type BoughtTea } from '../../lib/myBoughtTeas';
import { useInventory } from '../../context/InventoryContext';
import { teaPurchaseQuote } from '../../lib/shopPurchase';
import { buildPublicProductHref, DEFAULT_PUBLIC_STORE_SLUG } from '../../lib/publicProductNavigation';
import { authPagePath } from '../../lib/authNavigation';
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
/** Placeholder, Adrian to name. */
export const SIGN_IN_LABEL = 'Sign in';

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

const firstNameOf = (name?: string | null) => name?.trim().split(/\s+/)[0] || '';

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

  return { authUser, firstName: firstNameOf(authUser?.name), now, action };
}

const KICKER = 'font-sans text-ui-12 uppercase leading-normal tracking-[0.14em] text-tea-gold';

/**
 * The welcome to the site: your teas, set out (Adrian chose this of three on
 * 2026-11-29, "looks really good but it should be way slimmer"). One delicate
 * strip against the very top edge with a hairline under it: the greeting in
 * small capitals, the state in italics, then each tea as a thumbnail the
 * height of a line with its name, and the one action at the right. It reads
 * the live state (useWelcome): teas waiting in the order, an order moving
 * through the shop, or the teas last taken home, which can be ordered again.
 * One row on the desktop, two short lines on a phone; the teas are cut short,
 * never wrapped. Signed out, the strip is one quiet way in for members.
 * Signed in with nothing to show, there is no strip. No counts, no nudge.
 */
export const HomeWelcomeBack: React.FC<{ onAddToOrder?: AddToOrder; edge?: string }> = ({ onAddToOrder, edge = '' }) => {
  const { authUser, firstName, now, action } = useWelcome(onAddToOrder);
  // A token on this device means signed in, even before the account has loaded: no sign-in line flashes for them.
  const hasToken = useSignedIn();
  const strip = `${edge} border-b border-tea-border px-6 sm:px-10`;

  if (!authUser) {
    if (hasToken) return null;
    return (
      <p data-testid="home-sign-in" className={`${strip} flex items-center justify-between gap-x-4`}>
        <span className={KICKER}>Members</span>
        <Link to={authPagePath('signin', '/')} className="tap-target -my-1 min-w-0 font-display text-ui-16 text-tea-text-sec transition-colors duration-300 hover:text-tea-text">
          <span className="truncate">Your teas are kept here.</span><span className="ml-2 shrink-0 italic text-tea-gold">{SIGN_IN_LABEL}</span>
        </Link>
      </p>
    );
  }
  if (!now) return null;

  return (
    <section aria-label="Welcome back" data-testid="home-welcome-back" className={`${strip} flex flex-wrap items-center gap-x-5 pb-2 lg:flex-nowrap lg:pb-0`}>
      <p className={`${KICKER} min-w-0 flex-1 truncate lg:flex-none`}>{firstName ? `Welcome back, ${firstName}` : 'Welcome back'}</p>
      <p className="order-last w-full min-w-0 truncate font-display text-ui-16 text-tea-text lg:order-none lg:w-auto lg:flex-1">
        <span className="italic">{stateWords(now)}</span>
        {now.teas.map(tea => {
          const inner = (
            <>
              <span className="mr-2 inline-flex h-5 w-5 items-center justify-center overflow-hidden bg-tea-surface align-middle text-ui-12 italic text-tea-gold">
                {tea.image ? <img src={tea.image} alt="" loading="lazy" className="h-full w-full object-cover" /> : tea.name.charAt(0)}
              </span>
              <span className="align-middle transition-colors duration-300 group-hover:text-tea-gold">{tea.name}</span>
              {tea.grams !== null && <span className="ml-2 hidden align-middle font-sans text-ui-12 tracking-wide text-tea-text-sec lg:inline">{tea.grams} g</span>}
            </>
          );
          return tea.href
            ? <Link key={tea.key} to={tea.href} title={tea.name} className="group ml-3 lg:ml-6">{inner}</Link>
            : <span key={tea.key} className="group ml-3 lg:ml-6">{inner}</span>;
        })}
      </p>
      {action('-my-1 text-ui-16')}
    </section>
  );
};
