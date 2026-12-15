import { useMemo } from 'react';
import type { PublicSessionTea } from '../../../shared/sessionTea';
import type { InventoryItem } from '../../types';
import { LinkTeaPage } from '../shop/LinkTeaPage';
import { useOpenLinkTea } from '../shop/useOpenLinkTea';
import { SessionTeaRow, sessionOfferItem } from './SessionTeaRow';

type AddToCart = (item: InventoryItem, grams: number, totalUsd: number) => void;

/**
 * The teas of a sit in the shop's own row, exactly as the shop shows them
 * (Adrian, 2026-12-07: "match the page"): the year plate with Save (hold it
 * for collections; Keep folded into it), name, kind and place, the shop's
 * price box, and a quiet Taste. A tap on a sold tea opens the shop's own
 * page over this one, to read, taste and order. Used by the sit link and the
 * after-sit page.
 */
export function SessionTeas({ teas, onAddToCart, onOpenTea, yoursLine = 'Poured at this sit' }: {
  teas: PublicSessionTea[];
  onAddToCart?: AddToCart;
  /** Called as a tea's page opens (the thank-you remembers which sit an order began at). */
  onOpenTea?: () => void;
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
    <div className="mt-3 flex flex-col">
      {teas.map((tea, index) => {
        const id = tea.kind === 'tea' && tea.offer ? sessionOfferItem(tea.offer.product).id : null;
        const openTea = (taste: boolean) => { onOpenTea?.(); if (id) open(id, { taste }); };
        return (
          <SessionTeaRow key={tea.id ?? index} tea={tea}
            onOpen={id ? () => openTea(false) : undefined}
            onTaste={id ? () => openTea(true) : undefined} />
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
