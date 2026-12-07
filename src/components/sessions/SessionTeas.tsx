import { useMemo, type ReactNode } from 'react';
import type { PublicSessionTea } from '../../../shared/sessionTea';
import type { InventoryItem } from '../../types';
import { LinkTeaPage } from '../shop/LinkTeaPage';
import { useOpenLinkTea } from '../shop/useOpenLinkTea';
import { SessionTeaRow, sessionOfferItem } from './SessionTeaRow';

/**
 * The teas of a sit, each the shop's own row: its Save box and, where it is
 * sold, its price. A tea the shop sells opens as the shop's own page over the
 * page, to read about it, taste it and order it (Adrian, 2026-11-27: "a place
 * to read about it and buy it and save it"). Used by the sit link and the
 * after-sit page; `under` adds a line beneath a tea's row (Keep this tea).
 */
export function SessionTeas({ teas, onAddToCart, onOpenTea, under, yoursLine = 'Poured at this sit' }: {
  teas: PublicSessionTea[];
  onAddToCart?: (item: InventoryItem, grams: number, totalUsd: number) => void;
  /** Called as a tea's page opens (the thank-you remembers which sit an order began at). */
  onOpenTea?: () => void;
  under?: (tea: PublicSessionTea) => ReactNode;
  yoursLine?: string;
}) {
  const { openId, open, move, close } = useOpenLinkTea();
  // One entry per product: a tea poured twice is one page, so the arrows never step onto the page already open.
  const sold = useMemo(() => {
    const seen = new Set<string>();
    return teas.flatMap(tea => {
      if (tea.kind !== 'tea' || !tea.offer) return [];
      const item = sessionOfferItem(tea.offer.product);
      if (seen.has(item.id)) return [];
      seen.add(item.id);
      return [item];
    });
  }, [teas]);
  const at = openId ? sold.findIndex(item => item.id === openId) : -1;
  return (
    <div className="mt-3">
      {teas.map((tea, index) => {
        const item = tea.kind === 'tea' && tea.offer ? sessionOfferItem(tea.offer.product) : null;
        const line = under?.(tea);
        return (
          <div key={tea.id ?? index} data-testid="session-tea">
            <SessionTeaRow tea={tea} onOpen={item ? () => { onOpenTea?.(); open(item.id); } : undefined} />
            {line && <div className="flex justify-end border-b border-tea-border py-1">{line}</div>}
          </div>
        );
      })}
      {at >= 0 && (
        <LinkTeaPage
          item={sold[at]}
          onClose={close}
          onAddToCart={onAddToCart}
          yoursLine={yoursLine}
          yoursNav={{
            index: at + 1,
            count: sold.length,
            onPrev: at > 0 ? () => move(sold[at - 1].id) : undefined,
            onNext: at < sold.length - 1 ? () => move(sold[at + 1].id) : undefined,
          }}
        />
      )}
    </div>
  );
}
