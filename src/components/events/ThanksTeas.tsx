import { Link } from 'react-router-dom';
import type { PublicSessionTea } from '../../../shared/sessionTea';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { rememberOrderVia, withOrderVia } from '../../lib/orderVia';
import type { InventoryItem } from '../../types';
import { SessionTeas } from '../sessions/SessionTeas';
import { KeepTeaButton } from './KeepTeaButton';

type ThanksTea = {
  id: string;
  name: string;
  path?: string | null;
  kept?: boolean;
};

/**
 * The teas served, on the thank-you. Each is the shop's own row opening the
 * shop's own page (read, taste, save, order), as on the sit link, with Keep
 * this tea beneath it. A recap the shop's reader could not resolve keeps the
 * plain names.
 */
export function ThanksTeas({ teas, served, thanksRef, credential, onAddToCart }: {
  teas: ThanksTea[];
  served?: PublicSessionTea[];
  thanksRef?: string | null;
  credential: string;
  onAddToCart?: (item: InventoryItem, grams: number, totalUsd: number) => void;
}) {
  if (teas.length === 0 && !served?.length) return null;
  const kept = new Map(teas.map(tea => [tea.id, tea.kept === true]));

  return (
    <section aria-labelledby="after-sit-teas" className="border-t border-tea-border pt-3">
      <h2 id="after-sit-teas" className={TYPOGRAPHY_CLASSES.h2}>Teas served</h2>
      {served?.length ? (
        <SessionTeas teas={served} onAddToCart={onAddToCart} onOpenTea={() => rememberOrderVia(thanksRef)}
          under={tea => tea.id && kept.has(tea.id)
            ? <KeepTeaButton credential={credential} teaId={tea.id} kept={kept.get(tea.id) === true} />
            : null} />
      ) : (
        <ul className={`${TYPOGRAPHY_CLASSES.body} mt-2 grid gap-1`}>
          {teas.map(tea => (
            <li key={tea.id} className="flex min-w-0 flex-wrap items-center gap-2">
              {tea.path ? (
                <Link className={`${TYPOGRAPHY_CLASSES.link} min-w-0 break-words`}
                  to={withOrderVia(tea.path, thanksRef)}
                  onClick={() => rememberOrderVia(thanksRef)}>
                  {tea.name}
                </Link>
              ) : (
                <span className="min-w-0 break-words">{tea.name}</span>
              )}
              <KeepTeaButton credential={credential} teaId={tea.id} kept={tea.kept === true} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
