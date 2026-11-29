import React from 'react';
import { Link } from 'react-router-dom';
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
export const SIGNED_OUT_QUESTION = 'Already a member?';
/** Placeholder, Adrian to name. */
export const SIGN_IN_LABEL = 'Sign in';

/** The slight box: a quiet panel with a hairline, high in the opener's column on the desktop. */
const BOX = 'mb-6 w-fit max-w-full rounded-md border border-tea-border bg-tea-surface px-4 lg:absolute lg:top-10 lg:mb-0 lg:max-w-md';

/** Whether this person is greeted as a returning buyer: signed in, with a last invoice to show. */
export function useReturningBuyer(): boolean {
  const authUser = useAppStore(s => s.authUser);
  const { teas } = useMyBoughtTeas();
  return Boolean(authUser) && lastOrderTeas(teas.filter(tea => tea.unit === 'g')).length > 0;
}

/**
 * The welcome to the site (UX upgrade 3, 2026-11-29). Adrian the same day:
 * "only two lines", then "more of a slight box, obviously, separate", "high on
 * the desktop... a welcoming back to the site. It shouldn't be on top of the
 * tea table info", and signed out "already member login, something minimal and
 * clean and easy". So it is one slight box of its own, apart from the headline:
 * on the phone above the opener's words, on the desktop at the top of the
 * opener's column while the headline keeps its place. Someone signed in who
 * has bought before reads their name and, under it, the teas on their last
 * invoice, each a link to its page; the action puts each tea still on the
 * shelf into the order at last time's weight. Two lines at every width: the
 * names keep to one line. Signed out, the box is one line, the way in. Signed
 * in with nothing bought yet, there is no box. No counts, no nudge.
 */
export const HomeWelcomeBack: React.FC<{ onAddToOrder?: AddToOrder }> = ({ onAddToOrder }) => {
  const authUser = useAppStore(s => s.authUser);
  const { teas } = useMyBoughtTeas();
  const { inventory } = useInventory();
  const [added, setAdded] = React.useState(false);
  // A token on this device means signed in, even before the account has loaded: no sign-in box flashes for them.
  const hasToken = useSignedIn();

  if (!authUser) {
    if (hasToken) return null;
    return (
      <p data-testid="home-sign-in" className={`${BOX} font-display text-ui-18 text-tea-text-sec`}>
        <Link to={authPagePath('signin', '/')} className="tap-target group gap-2">
          <span>{SIGNED_OUT_QUESTION}</span>
          <span className="italic text-tea-gold transition-colors duration-300 group-hover:text-tea-gold-lt">{SIGN_IN_LABEL}</span>
        </Link>
      </p>
    );
  }

  const last = lastOrderTeas(teas.filter(tea => tea.unit === 'g'));
  if (last.length === 0) return null;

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
  const firstName = authUser.name?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Welcome back, ${firstName}` : 'Welcome back';
  const again = 'shrink-0 font-display text-ui-18 italic leading-none text-tea-gold';

  return (
    <section aria-label="Welcome back" data-testid="home-welcome-back" className={`${BOX} py-3`}>
      <p className="flex items-center justify-between gap-5">
        <span title={greeting} className="min-w-0 truncate font-display text-ui-18 text-tea-text">{greeting}</span>
        {onShelf.length > 0 && onAddToOrder && (added
          ? <span role="status" className={again}>In your order</span>
          : <button type="button" onClick={orderAgain} className={`tap-target -my-3 transition-colors duration-300 hover:text-tea-gold-lt ${again}`}>{ORDER_AGAIN_LABEL}</button>)}
      </p>
      <p className="mt-1 truncate font-display text-ui-18 italic text-tea-text-sec">
        {last.map((tea, i) => (
          <React.Fragment key={tea.product_id}>
            {i > 0 && <span aria-hidden="true" className="text-tea-gold">{' · '}</span>}
            <Link to={buildPublicProductHref({ id: tea.product_id }, DEFAULT_PUBLIC_STORE_SLUG)} title={tea.tea.name} className="transition-colors duration-300 hover:text-tea-gold">{tea.tea.name}</Link>
          </React.Fragment>
        ))}
      </p>
    </section>
  );
};
