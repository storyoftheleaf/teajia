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
 * Welcome back (UX upgrade 3, Adrian chose it "super minimal", 2026-11-29):
 * someone signed in who has bought before sees one quiet line above the
 * opener: their name, the teas on their last invoice, and Same again, which
 * puts each tea still on the shelf into the order at last time's weight.
 * Nobody new sees anything. No counts, no nudge.
 */
export const HomeWelcomeBack: React.FC<{ className?: string; onAddToOrder?: AddToOrder }> = ({ className = '', onAddToOrder }) => {
  const authUser = useAppStore(s => s.authUser);
  const { teas } = useMyBoughtTeas();
  const { inventory } = useInventory();
  const [added, setAdded] = React.useState(false);
  const last = lastOrderTeas(teas.filter(tea => tea.unit === 'g'));
  if (!authUser || last.length === 0) return null;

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

  return (
    <section aria-label="Welcome back" data-testid="home-welcome-back" className={`font-body text-ui-14 text-tea-text-sec ${className}`}>
      <p className="text-balance">
        <span className="font-display text-ui-20 italic text-tea-text">{firstName ? `Welcome back, ${firstName}.` : 'Welcome back.'}</span>{' '}
        {last.map((tea, i) => (
          <React.Fragment key={tea.product_id}>
            {i > 0 && ', '}
            <Link to={buildPublicProductHref({ id: tea.product_id }, DEFAULT_PUBLIC_STORE_SLUG)} className="hover:text-tea-gold">{tea.tea.name}</Link>
          </React.Fragment>
        ))}
        {'. '}
        {onShelf.length > 0 && onAddToOrder && (added
          ? <span role="status" className="italic text-tea-gold">In your order</span>
          : <button type="button" onClick={sameAgain} className="tap-target -my-3 italic text-tea-gold hover:text-tea-gold-lt">Same again</button>)}
      </p>
    </section>
  );
};
