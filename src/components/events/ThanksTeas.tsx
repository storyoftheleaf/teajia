import { Link } from 'react-router-dom';
import type { PublicSessionTea } from '../../../shared/sessionTea';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { rememberOrderVia, withOrderVia } from '../../lib/orderVia';
import type { InventoryItem } from '../../types';
import { SessionTeas } from '../sessions/SessionTeas';

type ThanksTea = { id: string; name: string; path?: string | null };

/**
 * The teas served, on the thank-you: the shop's own rows with the shop's Save
 * plate, Taste and the shop's own page, as on the sit link. A recap the shop's
 * reader could not resolve keeps the plain names.
 */
export function ThanksTeas({ teas, served, thanksRef, onAddToCart }: {
  teas: ThanksTea[];
  served?: PublicSessionTea[];
  thanksRef?: string | null;
  onAddToCart?: (item: InventoryItem, grams: number, totalUsd: number) => void;
}) {
  if (teas.length === 0 && !served?.length) return null;

  return (
    <section aria-labelledby="after-sit-teas" className="border-t border-tea-border pt-3">
      <h2 id="after-sit-teas" className={TYPOGRAPHY_CLASSES.h2}>Teas served</h2>
      {served?.length ? (
        <SessionTeas privateRecap teas={served} onAddToCart={onAddToCart} onOpenTea={() => rememberOrderVia(thanksRef)} />
      ) : (
        <ul className={`${TYPOGRAPHY_CLASSES.body} mt-2 grid gap-1`}>
          {teas.map(tea => (
            <li key={tea.id} className="min-w-0 break-words">
              {tea.path ? (
                <Link className={TYPOGRAPHY_CLASSES.link} to={withOrderVia(tea.path, thanksRef)} state={{ fromSit: true }}
                  onClick={() => rememberOrderVia(thanksRef)}>{tea.name}</Link>
              ) : tea.name}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
