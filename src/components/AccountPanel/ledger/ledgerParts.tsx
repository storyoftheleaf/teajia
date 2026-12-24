// The Ledger's parts (Adrian chose look 2, 2026-12-02): the shop's own row
// made for people, tables and teas, a block's spaced gold label, a line of
// quiet doors and a wrapping line of tea photographs. They decide nothing but
// the row; LedgerView decides who sees which block.
import React from 'react';
import { serverStampDate } from '../../../lib/serverStamp';
import { Link } from 'react-router-dom';
import type { IconProps } from '@phosphor-icons/react';
import { ArrowRight, Check, ChevronRight, CreditCard, Eye, MessageCircle, Play, Plus, Wrench } from 'lucide-react';
import { TYPOGRAPHY_CLASSES } from '../../../designTokens';
import { mediaUrl } from '../../../lib/mediaUrl';

export const LEDGER_LABEL = `${TYPOGRAPHY_CLASSES.label} text-tea-gold`;

const LABEL_DOOR = 'tap-target inline-flex min-h-tap items-center gap-1.5 hover:text-tea-gold-lt focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold';

/**
 * A block: its gold label, an optional italic line beside it, then its rows.
 * When the block's contents have a full page, the label is the door to it:
 * `to` for an address, `onOpen` for a door that has to do something first.
 */
export function LedgerBlock({ id, label, line, to, onOpen, children, heading: Heading = 'h3' }: {
  heading?: 'h2' | 'h3';
  id: string;
  label: string;
  line?: string | null;
  to?: string;
  onOpen?: () => void;
  children: React.ReactNode;
}) {
  const arrow = <ArrowRight size={12} aria-hidden="true" className="text-tea-text-sec" />;
  return (
    <section className="mt-6" data-block={id} aria-label={label}>
      <div className="flex flex-wrap items-baseline gap-x-3 border-b border-tea-border pb-2">
        <Heading className={`${LEDGER_LABEL} m-0`}>
          {to
            ? <Link to={to} className={LABEL_DOOR} data-testid={`ledger-door-${id}`}>{label}{arrow}</Link>
            : onOpen
              ? <button type="button" onClick={onOpen} className={`${LABEL_DOOR} uppercase`} data-testid={`ledger-door-${id}`}>{label}{arrow}</button>
              : label}
        </Heading>
        {line && <p className="m-0 font-body text-ui-13 italic text-tea-text-sec">{line}</p>}
      </div>
      {children}
    </section>
  );
}

/** The small square at a row's left: a photograph, else a day or initials. */
export function LedgerTile({ photo, mark, small = false }: { photo?: string | null; mark?: [string, string?]; small?: boolean }) {
  const box = small ? 'h-9 w-9' : 'h-12 w-12';
  if (photo) return <img src={mediaUrl(photo)} alt="" loading="lazy" className={`${box} shrink-0 rounded-md object-cover`} />;
  const [top, bottom] = mark ?? ['·'];
  return (
    <span className={`${box} flex shrink-0 flex-col items-center justify-center rounded-md bg-tea-accent-sub text-tea-text`} aria-hidden="true">
      <span className={`font-display leading-none ${small ? 'text-ui-14' : 'text-ui-18'}`}>{top}</span>
      {bottom && !small && <span className="mt-0.5 font-sans text-ui-10 leading-none text-tea-text-sec">{bottom}</span>}
    </span>
  );
}

/**
 * One row, as the shop draws a tea: tile, title and meta, an italic note, and
 * a right-hand block for an amount and what to do. On a phone the right-hand
 * block drops under the words rather than squeezing them. `to` makes the
 * words open the row's own page; `end` carries its actions.
 */
export function LedgerRow({ tile, title, meta, note, amount, end, to, under = false, testId }: {
  tile: React.ReactNode;
  title: string;
  meta?: string | null;
  note?: string | null;
  amount?: string | null;
  end?: React.ReactNode;
  to?: string;
  under?: boolean;
  testId?: string;
}) {
  const words = (
    <>
      <span className={`block font-display font-medium leading-tight text-tea-text ${under ? 'text-ui-16' : 'text-ui-18'}`}>{title}</span>
      {meta && <span className="mt-0.5 block font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">{meta}</span>}
      {note && <span className="mt-0.5 block font-body text-ui-13 italic leading-snug text-tea-text-sec">{note}</span>}
    </>
  );
  return (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-tea-border py-3 ${under ? 'pl-6 lg:pl-8' : ''}`} data-testid={testId}>
      {tile}
      {to
        ? <Link to={to} className="min-w-0 flex-1 basis-36 hover:text-tea-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold">{words}</Link>
        : <div className="min-w-0 flex-1 basis-36">{words}</div>}
      {(amount || end) && (
        <div className="ml-auto flex shrink-0 items-center gap-3">
          {amount && <span className="num font-sans text-ui-14 font-medium tabular-nums text-tea-text">{amount}</span>}
          {end}
        </div>
      )}
    </li>
  );
}

/** A quiet word that goes somewhere, for a row's right-hand block. */
export function LedgerGo({ to, children, gold = false }: { to: string; children: React.ReactNode; gold?: boolean }) {
  return (
    <Link
      to={to}
      className={`tap-target inline-flex min-h-tap items-center px-1 font-sans text-ui-13 transition-colors ${gold ? 'text-tea-gold-lt hover:text-tea-gold' : 'text-tea-text-sec hover:text-tea-text'}`}
    >
      {children}
    </Link>
  );
}

/** One quiet line of doors, wrapping, never scrolling sideways; space between, so a wrapped line never starts on a dot. */
export function LedgerDoors({ doors, label }: { doors: ReadonlyArray<{ label: string; to?: string; onClick?: () => void }>; label?: string }) {
  // Keep four Add actions in two pairs when the phone is too narrow for one line.
  const layout = label && doors.length === 4 ? 'grid grid-cols-[auto_1fr_1fr] min-[375px]:flex' : 'flex';
  return (
    <p className={`m-0 ${layout} flex-wrap items-center gap-x-3 py-1 font-sans text-ui-13 text-tea-text-sec sm:gap-x-5`}>
      {label && <span className={`${LEDGER_LABEL} row-span-2`}>{label}</span>}
      {doors.map(door => (
        <span key={door.label} className="flex items-center">
          {door.to
            ? <Link to={door.to} className="tap-target inline-flex min-h-tap items-center font-sans text-ui-13 text-tea-text-sec hover:text-tea-gold-lt">{door.label}</Link>
            : <button type="button" onClick={door.onClick} className="tap-target inline-flex min-h-tap items-center font-sans text-ui-13 text-tea-text-sec hover:text-tea-gold-lt">{door.label}</button>}
        </span>
      ))}
    </p>
  );
}

/** Teas as a line of small photographs that wraps; each opens its own page. */
export function LedgerTeas({ teas, wide = false }: { teas: ReadonlyArray<{ id: string; name: string; meta?: string | null; photo?: string | null; to: string }>; wide?: boolean }) {
  return (
    <ul className={`m-0 grid list-none gap-x-3 gap-y-4 p-0 pt-3 ${wide ? 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-6' : 'grid-cols-3 sm:grid-cols-4'}`}>
      {teas.map(tea => (
        <li key={tea.id} className="min-w-0">
          <Link to={tea.to} className="group block focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold">
            {tea.photo
              ? <img src={mediaUrl(tea.photo)} alt="" loading="lazy" className="aspect-square w-full rounded-md object-cover" />
              : <span className="flex aspect-square w-full items-center justify-center rounded-md bg-tea-accent-sub font-display text-ui-24 text-tea-text-sec" aria-hidden="true">{tea.name.charAt(0)}</span>}
            <span className="mt-2 block font-display text-ui-16 font-medium leading-tight text-tea-text group-hover:text-tea-gold">{tea.name}</span>
            {tea.meta && <span className="mt-0.5 block font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">{tea.meta}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A day as the tile shows it: "6" over "Dec". */
export function dayMark(iso: string, timeZone?: string | null): [string, string] {
  const date = (iso.length === 10 ? null : serverStampDate(iso)) ?? new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(date.getTime())) return ['·', ''];
  const zone = timeZone || undefined;
  try {
    return [
      new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: zone }).format(date),
      new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: zone }).format(date),
    ];
  } catch {
    return [String(date.getUTCDate()), date.toLocaleDateString('en-GB', { month: 'short' })];
  }
}

/** A day as a row says it: "Sun 6 Dec". */
export function dayWords(iso: string, timeZone?: string | null): string {
  const date = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: timeZone || undefined }).format(date).replace(',', '');
  } catch {
    return date.toDateString();
  }
}

/**
 * One of the page's four parts (Adrian chose "Today first", 2026-12-15):
 * Needs you, Coming up, Yours, Doors, each under its own serif name.
 */
export function LedgerSection({ id, title, children, className = '' }: { id: string; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 ${className}`} data-section={id} aria-label={title}>
      <h2 className="m-0 pb-1 pt-8 font-display text-ui-28 font-normal leading-none text-tea-text">{title}</h2>
      {children}
    </section>
  );
}

/** A small spaced gold label over a run of asks or rows. */
export function LedgerSub({ children }: { children: React.ReactNode }) {
  return <h3 className={`${LEDGER_LABEL} m-0 border-b border-tea-border pb-2 pt-5`}>{children}</h3>;
}

export interface LedgerActionDef {
  label: string;
  to?: string;
  onClick?: () => void;
  /** The yes: solid, and always on the right. */
  primary?: boolean;
  disabled?: boolean;
}

/** The one tap's mark, by what it does; a plain yes is a tick. */
const ACTION_MARK: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>> = {
  Pay: CreditCard, 'Add cost': Plus, Look: Eye, Answer: MessageCircle, Begin: Play, Fix: Wrench,
};

/** One narrow button with its mark and word: the yes solid, the no plain. */
function LedgerAskButton({ action, about }: { action: LedgerActionDef; about: string }) {
  const Mark = action.primary ? (ACTION_MARK[action.label] ?? Check) : null;
  const className = `${action.primary ? 'btn-primary' : 'btn-secondary'} shrink-0 gap-1 px-2.5`;
  const inner = <>{Mark && <Mark size={14} strokeWidth={2} aria-hidden />}{action.label}</>;
  return action.to
    ? <Link to={action.to} onClick={action.onClick} aria-label={`${action.label}: ${about}`} className={className}>{inner}</Link>
    : <button type="button" onClick={action.onClick} disabled={action.disabled} aria-label={`${action.label}: ${about}`} className={className}>{inner}</button>;
}

/**
 * Something that waits on the person, in its own bubble and never more than
 * two lines (Adrian, 2026-12-15: contained like the bubbles, "nothing should
 * take up five lines", and buttons that look like buttons, kept narrow). What
 * it is on the first line, where on the second, its buttons on the right: a
 * yes-or-no ask shows both, side by side, the yes on the right.
 */
export function LedgerAsk({ tile, title, wrapTitle, meta, note, to, amount, actions, testId, below }: {
  tile: React.ReactNode;
  title: string;
  /** An open question needs the tea’s full name, including a year or lot at the end. */
  wrapTitle?: boolean;
  meta?: string | null;
  note?: string | null;
  to?: string;
  amount?: string | null;
  actions: ReadonlyArray<LedgerActionDef>;
  testId?: string;
  /** What opens under the row when it is answered in place, such as a cost to type. */
  below?: React.ReactNode;
}) {
  const yes = actions.find(action => action.primary) ?? actions[0];
  const ordered = yes ? [...actions.filter(action => action !== yes), yes] : [];
  const second = [meta, note, amount].filter(Boolean).join(' · ');
  // Never put cents or an order number behind an ellipsis.
  const wrap = 'break-words text-balance';
  const fit = amount ? wrap : 'truncate';
  const words = (
    <>
      <span className={`block ${wrapTitle ? wrap : fit} font-display text-ui-16 font-medium leading-snug text-tea-text`}>{title}</span>
      {second && <span className={`block ${fit} font-sans text-ui-12 text-tea-text-sec`}>{second}</span>}
    </>
  );
  return (
    <li className="mt-2 rounded-xl border border-tea-border bg-tea-surface px-2 py-2.5 sm:px-3" data-testid={testId}>
      <div className="flex items-center gap-2 sm:gap-3">
      {tile}
      {to
        ? <Link to={to} className="min-w-0 flex-1 hover:text-tea-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold">{words}</Link>
        : <div className="min-w-0 flex-1">{words}</div>}
      {ordered.length > 0 && (
        <div className="flex shrink-0 items-center gap-1.5">
          {ordered.map(action => <LedgerAskButton key={action.label} action={action} about={title} />)}
        </div>
      )}
      </div>
      {below}
    </li>
  );
}

/** The Manage rooms and other doors as a hairline grid of three, each a word under its mark. */
export function LedgerDoorGrid({ doors }: { doors: ReadonlyArray<{ id: string; label: string; to: string; Icon?: React.ComponentType<IconProps> }> }) {
  return (
    <ul className="m-0 grid list-none grid-cols-3 border-t border-tea-border p-0">
      {doors.map(door => (
        <li key={door.id} className="min-w-0 border-b border-r border-tea-border [&:nth-child(3n)]:border-r-0">
          <Link
            to={door.to}
            className="flex h-20 flex-col items-center justify-center gap-2 text-tea-text hover:bg-tea-accent-sub focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold"
          >
            {door.Icon && <door.Icon size={20} weight="light" className="text-tea-gold-lt" />}
            <span className="font-display text-ui-16 leading-none">{door.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A plain row that goes somewhere, with a chevron: for what is coming and the doors that begin something. */
export function LedgerLine({ tile, title, meta, to }: { tile?: React.ReactNode; title: string; meta?: string | null; to: string }) {
  return (
    <li className="border-b border-tea-border">
      <Link to={to} className="flex min-h-16 items-center gap-3 py-3 hover:text-tea-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold">
        {tile}
        <span className="min-w-0 flex-1">
          <span className="block font-display text-ui-18 font-medium leading-tight text-tea-text">{title}</span>
          {meta && <span className="mt-0.5 block font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">{meta}</span>}
        </span>
        <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-tea-text-sec" />
      </Link>
    </li>
  );
}
