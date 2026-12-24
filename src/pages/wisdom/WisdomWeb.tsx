/**
 * The Wisdom web on the site: the shared data hook, the box-width hook and the tie
 * samples the named columns use. The plate and the tea page's corner are WisdomPlate.tsx;
 * the drawings are webDraw.ts.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePublicProducts } from '../../hooks/usePublicProducts';
import { mediaUrl } from '../../lib/mediaUrl';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { NON_TEA_TYPES } from '../../types';
import { plantsOfTea } from './useTeasOfRecord';
import { buildWeb, type TieKind, type Web } from '../../wisdom/web';
import { useWisdomPhotos } from './wisdomPhotos';
import { drawSample } from './webDraw';
import './wisdomWeb.css';

/** The web built from the checked graph and the public shop's teas. */
export function useWebData(): Web {
  const { data: products } = usePublicProducts();
  const { data: own } = useWisdomPhotos();
  return useMemo(() => buildWeb((products ?? [])
    .filter(product => !(NON_TEA_TYPES as readonly string[]).includes(product.type))
    .map(product => ({
      id: product.id,
      name: product.givenName || product.productName,
      href: buildPublicProductHref(product),
      type: product.type,
      originRegion: product.originRegion,
      notes: product.tastingNotes ?? [],
      chineseName: product.chineseName,
      image: mediaUrl(product.imageUrl),
      plants: plantsOfTea(product),
    })), Object.fromEntries(Object.entries(own?.photos ?? {}).flatMap(([id, photo]) => {
      const url = mediaUrl(photo.url);
      return url ? [[id, url]] : [];
    }))), [products, own]);
}

/** True once the shop's and Adrian's own photos have answered, so no placeholder flashes before a real one. */
export function usePicturesSettled(): boolean {
  const { isPending: shop } = usePublicProducts();
  const { isPending: own } = useWisdomPhotos();
  return !shop && !own;
}

/** The width of a box, kept current as it changes. */
export function useBoxWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    setWidth(node.clientWidth);
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** A tie's line as a short sample, for the key and the switches. */
export const TieSample: React.FC<{ kind: TieKind }> = ({ kind }) => {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => { if (ref.current) drawSample(ref.current, kind); }, [kind]);
  return <svg ref={ref} aria-hidden width={34} height={10} className="shrink-0" style={{ width: 34 }} />;
};
