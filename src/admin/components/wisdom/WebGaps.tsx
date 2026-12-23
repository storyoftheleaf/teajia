/**
 * Where the Wisdom web stops short, for the owner only (Adrian, 2026-12-23, idea 4
 * of the map): pages no shop tea uses yet, words open to any tea that no tea
 * carries, and teas whose place stops above a place the Wisdom Base already
 * knows. Each is the next thing to research. Read from the built web
 * (`webGaps` in src/wisdom/web.ts); it sits in the Integrity review queue.
 */
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useWebData } from '../../../pages/wisdom/WisdomWeb';
import { mapHref, webGaps, type WebGap } from '../../../wisdom/web';
import { WISDOM_TYPE } from './config';

const GapList: React.FC<{ title: string; gaps: WebGap[] }> = ({ title, gaps }) => (
  <section className="mt-7">
    <h3 className={WISDOM_TYPE.label}>{title} · {gaps.length}</h3>
    {gaps.length > 0 && (
      <ul className="mt-3 divide-y divide-tea-border rounded-md border border-tea-border bg-tea-surface px-3">
        {gaps.map(gap => (
          <li key={gap.node.id} className="py-3">
            <Link to={mapHref(gap.node.id)} className="tap-target block w-full text-left">
              <span className="text-ui-12 font-medium text-tea-text">{gap.node.label}</span>
              <span className="mt-1 block text-ui-11 leading-[1.5] text-tea-text-sec">{gap.why}</span>
            </Link>
          </li>
        ))}
      </ul>
    )}
  </section>
);

export const WebGaps: React.FC = () => {
  const web = useWebData();
  const gaps = useMemo(() => (web.teas.size ? webGaps(web) : null), [web]);
  if (!gaps) return null;
  return (
    <div className="mt-10 border-t border-tea-border pt-6">
      <p className={WISDOM_TYPE.label}>The web</p>
      <h2 className="mt-1 font-display text-ui-28 text-tea-text">Gaps to research</h2>
      <GapList title="Teas that stop short of their place" gaps={gaps.shallow} />
      <GapList title="Open words no tea carries yet" gaps={gaps.open} />
      <GapList title="Pages no shop tea uses yet" gaps={gaps.empty} />
    </div>
  );
};
