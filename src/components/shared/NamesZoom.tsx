/**
 * A list of names you go into. At rest it is a list on the page; pointing at a name opens its first words
 * while the others give way; a click, or two fingers spreading, takes that name out to the whole window
 * and its page appears as there is room for it. From there scrolling goes further in or back out to the
 * exact place on the page, and can stop or turn round anywhere. A page fits the window whole on a laptop,
 * so nothing has to be scrolled to be read; on a phone a tap goes in and the page scrolls.
 *
 * It knows nothing about tea: give it `items`, and `page(id, go)` for the two halves of each one's page.
 * The movement is `namesZoomMath.ts` and `namesZoomStage.ts`. After Chuanqi Sun's continuous-ui (MIT).
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useStepParam } from '../../hooks/useStepParam';
import { NamesZoomStage } from './namesZoomStage';
import './names-zoom.css';

export interface ZoomName { id: string; name: string; native?: string; meaning?: string }
export interface NamesZoomProps {
  items: ZoomName[];
  /** Its page: the first half fills the left side, the second runs in columns beside it. */
  page: (id: string, go: (id: string) => void) => [React.ReactNode, React.ReactNode];
  /** Names tied to this one: they give way last. */
  kin?: (id: string) => string[];
  label: string;
  /** Asked for a name that is not in `items`: add it so it can open and answer true, or answer false. */
  onMissing?: (id: string) => boolean;
}

const NO_KIN: ReadonlySet<number> = new Set();

const NamesZoom: React.FC<NamesZoomProps> = ({ items, page, kin, label, onMissing }) => {
  const hold = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), engine = useRef<NamesZoomStage | null>(null);
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useStepParam('name');
  const navigate = useNavigate();
  const latest = useRef({ items, kin, open, setOpen, navigate, onMissing });
  latest.current = { items, kin, open, setOpen, navigate, onMissing };
  const pushed = useRef(false), wanted = useRef<string | null>(open || null);
  const key = items.map(item => item.id).join(' ');

  const go = useCallback((id: string) => {
    const index = latest.current.items.findIndex(item => item.id === id);
    if (index >= 0) { engine.current?.open(index); return; }
    wanted.current = id;
    latest.current.onMissing?.(id);
  }, []);

  useLayoutEffect(() => {
    if (!hold.current || !stage.current) return undefined;
    const now = latest.current;
    const made = new NamesZoomStage(hold.current, stage.current, now.items.length, {
      onActive: index => {
        if (index === null) return;
        const { id } = latest.current.items[index];
        flushSync(() => setDrawn(before => (before.has(id) ? before : new Set([...before, id]))));
      },
      kinOf: index => {
        const list = latest.current.items, ids = latest.current.kin?.(list[index]?.id) ?? [];
        return ids.length ? new Set(ids.map(id => list.findIndex(item => item.id === id)).filter(i => i >= 0)) : NO_KIN;
      },
      // One step in the address, so the browser's Back comes out of a name and a link can open on one.
      onSettled: index => {
        const { open: at, setOpen: set, navigate: walk } = latest.current;
        if (index !== null) {
          if (at) set(latest.current.items[index].id, { refine: true }); else { pushed.current = true; set(latest.current.items[index].id); }
        } else if (at) { if (pushed.current) walk(-1); else set(null, { refine: true }); pushed.current = false; }
      },
    });
    engine.current = made;
    return () => { made.destroy(); engine.current = null; };
  }, [key]);

  // Opened from a link, or a tie to a name that had to be added first. flushSync cannot run inside an effect.
  useEffect(() => {
    const id = wanted.current;
    if (!id) return;
    const index = latest.current.items.findIndex(item => item.id === id);
    if (index < 0) { if (!latest.current.onMissing?.(id)) { wanted.current = null; latest.current.setOpen(null, { refine: true }); } return; }
    wanted.current = null;
    queueMicrotask(() => engine.current?.open(index, undefined, true));
  }, [key]);

  const before = useRef(open);
  useEffect(() => {
    if (before.current && !open && engine.current?.isIn) { pushed.current = false; engine.current.close(); }
    // Forward: the page without the name is still beneath, so closing walks back to it.
    if (!before.current && open && !engine.current?.isIn) { pushed.current = true; queueMicrotask(() => go(open)); }
    before.current = open;
  }, [open, go]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!engine.current?.isIn) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); engine.current.close(); }
    // Tab goes round what is open, never to the page hidden behind it.
    if (event.key === 'Tab') {
      const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('button, a[href]')].filter(one => getComputedStyle(one).visibility === 'visible');
      const at = stops.indexOf(document.activeElement as HTMLElement), next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
      event.preventDefault(); stops[next]?.focus();
    }
    // The page underneath stays where it was left.
    if ([' ', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp'].includes(event.key) && !(event.target as HTMLElement).closest('button, a')) event.preventDefault();
  };

  return (
    <div ref={hold} className="names-zoom-hold relative" style={{ ['--rows' as string]: items.length }}>
      <div ref={stage} className="names-zoom" tabIndex={-1} role="group" aria-label={label} onKeyDown={onKeyDown}>
        <button type="button" className="names-zoom-close icon-button tap-target text-tea-text-sec hover:text-tea-text" aria-label="Close" onClick={() => engine.current?.close()}>
          <X size={20} aria-hidden="true" />
        </button>
        {items.map((item, index) => (
          <div key={item.id} data-zoom-row className="names-zoom-row"
            onClick={event => { if (!stage.current?.hasAttribute('data-deep') && !(event.target as HTMLElement).closest('a')) engine.current?.open(index, event.detail ? event.clientY : undefined); }}>
            <div data-zoom-body className="names-zoom-body">
              {drawn.has(item.id) && (() => {
                const [first, rest] = page(item.id, go);
                return <div className="names-zoom-page"><div>{first}</div><div>{rest}</div></div>;
              })()}
            </div>
            <button type="button" data-zoom-head className="names-zoom-head" aria-label={[item.name, item.meaning].filter(Boolean).join(', ')}>
              <span>{item.name}</span>
              {item.native && <span className="zh" lang="zh" data-long={item.name.length + item.native.length * 2 > 20 ? '' : undefined}>{item.native}</span>}
              {item.meaning && <span className="said">{item.meaning}</span>}
            </button>
            <span className="names-zoom-hint" aria-hidden="true">Click to go in, scroll to come back out</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default NamesZoom;
