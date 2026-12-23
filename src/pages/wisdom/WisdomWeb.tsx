/**
 * The Wisdom web drawn as a stem with lanes (Adrian, 2026-12-23, ideas 2 and 5 of
 * the map, the look of the round-two pictures): one tea, page or country in the
 * middle, its named ties beside it, each tie's line telling what it means. The
 * same part is the corner on a tea or Wisdom page (`WebCorner`) and the walking
 * view on the map (`/wisdom/map`), where a tap moves the middle instead of
 * leaving.
 */
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { usePublicProducts } from '../../hooks/usePublicProducts';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { TIE_KINDS, labelOf, mapHref, tiesOf, type ShopTea, type TieGroup, type TieKind, type WebNode } from '../../wisdom/web';
import { LABEL } from './frame';

/** The public shop's teas by product id, named and linked the way the shop names them. */
export function useWebShop(): Map<string, ShopTea> {
  const { data: products } = usePublicProducts();
  return useMemo(() => new Map((products ?? []).map(product => [product.id, {
    id: product.id,
    name: product.givenName || product.productName,
    href: buildPublicProductHref(product),
  }])), [products]);
}

const LEFT: TieKind[] = ['sits-in', 'found-on', 'found-here'];
const LINE: Record<'solid' | 'double' | 'dotted', string> = {
  solid: 'border-solid',
  double: 'border-double',
  dotted: 'border-dotted',
};

/** A tie's line as a short sample, for the key under the map. */
export const TieSample: React.FC<{ kind: TieKind }> = ({ kind }) => (
  <span aria-hidden className={`inline-block w-6 align-middle border-t-[3px] border-tea-text-dim ${LINE[TIE_KINDS[kind].line]}`} />
);

const Lane: React.FC<{
  group: TieGroup;
  side: 'left' | 'right';
  limit: number;
  walk: boolean;
  centre: string;
  trail?: string[];
}> = ({ group, side, limit, walk, centre, trail }) => {
  const shown = group.nodes.slice(0, limit);
  const more = group.nodes.length - shown.length;
  const edge = side === 'left' ? 'border-r-[3px] pr-3 text-right' : 'border-l-[3px] pl-3 text-left';
  return (
    <div className={`border-tea-text-dim ${LINE[TIE_KINDS[group.kind].line]} ${edge}`}>
      <div className={LABEL}>{TIE_KINDS[group.kind].label}</div>
      <ul className="mt-1 space-y-1">
        {shown.map(node => (
          <li key={node.id}>
            <NodeLink node={node} walk={walk} trail={trail} />
          </li>
        ))}
        {more > 0 && (
          <li>
            <Link to={mapHref(centre)} className="font-sans text-ui-13 text-tea-text-sec hover:text-tea-gold transition-colors">
              {more} more
            </Link>
          </li>
        )}
      </ul>
    </div>
  );
};

/** One name in a lane: on the map it moves the middle; elsewhere it opens its own page. */
const NodeLink: React.FC<{ node: WebNode; walk: boolean; trail?: string[] }> = ({ node, walk, trail }) => {
  const to = walk ? mapHref(node.id) : node.href ?? mapHref(node.id);
  return (
    <Link to={to} state={walk && trail ? { trail } : undefined} className="font-display text-ui-15 leading-snug text-tea-text hover:text-tea-gold transition-colors">
      {node.label}
    </Link>
  );
};

/**
 * The stem: the middle and its lanes. `walk` makes every name move the middle
 * (the map); without it names open their pages and "Open the map" leads on.
 */
export const WebStem: React.FC<{
  at: string;
  shop: Map<string, ShopTea>;
  walk?: boolean;
  limit?: number;
  middle?: React.ReactNode;
  /** On the map: where the walk has been, ending with this middle, carried to the next step. */
  trail?: string[];
}> = ({ at, shop, walk = false, limit = 5, middle, trail }) => {
  const groups = useMemo(() => tiesOf(at, shop), [at, shop]);
  if (!groups.length) return null;
  const left = groups.filter(group => LEFT.includes(group.kind));
  const right = groups.filter(group => !LEFT.includes(group.kind));
  // A side with nothing takes half the other's lanes, so the stem stays balanced.
  if (!left.length && right.length > 1) left.push(...right.splice(0, Math.floor(right.length / 2)));
  if (!right.length && left.length > 1) right.push(...left.splice(Math.ceil(left.length / 2)));
  return (
    <div>
      <div className="flex justify-center">
        <div className="rounded-md border border-tea-border bg-tea-elevated px-4 py-2 text-center">
          <div className="font-display text-ui-17 text-tea-text">{labelOf(at, shop)}</div>
          {middle}
        </div>
      </div>
      <div className="mx-auto h-5 w-px bg-tea-border" aria-hidden />
      <div className="grid grid-cols-2 gap-x-3 sm:gap-x-6">
        <div className="space-y-4">
          {left.map(group => <Lane key={group.kind} group={group} side="left" limit={limit} walk={walk} centre={at} trail={trail} />)}
        </div>
        <div className="space-y-4">
          {right.map(group => <Lane key={group.kind} group={group} side="right" limit={limit} walk={walk} centre={at} trail={trail} />)}
        </div>
      </div>
    </div>
  );
};

/** The corner of the web on a tea or Wisdom page: its close ties and the way into the map. */
export const WebCorner: React.FC<{ at: string; className?: string }> = ({ at, className = '' }) => {
  const shop = useWebShop();
  const groups = useMemo(() => tiesOf(at, shop), [at, shop]);
  if (!groups.length) return null;
  const ties = groups.reduce((sum, group) => sum + group.nodes.length, 0);
  return (
    <section className={`rounded-xl border border-tea-border bg-tea-surface p-4 sm:p-5 ${className}`} aria-label="In the web">
      <div className={LABEL}>In the web</div>
      <div className="mt-3">
        <WebStem at={at} shop={shop} limit={4} />
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-tea-border pt-3">
        <span className="font-sans text-ui-13 text-tea-text-sec">{ties} {ties === 1 ? 'tie' : 'ties'}</span>
        <Link to={mapHref(at)} className="font-sans text-ui-13 text-tea-gold hover:text-tea-gold-lt transition-colors tap-target">
          Open the map
        </Link>
      </div>
    </section>
  );
};

export default WebCorner;
