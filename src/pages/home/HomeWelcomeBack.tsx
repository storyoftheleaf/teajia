import React from 'react';
import { Link } from 'react-router-dom';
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

/**
 * Welcome back (UX upgrade 3, 2026-11-29; Adrian the same day: "only two
 * lines", "the top work out significantly better"). The greeting is the
 * opener's own line above the headline, not a strip over it: someone signed in
 * who has bought before reads their name where the kicker stands, a hairline
 * running to Same again, and under it the teas on their last invoice, each a
 * link to its page. Same again puts each tea still on the shelf into the order
 * at last time's weight. Two lines at every width: the names keep to one line.
 * Anyone else gets `children`, the kicker as it was. No counts, no nudge.
 */
/** Whether this person is greeted as a returning buyer: signed in, with a last invoice to show. */
export function useReturningBuyer(): boolean {
  const authUser = useAppStore(s => s.authUser);
  const { teas } = useMyBoughtTeas();
  return Boolean(authUser) && lastOrderTeas(teas.filter(tea => tea.unit === 'g')).length > 0;
}

export const HomeWelcomeBack: React.FC<{
  className?: string;
  /** The opener's kicker type, so the greeting is set exactly as the line it stands in for. */
  kickerClassName?: string;
  onAddToOrder?: AddToOrder;
  children?: React.ReactNode;
}> = ({ className = '', kickerClassName = '', onAddToOrder, children }) => {
  const authUser = useAppStore(s => s.authUser);
  const { teas } = useMyBoughtTeas();
  const { inventory } = useInventory();
  const [added, setAdded] = React.useState(false);
  const last = lastOrderTeas(teas.filter(tea => tea.unit === 'g'));
  if (!authUser || last.length === 0) return <>{children}</>;

  const onShelf = last
    .map(tea => ({ tea, item: inventory.find(item => item.id === tea.product_id && item.category === 'tea' && (item.stock_g ?? 0) > 0) }))
    .filter((row): row is { tea: BoughtTea; item: InventoryItem } => Boolean(row.item));
  const sameAgain = () => {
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
    <section aria-label="Welcome back" data-testid="home-welcome-back" className={`w-fit max-w-full ${className}`}>
      <p className="flex items-center gap-3">
        <span title={greeting} className={`min-w-0 truncate ${kickerClassName}`}>{greeting}</span>
        <span aria-hidden="true" className="h-0 min-w-6 flex-1 border-t border-tea-border" />
        {onShelf.length > 0 && onAddToOrder && (added
          ? <span role="status" className={again}>In your order</span>
          : <button type="button" onClick={sameAgain} className={`tap-target -my-3 transition-colors duration-300 hover:text-tea-gold-lt ${again}`}>Same again</button>)}
      </p>
      <p className="mt-1 truncate font-display text-ui-20 italic text-tea-text-sec">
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
