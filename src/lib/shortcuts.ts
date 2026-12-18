import { useEffect, useRef, useSyncExternalStore } from 'react';

// Keyboard shortcuts, one way for the whole site (Adrian, 2026-12-18: "one key
// to search, arrows through teas, Enter to edit"). A screen lists its keys with
// `useShortcuts`; the ? sheet (`ShortcutSheet`) shows every key the open page
// answers to, so a key never exists without being written down. Keys never fire
// while a person is typing, and only keys marked `whileDialog` fire over a dialog.

export interface ShortcutLine {
  /** What to press, as shown: ['⌘', 'Z'], ['/'], ['↑', '↓']. */
  keys: readonly string[];
  label: string;
}

export interface Shortcut extends ShortcutLine {
  match: (event: KeyboardEvent) => boolean;
  run: (event: KeyboardEvent) => void;
  whileDialog?: boolean;
  /** Fire even inside a text field (e.g. Escape). */
  whileTyping?: boolean;
}

type Group = { title: string; lines: readonly ShortcutLine[] };

const groups = new Map<number, Group>();
const listeners = new Set<() => void>();
let snapshot: readonly Group[] = [];
let nextId = 1;

function publish() {
  snapshot = [...groups.values()];
  listeners.forEach(listener => listener());
}

/** A plain key with no modifier: `plainKey('/')`, `plainKey('Enter')`. */
export const plainKey = (...names: string[]) => (event: KeyboardEvent) =>
  !event.metaKey && !event.ctrlKey && !event.altKey && names.includes(event.key);

/** ⌘ on a Mac, Ctrl elsewhere, plus a key: `commandKey('z')`. */
export const commandKey = (name: string, shift = false) => (event: KeyboardEvent) =>
  (event.metaKey || event.ctrlKey) && !event.altKey && event.shiftKey === shift && event.key.toLowerCase() === name;

/** A text field, a select or editable text has the keys. */
export function isTyping(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return !!element && (element.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName));
}

/** A dialog or a menu is open over the page (a closed panel kept in the page
 *  with aria-hidden, or one not drawn, does not count). */
export function overlayOpen(): boolean {
  return [...document.querySelectorAll<HTMLElement>('[role="dialog"], [aria-modal="true"], [role="menu"]')]
    .some(element => !element.closest('[aria-hidden="true"]') && element.getClientRects().length > 0);
}

/** Write keys on the ? sheet without handling them here (they are handled elsewhere). */
export function useShortcutList(title: string, lines: readonly ShortcutLine[], enabled = true): void {
  const signature = enabled ? JSON.stringify(lines) : '';
  useEffect(() => {
    if (!signature) return;
    const id = nextId++;
    groups.set(id, { title, lines: JSON.parse(signature) as ShortcutLine[] });
    publish();
    return () => { groups.delete(id); publish(); };
  }, [title, signature]);
}

/** Handle these keys while the screen is shown, and list them on the ? sheet. */
export function useShortcuts(title: string, shortcuts: readonly Shortcut[], enabled = true): void {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;
  useShortcutList(title, shortcuts.map(({ keys, label }) => ({ keys, label })), enabled);
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const typing = isTyping(event.target);
      const covered = overlayOpen();
      const hit = latest.current.find(shortcut => shortcut.match(event)
        && (!typing || shortcut.whileTyping) && (!covered || shortcut.whileDialog));
      if (!hit) return;
      event.preventDefault();
      hit.run(event);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}

/** Every key the open page answers to, for the ? sheet. */
export function useShortcutGroups(): readonly Group[] {
  return useSyncExternalStore(
    listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => snapshot,
    () => snapshot,
  );
}
