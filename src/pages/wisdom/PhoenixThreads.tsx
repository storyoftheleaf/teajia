/**
 * What ties the Dancong trees together, drawn on Phoenix Mountain: every tree with a known height stands
 * at it, and one thread at a time runs from tree to tree with each one's part in it written beside it.
 * Trees with no recorded height, or on another mountain, are listed below. Any tree goes to its own page.
 */
import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CELL_CLASS, FACT, NAME_CLASS, QUIET_LINK, SPACE } from './frame';
import { CROWN, HEIGHT, MountainLand, peaks, places, WIDTH, yOf } from './PhoenixMountain';
import { SectionHead } from './wisdomShared';
import './phoenix-threads.css';

export interface MountainThread { name: string; why: string; names: Record<string, string> }
export interface MountainTree { name: string; metres?: number }
interface Box { x: number; y: number; w: number; h: number }
type Side = 'left' | 'center' | 'right';
interface Label extends Box { name: string; side: Side }

const WORDS_WIDE = 176, LINE = 19, NAME_LINE = 24, LETTER = 6.6;
const upper = (words: string) => words[0].toUpperCase() + words.slice(1);
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Words beside each tree of a thread, off the other trees and off each other. */
export function placeWords(at: Array<{ name: string; x: number; y: number; words: string }>, wide: number, high: number): Label[] {
  const put: Label[] = [];
  const trees = at.map(tree => ({ x: tree.x - 14, y: tree.y - 30, w: 28, h: 34 }));
  at.forEach(tree => {
    const w = Math.min(WORDS_WIDE, Math.max(tree.name.length * 8.6, tree.words.length * LETTER) + 8), h = NAME_LINE + LINE * Math.ceil((tree.words.length * LETTER) / (w - 8)), choices: Array<Label & { cost: number }> = [];
    const tries: Array<[Side, number]> = [['left', -h / 2 - 8], ['right', -h / 2 - 8], ['left', -h + 6], ['right', -h + 6], ['left', -16], ['right', -16], ['center', -h - 34], ['center', 6], ['left', -h - 36], ['right', -h - 36], ['left', 14], ['right', 14]];
    tries.forEach(([side, drop], order) => {
      const beside = side === 'left' ? tree.x + 20 : side === 'right' ? tree.x - 20 - w : tree.x - w / 2;
      const box = { x: Math.min(wide - w, Math.max(0, beside)), y: Math.min(high - h, Math.max(0, tree.y + drop)), w, h };
      choices.push({ ...box, name: tree.name, side, cost: order * 60 + [...put, ...trees].reduce((sum, other) => sum + overlap(box, other) * 3, 0) });
    });
    const { cost: _cost, ...best } = choices.reduce((a, b) => (b.cost < a.cost ? b : a));
    put.push(best);
  });
  return put;
}

const PhoenixThreads: React.FC<{ threads: MountainThread[]; trees: MountainTree[]; go: (name: string) => void }> = ({ threads, trees, go }) => {
  const id = useId().replace(/:/g, ''), frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [chosen, setChosen] = useState(() => Math.max(0, threads.findIndex(thread => thread.name === 'Something hidden')));
  useLayoutEffect(() => {
    const box = frame.current;
    if (!box) return undefined;
    const measure = () => setSize({ w: box.clientWidth, h: box.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const thread = threads[chosen], roomy = size.w >= 760;
  const standing = useMemo(() => trees.filter(tree => tree.metres && tree.name in places), [trees]);
  const spot = (tree: MountainTree) => ({ x: places[tree.name] * size.w, y: (yOf(tree.metres!) / HEIGHT) * size.h });
  const lit = standing.filter(tree => tree.name in thread.names).map(tree => ({ name: tree.name, ...spot(tree), words: upper(thread.names[tree.name]) })).sort((a, b) => a.x - b.x);
  const labels = roomy ? placeWords(lit, size.w, size.h) : [];
  const listed = Object.keys(thread.names).filter(name => !roomy || !lit.some(tree => tree.name === name));
  const pick = (index: number) => { setChosen(index); if (!roomy || (frame.current?.getBoundingClientRect().top ?? 0) < 0) frame.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };

  return (
    <section id="threads" className={`${SPACE.section} scroll-mt-20`} aria-labelledby="threads-heading">
      <SectionHead id="threads-heading" label="What ties them together" />
      <div className="phoenix-threads">
        <div aria-live="polite">
          <h3 className="font-display text-ui-26 font-normal text-tea-text m-0">{thread.name}</h3>
          <p className={`${FACT} m-0`}>{thread.why}</p>
        </div>
        <div ref={frame} className="phoenix-threads-land">
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true"><MountainLand id={id} /></svg>
          {peaks.map(peak => (
            <span key={peak.name} className={`${CELL_CLASS} phoenix-threads-peak text-tea-text-dim`} data-edge={peak.x < 0.25 || undefined} style={{ left: `${peak.x * 100}%`, top: `${(yOf(peak.metres) / HEIGHT) * 100}%` }}>
              {peak.name}, {peak.metres.toLocaleString('en')} m
            </span>
          ))}
          {size.w > 0 && (
            <svg key={thread.name} viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true" className="phoenix-threads-lines">
              {lit.slice(1).map((tree, i) => {
                const from = lit[i], rise = Math.min(90, Math.hypot(tree.x - from.x, tree.y - from.y) * 0.28);
                return <path key={tree.name} pathLength={1} style={{ animationDelay: `${i * 0.25}s` }} d={`M${from.x} ${from.y - 12}Q${(from.x + tree.x) / 2} ${(from.y + tree.y) / 2 - rise - 12} ${tree.x} ${tree.y - 12}`} />;
              })}
            </svg>
          )}
          {size.w > 0 && standing.map(tree => {
            const { x, y } = spot(tree), on = tree.name in thread.names;
            return (
              <button key={tree.name} type="button" className="phoenix-threads-tree" data-on={on || undefined} style={{ left: x, top: y }}
                aria-label={`${tree.name}, ${tree.metres} metres up${on ? `, ${thread.names[tree.name]}` : ''}`} onClick={() => go(tree.name)}>
                <svg viewBox="0 0 16 19" aria-hidden="true"><path d="M8 18C8.3 15 7.6 13 8 10" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /><path d={CROWN} fill="currentColor" /></svg>
                <span className={`${NAME_CLASS} phoenix-threads-name`} data-left={x > size.w * 0.7 || undefined}>{tree.name}</span>
              </button>
            );
          })}
          {labels.map(label => (
            <button key={label.name} type="button" tabIndex={-1} aria-hidden="true" className="phoenix-threads-words" style={{ left: label.x, top: label.y, width: label.w, textAlign: label.side }} onClick={() => go(label.name)}>
              <span className={`${NAME_CLASS} text-tea-text block`}>{label.name}</span>
              <span className={`${CELL_CLASS} text-tea-text-sec block`}>{upper(thread.names[label.name])}</span>
            </button>
          ))}
        </div>
        {listed.length > 0 && (
          <ul className="phoenix-threads-list">
            {listed.map(name => (
              <li key={name}>
                <button type="button" className="min-h-tap text-left" onClick={() => go(name)}>
                  <span className={`${NAME_CLASS} ${QUIET_LINK}`}>{name}</span>
                  <span className={`${CELL_CLASS} text-tea-text-sec block`}>{upper(thread.names[name])}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div role="group" aria-label="Choose what ties them together" className="phoenix-threads-picker">
          {threads.map((one, index) => (
            <button key={one.name} type="button" aria-pressed={index === chosen} className={`${NAME_CLASS} min-h-tap transition-colors ${index === chosen ? 'text-tea-gold-lt' : 'text-tea-text-sec hover:text-tea-text'}`} onClick={() => pick(index)}>{one.name}</button>
          ))}
        </div>
      </div>
    </section>
  );
};

export default PhoenixThreads;
