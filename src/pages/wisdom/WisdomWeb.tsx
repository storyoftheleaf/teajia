/**
 * The Wisdom web on the site: the shared data hook, the close-ties drawing, its key,
 * and the corner of the web each tea page and Wisdom page carries (Adrian, 2026-12-23,
 * ideas 2 and 5, drawn as in the pictures he picked). The drawing itself is webDraw.ts.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePublicProducts } from '../../hooks/usePublicProducts';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
import { NON_TEA_TYPES } from '../../types';
import { buildWeb, mapHref, type TieKind, type Web } from '../../wisdom/web';
import { LABEL } from './frame';
import { TIE_KEY, drawClose, drawSample, groupsFor } from './webDraw';
import './wisdomWeb.css';

/** The web built from the checked graph and the public shop's teas. */
export function useWebData(): Web {
  const { data: products } = usePublicProducts();
  return useMemo(() => buildWeb((products ?? [])
    .filter(product => !(NON_TEA_TYPES as readonly string[]).includes(product.type))
    .map(product => ({
      id: product.id,
      name: product.givenName || product.productName,
      href: buildPublicProductHref(product),
      type: product.type,
      originRegion: product.originRegion,
      notes: product.tastingNotes ?? [],
    }))), [products]);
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

export const TieKey: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`wisdom-web flex flex-wrap gap-x-5 gap-y-1.5 ${className}`}>
    {TIE_KEY.map(([kind, words]) => (
      <span key={kind} className="inline-flex items-center gap-2 whitespace-nowrap font-sans text-ui-13 text-tea-text-sec">
        <TieSample kind={kind} />{words}
      </span>
    ))}
  </div>
);

/**
 * One thing and its close ties. A tap goes to `onTap`, or by default opens the
 * thing's own page (or the map, for a note or a country).
 */
export const CloseTies: React.FC<{
  web: Web;
  at: string;
  onTap?: (id: string) => void;
  onMore?: () => void;
  allTeas?: boolean;
  maxTeas?: number;
  minH?: number;
  ground?: string;
}> = ({ web, at, onTap, onMore, allTeas, maxTeas, minH, ground }) => {
  const [box, width] = useBoxWidth<HTMLDivElement>();
  const svg = useRef<SVGSVGElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    if (!svg.current || !width) return;
    drawClose(svg.current, web, at, {
      width, allTeas, maxTeas, minH, ground, onMore,
      onTap: onTap ?? (id => navigate(web.N.get(id)?.href ?? mapHref(id))),
    });
  }, [web, at, width, allTeas, maxTeas, minH, ground, onTap, onMore, navigate]);
  return (
    <div ref={box} className="wisdom-web">
      <svg ref={svg} role="group" aria-label={`${web.N.get(at)?.label ?? ''} and its ties`} />
    </div>
  );
};

/** The corner of the web on a tea or Wisdom page: its close ties and the way into the map. */
export const WebCorner: React.FC<{ at: string; className?: string }> = ({ at, className = '' }) => {
  const web = useWebData();
  const navigate = useNavigate();
  const groups = useMemo(() => groupsFor(web, at), [web, at]);
  if (!web.N.has(at) || !groups.length) return null;
  const ties = groups.reduce((sum, group) => sum + group.ids.length + (group.more ?? 0), 0);
  return (
    <section className={`rounded-xl bg-tea-bg p-4 sm:p-5 ${className}`} aria-label="In the web">
      <div className={LABEL}>In the web</div>
      <div className="mt-3">
        <CloseTies web={web} at={at} maxTeas={5} ground="var(--tea-bg)" onMore={() => navigate(mapHref(at))} />
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-tea-border pt-3">
        <span className="font-sans text-ui-13 text-tea-text-sec">{ties} {ties === 1 ? 'tie' : 'ties'}</span>
        <Link to={mapHref(at)} className="tap-target font-sans text-ui-13 text-tea-gold transition-colors hover:text-tea-gold-lt">
          Open the map
        </Link>
      </div>
    </section>
  );
};

export default WebCorner;
