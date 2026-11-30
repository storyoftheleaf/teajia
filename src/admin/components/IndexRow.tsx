import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '../../components/shared/Button';
import { TeaSaveTile } from '../../components/shop/TeaSaveTile';
import { getTeaLedgerTones } from '../../designTokens';
import { useThemeName } from '../../context/ThemeContext';
import { CAPS, MICRO, NOTE } from './sendType';

/**
 * One line of a framed index, set to the rhythm of the shop's tea row: the
 * shop's tile on the left, a name in the display face, a figure on the right,
 * and a second line of what happened with a state in small capitals. Everything
 * sent and Sales both set their lists with it, so the whole look of a row lives
 * in this file.
 */

export interface IndexRowProps {
  id?: string;
  testId?: string;
  /** The row's name for a screen reader, when the words in it are not enough. */
  label?: string;
  /** The tile: a word or a day over a caption. */
  word?: string;
  day?: string;
  caption: string;
  /** Which of the shop's liquor grounds the tile takes. */
  ground: string;
  /** Small capitals before the name ("Buying from"). */
  lead?: string;
  name: string;
  /** The name is a way through to its own page (Stock, from the ledger). Only on a row that does not open. */
  nameLink?: { title: string; to: string };
  /** Follows the name the way a weight follows a tea. */
  after?: React.ReactNode;
  afterIsFigure?: boolean;
  note?: React.ReactNode;
  /** Keep the note to one line, cut with three dots. Off, it wraps. */
  noteOneLine?: boolean;
  figure?: React.ReactNode;
  state?: React.ReactNode;
  /** A long figure (a currency and a total) goes on the second line and the state takes its place by the name. */
  figureUnder?: boolean;
  /** A third line, for the one note that needs it. */
  extra?: React.ReactNode;
  /** Small words to press under the row, beside it and never inside its button. */
  aside?: React.ReactNode;
  /** A word to press at the far right of a row. It sits beside the row, never inside its button. */
  press?: React.ReactNode;
  /** On a phone the word to press goes on its own line under the row, so the name keeps its room. */
  pressUnder?: boolean;
  /** Opens the row. Left out, the row is a plain line of a ledger. */
  onToggle?: () => void;
  /** Opened by the person: the step in the address. */
  open?: boolean;
  /** Shown in the sheet beside the list on a wide screen when nothing is opened yet. */
  shown?: boolean;
  dim?: boolean;
  /** The sheet, under its row on a phone. */
  children?: React.ReactNode;
}

export const IndexRow: React.FC<IndexRowProps> = ({
  id, testId, label, word, day, caption, ground, lead, name, nameLink, after, afterIsFigure, note, noteOneLine, figure, state,
  figureUnder, extra, aside, press, pressUnder, onToggle, open, shown, dim, children,
}) => {
  const theme = useThemeName();
  const tones = getTeaLedgerTones(ground, theme);
  const top = figureUnder ? state : figure;
  const under = figureUnder ? figure : state;
  const chosen = open ? 'bg-tea-surface' : shown ? 'lg:bg-tea-surface' : '';
  const body = (
    <>
      <TeaSaveTile name={name} saved={false} background={tones.markBg} savedColor={tones.savedBg} year={day} mark={word} caption={caption} />
      <span className="min-w-0 flex-1">
        <span className="flex min-h-7 items-baseline gap-3">
          <span className="min-w-0 flex-1 sm:truncate">
            {lead && <span className={`${MICRO} block pr-2 text-tea-text-dim sm:inline`}>{lead}</span>}
            {nameLink && !onToggle ? (
              <Link to={nameLink.to} title={nameLink.title} aria-label={name}
                className="group/name inline-flex max-w-full items-baseline gap-1 text-left font-display text-ui-18 font-medium leading-tight text-tea-text hover:text-tea-gold-lt focus:outline-none focus-visible:text-tea-gold-lt lg:text-ui-20">
                <span className="sm:truncate">{name}</span>
                <ArrowUpRight aria-hidden className="h-3 w-3 shrink-0 self-center text-tea-text-dim group-hover/name:text-tea-gold-lt" />
              </Link>
            ) : (
              <span className="font-display text-ui-18 font-medium leading-tight text-tea-text lg:text-ui-20">{name}</span>
            )}
            {after && <span className={`pl-2 text-ui-12 text-tea-text-dim ${afterIsFigure ? 'num' : 'font-sans tracking-[0.02em]'}`}>{after}</span>}
          </span>
          {top && <span className="shrink-0">{top}</span>}
        </span>
        <span className="mt-0.5 flex min-h-5 items-start justify-between gap-x-3">
          {note
            ? <span className={`${NOTE} min-w-0 flex-1 text-ui-12 ${noteOneLine ? 'truncate whitespace-nowrap' : '[text-wrap:pretty]'}`}>{note}</span>
            : <span />}
          {under && <span className="ml-auto flex min-h-5 shrink-0 items-center whitespace-nowrap">{under}</span>}
        </span>
        {extra && <span className={`${NOTE} block text-ui-12 [text-wrap:balance]`}>{extra}</span>}
      </span>
    </>
  );
  const inner = 'flex min-w-0 flex-1 items-center gap-2.5 px-3 py-3 text-left';
  return (
    <li id={id} data-testid={testId} aria-label={label} className={`border-b border-tea-border last:border-b-0 ${dim ? 'opacity-60' : ''}`}>
      <div className={`relative flex w-full items-center ${chosen}`}>
        {(open || shown) && <span aria-hidden className={`absolute inset-x-0 top-0 h-px bg-tea-gold/40 ${open ? '' : 'hidden lg:block'}`} />}
        {onToggle ? (
          <Button variant="plain" type="button" onClick={onToggle} aria-expanded={open}
            className={`${inner} transition-colors hover:bg-tea-text/5 focus:outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/30`}>
            {body}
          </Button>
        ) : <div className={inner}>{body}</div>}
        {press && <span className={`mr-3 shrink-0 border-l border-tea-border pl-3 ${pressUnder ? 'hidden sm:block' : ''}`}>{press}</span>}
      </div>
      {aside && <div className={`relative -mt-2 flex flex-wrap items-center gap-x-4 pb-2 pl-20 pr-3 ${chosen}`}>{aside}</div>}
      {press && pressUnder && <div className={`relative -mt-2 flex justify-end px-3 sm:hidden ${chosen}`}>{press}</div>}
      {children}
    </li>
  );
};

/** The figure at the right of a row: a price, or a quieter count. */
export const Figure: React.FC<{ children: React.ReactNode; quiet?: boolean }> = ({ children, quiet }) => (
  quiet
    ? <span className="num text-ui-12 tabular-nums text-tea-text-dim">{children}</span>
    : <span className="num text-ui-13 font-medium tabular-nums text-tea-text">{children}</span>
);

/** A settled state: dim capitals. One that waits uses Waits from sendType. */
export const Settled: React.FC<{ children: React.ReactNode; dim?: boolean }> = ({ children, dim }) => (
  <span className={`${MICRO} ${dim ? 'text-tea-text-dim' : 'text-tea-text-sec'}`}>{children}</span>
);

/** The frame an index sits in. */
export const IndexFrame: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <ul className={`self-start overflow-hidden rounded-md border border-tea-border ${className}`}>{children}</ul>
);

/** A heading inside the framed index: the group's name, its count, and whatever it carries at the right. */
export const GroupHead: React.FC<{ id?: string; label: string; count?: number | string; children?: React.ReactNode }> = ({ id, label, count, children }) => (
  <li id={id} className="flex scroll-mt-4 flex-wrap items-center justify-between gap-x-4 border-b border-tea-border bg-tea-bg px-3 pt-2">
    <h2 className="flex min-h-tap items-center gap-2">
      <span className={`${CAPS} text-tea-text`}>{label}</span>
      {count != null && <span className="num text-ui-11 tabular-nums text-tea-text-dim">{typeof count === 'number' ? String(count).padStart(2, '0') : count}</span>}
    </h2>
    {children}
  </li>
);

/**
 * A quieter heading under a group: an event and its date, or a kind of credit.
 * With `onFold` it is a heading whose rows are put away until it is pressed:
 * what is settled, kept under what still waits.
 */
export const SubHead: React.FC<{
  title: string; note?: React.ReactNode; mark?: React.ReactNode; count?: number; small?: boolean;
  folded?: boolean; onFold?: () => void; children?: React.ReactNode;
}> = ({ title, note, mark, count, small, folded, onFold, children }) => {
  const Chevron = folded ? ChevronRight : ChevronDown;
  const words = (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
      {small
        ? <span className={`${MICRO} ${folded ? 'text-tea-text-dim' : 'text-tea-text-sec'}`}>{title}</span>
        : <span className="truncate font-display text-ui-17 leading-tight text-tea-text">{title}</span>}
      {count != null && <span className="num text-ui-11 tabular-nums text-tea-text-dim">{String(count).padStart(2, '0')}</span>}
      {note && <span className={`${NOTE} shrink-0 text-ui-12`}>{note}</span>}
      {mark}
    </span>
  );
  if (onFold) {
    return (
      <li className="border-b border-tea-border">
        <Button variant="plain" type="button" onClick={onFold} aria-expanded={!folded}
          className="flex min-h-tap w-full items-center justify-between gap-3 px-3 text-left hover:bg-tea-text/5 focus:outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/30">
          {words}
          <Chevron aria-hidden className="h-3.5 w-3.5 shrink-0 text-tea-text-sec" />
        </Button>
      </li>
    );
  }
  return (
    <li className="flex items-center justify-between gap-3 border-b border-tea-border px-3 pb-1.5 pt-3">
      {words}
      {children}
    </li>
  );
};

/** The groups of a long index as words to jump by, each with its count. */
export const JumpLine: React.FC<{ jumps: Array<{ label: string; count?: number | string; to: string; mark?: React.ReactNode }> }> = ({ jumps }) => (
  <nav aria-label="Jump to" className="flex flex-wrap items-center gap-x-6 pt-2">
    {jumps.map(jump => (
      <Button key={jump.to} variant="plain" type="button"
        onClick={() => document.getElementById(jump.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        className={`flex min-h-tap items-center gap-1.5 ${MICRO} text-tea-text-sec transition-colors hover:text-tea-text focus:outline-none focus-visible:text-tea-text`}>
        {jump.label}
        {jump.count != null && <span className="num text-ui-11 tabular-nums tracking-normal text-tea-text">{jump.count}</span>}
        {jump.mark}
      </Button>
    ))}
  </nav>
);

/** The index with the chosen sheet beside it on a wide screen; on a phone the sheet goes under its row (SheetUnder). */
export const Book: React.FC<{ children: React.ReactNode; sheet: React.ReactNode }> = ({ children, sheet }) => (
  <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
    {children}
    <div className="hidden lg:block"><div className="sticky top-6 mt-6">{sheet}</div></div>
  </div>
);
export const SheetUnder: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="mx-3 mb-4 mt-1 lg:hidden">{children}</div>;

/** Whether the sheet has room beside the index. A sheet that must exist once is placed by this, not by hiding a copy. */
export function useIsWide(): boolean {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = React.useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  React.useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}

/**
 * One sheet that keeps what is typed in it while its place changes: the sheet
 * is drawn once into `host` (createPortal), and whichever SheetSlot is on the
 * page holds that box, under the row on a phone or beside the index when wide.
 */
export function useSheetHost(): HTMLElement | null {
  const [host] = React.useState(() => (typeof document === 'undefined' ? null : document.createElement('div')));
  return host;
}
export const SheetSlot: React.FC<{ host: HTMLElement | null; className?: string }> = ({ host, className }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const slot = ref.current;
    if (!slot || !host) return undefined;
    slot.appendChild(host);
    return () => { if (host.parentNode === slot) slot.removeChild(host); };
  }, [host]);
  return <div ref={ref} className={className} />;
};
