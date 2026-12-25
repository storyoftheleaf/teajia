import React from 'react';
import { AlcoveCard } from './AlcoveCard';
import { TeawareProductContent } from './TeawareProductContent';
import { AlcoveCarouselShell, AlcoveCloseButton } from './alcove/AlcoveCarouselShell';
import type { InventoryItem } from '../../types';

function CollectionCard(props: React.ComponentProps<typeof AlcoveCard>) {
  if (props.item.category === 'ware' && props.linkFooter === undefined) {
    return <TeawareProductContent item={props.item} onAddToCart={props.onAddToCart} layout="card" />;
  }
  return <AlcoveCard {...props} />;
}

interface AlcoveModalProps {
  item: InventoryItem | null;
  items: InventoryItem[];
  onClose: () => void;
  onAddToCart?: (item: InventoryItem, qty: number, total: number) => void;
  onItemChange?: (item: InventoryItem) => void;
  onTermClick?: (termId: string, categoryId: string) => void;
  onTaste?: (item: InventoryItem) => void;
  onEditProductTasting?: (item: InventoryItem) => void;
  isAdmin?: boolean;
  /** A private link's own footer and writing for the focused tea (see AlcoveCard). */
  linkFooter?: (item: InventoryItem) => React.ReactNode;
}

/**
 * The tea carousel. Every carousel behaviour lives in `AlcoveCarouselShell`;
 * this file is the card, its four editorial callbacks, and the breakpoint
 * sizing the tea card needs and the teaware card does not.
 *
 * The shell's defaults are this modal's values, so nothing here restates a
 * scrim, a z-layer, a peek opacity or an arrow treatment.
 */
export const AlcoveModal: React.FC<AlcoveModalProps> = ({
  item,
  items,
  onClose,
  onAddToCart,
  onItemChange,
  onTermClick,
  onTaste,
  onEditProductTasting,
  isAdmin,
  linkFooter,
}) => (
  <AlcoveCarouselShell
    item={item}
    items={items}
    onClose={onClose}
    onItemChange={onItemChange}
    ariaLabelledBy={item ? `alcove-title-${item.id}` : undefined}
    slotClassName="pb-nav"
    slotStyle={{ width: '100%', height: '100%' }}
    renderPeek={(peeked) => <CollectionCard key={peeked.id} item={peeked} onClose={() => {}} linkFooter={linkFooter ? null : undefined} />}
    renderCard={(focused) => (
      <>
        <style>{`
          @media (min-width: 768px) {
            [data-alcove-card-wrapper] {
              width: min(480px, 85vw);
              max-height: min(90dvh, 780px);
            }
          }
        `}</style>
        <div data-alcove-card-wrapper className="relative h-full w-full md:rounded-[3px] overflow-hidden">
          <CollectionCard
            key={focused.id}
            item={focused}
            onAddToCart={onAddToCart}
            onClose={onClose}
            onTermClick={onTermClick}
            onTaste={onTaste}
            onEditProductTasting={onEditProductTasting}
            isAdmin={isAdmin}
            linkFooter={linkFooter ? linkFooter(focused) : undefined}
          />
          <AlcoveCloseButton onClose={onClose} />
        </div>
      </>
    )}
  />
);
