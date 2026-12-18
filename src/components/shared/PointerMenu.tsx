import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from './Button';

// The one right-click menu for the site (Adrian, 2026-12-18: "right-click menus
// on any tea ... everything in one place"). It opens where the pointer is, moves
// in from the screen's edges, closes on a click away or Escape, and walks with
// the arrow keys. A line with `items` opens them in place, with a Back line.

export interface PointerMenuItem {
  label: string;
  run?: () => void;
  /** A line that removes something: drawn in gold so it reads apart. */
  danger?: boolean;
  /** A short key shown at the right of the line, e.g. "⌫". */
  hint?: string;
  /** Opening this line shows these instead (Move to › a supplier). */
  items?: readonly PointerMenuItem[];
}

export interface PointerMenuProps {
  at: { x: number; y: number };
  label: string;
  items: readonly PointerMenuItem[];
  onClose: () => void;
  testId?: string;
}

export function PointerMenu({ at, label, items, onClose, testId = 'pointer-menu' }: PointerMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [inner, setInner] = useState<PointerMenuItem | null>(null);
  const shown = inner?.items ?? items;

  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    ref.current?.style.setProperty('--menu-x', `${Math.max(0, Math.min(at.x, window.innerWidth - (box?.width ?? 0) - 8))}px`);
    ref.current?.style.setProperty('--menu-y', `${Math.max(0, Math.min(at.y, window.innerHeight - (box?.height ?? 0) - 8))}px`);
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [at.x, at.y, inner]);

  useEffect(() => {
    const away = (event: Event) => { if (!ref.current?.contains(event.target as Node)) onClose(); };
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (inner) setInner(null); else onClose(); return; }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const lines = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      if (!lines.length) return;
      event.preventDefault();
      event.stopPropagation();
      const at = lines.indexOf(document.activeElement as HTMLElement);
      const next = event.key === 'ArrowDown' ? (at + 1) % lines.length : (at - 1 + lines.length) % lines.length;
      lines[next]?.focus();
    };
    const scroll = (event: Event) => { if (!ref.current?.contains(event.target as Node)) onClose(); };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', keys, true);
    window.addEventListener('wheel', scroll, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', keys, true);
      window.removeEventListener('wheel', scroll);
    };
  }, [onClose, inner]);

  return createPortal(
    <div ref={ref} role="menu" aria-label={`${inner ? inner.label : label} actions`} data-testid={testId} className="pointer-menu z-modal">
      {inner ? <Button variant="plain" type="button" role="menuitem" className="pointer-menu-back" onClick={() => setInner(null)}>‹ {inner.label}</Button> : null}
      {shown.map(item => <Button key={item.label} variant="plain" type="button" role="menuitem"
        aria-haspopup={item.items ? 'menu' : undefined} data-danger={item.danger || undefined}
        onClick={() => { if (item.items) { setInner(item); return; } onClose(); item.run?.(); }}>
        <span className="min-w-0 truncate">{item.label}</span>
        {item.items ? <span aria-hidden="true">›</span> : item.hint ? <kbd>{item.hint}</kbd> : null}
      </Button>)}
    </div>,
    document.body,
  );
}
