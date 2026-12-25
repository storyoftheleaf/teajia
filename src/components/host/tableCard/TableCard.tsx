// The table card (Host a table, Adrian 2026-12-04: "I don't want it to look
// like a form... a fun, dynamic way to add your things"). The host makes a
// table by writing its invitation: the tea space's photograph edge to edge,
// the name typed onto it, and four written lines (day, hour, cups, door) that
// open their choices in place. Sealed, the same card is the table as made.
// Design: Fable's option 1, "The card writes itself"
// (project files host-table-facelift/options.md).
import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent, type PointerEvent, type Ref, type ReactNode } from 'react';
import { DoorDrawing, SeatCup, TeaTableDrawing } from '../../teaSpace/drawings';
import { mediaUrl } from '../../../lib/mediaUrl';
import type { HostedTableDoor } from '../../../lib/hostingApi';
import {
  TABLE_LENGTHS, WARM_HOURS, WEEKDAY_WORDS, clockPlus, clockWords, dayValue, dayWords, hourWords, monthWeeks, rangeWords, monthWords, moonEvent, moonPhase, moonWord, readDay, seatWords,
} from '../../../lib/tableWords';
import { PlanTray, planWords, readyMoments, type GatheringTimingValue } from './GatheringTiming';
import { DOOR_HAPPENS, DOOR_LATER, DOOR_WORDS } from '../hostTableParts';
import { useTeaSpaceOwner } from '../TeaSpacePageEditor';
import { isBandFilm } from '../../teaSpace/TeaSpaceBands';
import '../../teaSpace/teaSpace.css';
import './tableCard.css';

export interface TableCardValue {
  spaceId: string;
  area: string;
  name: string;
  date: string;
  time: string;
  seats: number;
  door: HostedTableDoor;
}
export interface TableCardSpace {
  id: string; name: string; area_hint?: string | null; photo_url?: string | null;
  /** Someone else's shown space: the table there opens on its owner's yes. */
  theirs?: boolean;
  owner?: string | null;
}
export type TableCardTray = 'space' | 'day' | 'time' | 'flow';

const SEATS_MIN = 1;
const SEATS_MAX = 40;

/** The space's cover: the first photograph on its page, else the one kept with the place. */
function useSpaceCover(space: TableCardSpace | undefined): string | null {
  const { answer } = useTeaSpaceOwner(space?.id ?? '', Boolean(space) && !space?.theirs);
  const first = answer.data?.page.photos.find(url => !isBandFilm(url));
  if (first) return mediaUrl(first);
  return space?.photo_url ?? null;
}

/** The hour line's words and its quieter tail: "4:00 to 6:00" and "in the afternoon". */
export function hourLine(start: string, until: string): [string, string, string] {
  if (!start) return ['', 'What hour?', ''];
  const words = until ? rangeWords(start, until) : hourWords(start);
  // One part of the day, at the end, becomes the tail; across midday the words stay whole.
  const parts = words.match(/ (in the|at) [a-z]+/g) ?? [];
  const only = parts.length === 1 ? parts[0] : '';
  return only && words.endsWith(only) ? [words.slice(0, -only.length), 'What hour?', only.trim()] : [words, 'What hour?', ''];
}

/** The plan: a few written lines. */
export const PlanGlyph = () => (
  <svg className="tsb-dr htc-glyph" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 7 H5 M3 12 H5 M3 17 H5 M8 7 H21 M8 12 H21 M8 17 H16" />
  </svg>
);

export const Chevron = () => (
  <svg className="htc-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4 L6 8 L10 4" /></svg>
);

function Moon({ day, size = 5 }: { day: Date; size?: number }) {
  const event = moonEvent(day);
  const p = moonPhase(day);
  const k = Math.cos(2 * Math.PI * p);
  const rx = (Math.abs(k) * size).toFixed(2);
  const lit = `M0 ${-size} A${size} ${size} 0 0 1 0 ${size} A${rx} ${size} 0 0 ${k > 0 ? 0 : 1} 0 ${-size}Z`;
  return (
    <svg className="htc-moon" viewBox={`${-size - 1} ${-size - 1} ${size * 2 + 2} ${size * 2 + 2}`} aria-hidden="true">
      <circle className="htc-moon-rim" r={size} />
      {event === 'full' && <circle className="htc-moon-lit" r={size} />}
      {!event && <path className="htc-moon-lit" d={lit} transform={p < 0.5 ? undefined : 'scale(-1 1)'} />}
    </svg>
  );
}

export function SunGlyph({ time }: { time: string }) {
  const [h, m] = (time || '12:00').split(':').map(Number);
  const at = h + (m || 0) / 60;
  if (time && at >= 19) {
    return <svg className="tsb-dr htc-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 18 H22" /><path d="M14 6 a4.5 4.5 0 1 0 4 6.5 a3.6 3.6 0 0 1 -4 -6.5Z" /></svg>;
  }
  const f = Math.max(0, Math.min(1, (at - 6) / 12));
  return (
    <svg className="tsb-dr htc-glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 18 H22" /><path className="tsb-dash" d="M4 18 A8 8 0 0 1 20 18" />
      <circle className="htc-sun" cx={(12 - 8 * Math.cos(Math.PI * f)).toFixed(1)} cy={(18 - 8 * Math.sin(Math.PI * f)).toFixed(1)} r="2.4" />
    </svg>
  );
}

export function DayGlyph({ date }: { date: string }) {
  if (!date) return <svg className="tsb-dr htc-glyph" viewBox="-12 -12 24 24" aria-hidden="true"><circle className="tsb-dash" r="8" /></svg>;
  return <span className="htc-glyph htc-glyph-moon"><Moon day={readDay(date)} size={8} /></span>;
}

/** The cups on their line, one per seat, wrapping past a row. */
export function CupRow({ seats, steaming, freshLast, taken, host = true }: {
  seats: number; steaming?: boolean; freshLast?: boolean;
  /** On a table's own page: this many cups are poured (taken seats, steaming); the rest wait, faint. */
  taken?: number;
  /** The host's own cup, set apart at the head of the row (Adrian, 2026-12-05). */
  host?: boolean;
}) {
  const cupClass = (i: number) => [
    freshLast && i === seats - 1 ? 'htc-cup-new' : '',
    taken === undefined ? '' : i < taken ? 'htc-cup-taken' : 'htc-cup-free',
  ].filter(Boolean).join(' ') || undefined;
  return (
    <span className={`htc-cups${steaming ? ' steaming' : ''}`} aria-hidden="true">
      {host && <span className="htc-host-cup"><SeatCup className="htc-cup-host" /></span>}
      {Array.from({ length: seats }, (_, i) => (
        <SeatCup key={i} delay={(i * 260) % 2600} className={cupClass(i)} />
      ))}
    </span>
  );
}

/**
 * The moon calendar: a whole month, Monday first, with each day's moon and the
 * new and full moon marked; the arrows walk the months. Days gone are quiet.
 * A typed date reaches any day too, for a keyboard.
 */
export function MoonCalendar({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const today = dayValue(new Date());
  const shown = readDay(value && value >= today ? value : today);
  const [month, setMonth] = useState({ year: shown.getFullYear(), month: shown.getMonth() });
  const now = readDay(today);
  const atStart = month.year === now.getFullYear() && month.month === now.getMonth();
  const step = (by: number) => setMonth(current => {
    const next = new Date(current.year, current.month + by, 1);
    return { year: next.getFullYear(), month: next.getMonth() };
  });
  return (
    <div className="htc-cal">
      <div className="htc-cal-head">
        <button type="button" className="htc-cal-step tap-target" aria-label="The month before" disabled={atStart} onClick={() => step(-1)}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M8 2 L4 6 L8 10" /></svg>
        </button>
        <span className="htc-cal-month" aria-live="polite">{monthWords(month.year, month.month)}</span>
        <button type="button" className="htc-cal-step tap-target" aria-label="The month after" onClick={() => step(1)}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2 L8 6 L4 10" /></svg>
        </button>
      </div>
      <div className="htc-days" role="group" aria-label={monthWords(month.year, month.month)}>
        {WEEKDAY_WORDS.map(word => <span key={word} className="htc-day-w" aria-hidden="true">{word}</span>)}
        {monthWeeks(month.year, month.month).flat().map((day, i) => {
          if (!day) return <span key={`gap-${i}`} aria-hidden="true" />;
          const v = dayValue(day);
          const event = moonEvent(day);
          return (
            <button key={v} type="button" className={`htc-day${event ? ` htc-day-${event}` : ''}`} aria-pressed={value === v}
              disabled={v < today} onClick={() => onChange(v)} aria-label={`${dayWords(v)}, ${moonWord(day)}`}>
              <span className="htc-day-n">{day.getDate()}</span>
              <Moon day={day} />
              {event && <span className="htc-day-event">{event}</span>}
            </button>
          );
        })}
      </div>
      <label className="sr-only">
        Type a date
        <input type="date" name="date" min={today} value={value} onChange={event => event.target.value && onChange(event.target.value)} />
      </label>
    </div>
  );
}

/** Six warm hours, and "another time" for the device's own picker. */
export function WarmHours({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  return (
    <div>
      <div className="htc-hours" role="group" aria-label="The hour">
        {WARM_HOURS.map(hour => (
          <button key={hour.time} type="button" className="htc-hour" aria-pressed={value === hour.time} onClick={() => onChange(hour.time)}>
            <b>{clockWords(hour.time)}</b><i>{hour.word}</i>
          </button>
        ))}
      </div>
      <label className="htc-another">
        another time
        <input type="time" name="time" value={value} aria-label="Another time" onChange={event => event.target.value && onChange(event.target.value)} />
      </label>
    </div>
  );
}

/**
 * The hour with its end (Adrian, 2026-12-15: "you don't have start and end
 * time"): it begins at one of the warm hours, and ends after one of the usual
 * lengths, or at any time typed. Picking a start gives two hours until the end
 * is chosen.
 */
export function HourRange({ start, until, onStart, onUntil }: {
  start: string; until: string; onStart: (time: string) => void; onUntil: (time: string) => void;
}) {
  const lengths = start ? TABLE_LENGTHS.map(length => ({ ...length, at: clockPlus(start, length.minutes) })).filter(length => length.at) : [];
  return (
    <div className="htc-range">
      <p className="htc-line-head">It begins at</p>
      <WarmHours value={start} onChange={onStart} />
      {start && (
        <>
          <p className="htc-line-head htc-range-end">and ends at</p>
          <div className="htc-hours htc-ends" role="group" aria-label="It ends at">
            {lengths.map(length => (
              <button key={length.minutes} type="button" className="htc-hour" aria-pressed={until === length.at} onClick={() => onUntil(length.at)}>
                <b>{clockWords(length.at)}</b><i>{length.word}</i>
              </button>
            ))}
          </div>
          <label className="htc-another">
            another time
            <input type="time" name="until" value={until} min={start} aria-label="Another end time" onChange={event => event.target.value && onUntil(event.target.value)} />
          </label>
        </>
      )}
    </div>
  );
}

/** A tea space of the host's own, named where the space is chosen: its name and the area people see. */
function NameSpaceTile({ onAdd }: { onAdd: (space: { name: string; area: string }) => Promise<void> }) {
  const [writing, setWriting] = useState(false);
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!writing) {
    return (
      <button type="button" className="htc-tile htc-drawn htc-tile-add" data-testid="table-card-add-space" onClick={() => setWriting(true)}>
        <span className="htc-tile-drawing"><TeaTableDrawing /></span>
        <span className="htc-tile-name">Name your tea space</span>
      </button>
    );
  }
  const keep = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !name.trim() || !area.trim()) return;
    setBusy(true);
    setError('');
    try {
      await onAdd({ name: name.trim(), area: area.trim() });
    } catch (failed) {
      setError((failed as Error).message || 'That did not keep. Try again.');
      setBusy(false);
    }
  };
  return (
    <form className="htc-tile-write" onSubmit={keep} data-testid="table-card-space-form">
      <input className="htc-tile-field htc-tile-field-name" name="space-name" value={name} maxLength={80} placeholder="Its name" aria-label="Its name"
        autoFocus onChange={event => setName(event.target.value)} />
      <input className="htc-tile-field" name="space-area" value={area} maxLength={80} placeholder="The area people see" aria-label="The area people see"
        onChange={event => setArea(event.target.value)} />
      {error && <p className="htc-tile-error" role="alert">{error}</p>}
      <span className="htc-tile-actions">
        <button type="button" className="btn-quiet tap-target" onClick={() => { setWriting(false); setError(''); }}>Cancel</button>
        <button type="submit" className="btn-secondary tap-target" disabled={busy || !name.trim() || !area.trim()}>{busy ? 'Keeping…' : 'Keep this space'}</button>
      </span>
    </form>
  );
}

/**
 * Press and hold: one step at once, then steps that quicken, so forty seats is
 * a moment's hold rather than forty taps. Lets go on release or leaving the button.
 */
function useHoldRepeat(step: () => void) {
  const timer = useRef<number | null>(null);
  const stepRef = useRef(step);
  stepRef.current = step;
  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const start = () => {
    stop();
    // A button that disables itself at the limit stops hearing the release.
    window.addEventListener('pointerup', stop, { once: true });
    stepRef.current();
    let wait = 360;
    const again = () => {
      stepRef.current();
      wait = Math.max(50, wait * 0.78);
      timer.current = window.setTimeout(again, wait);
    };
    timer.current = window.setTimeout(again, wait);
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => { if (event.button === 0) start(); },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    // A keyboard press is one step; the pointer already stepped on its own.
    onClick: (event: MouseEvent<HTMLButtonElement>) => { if (event.detail === 0) stepRef.current(); },
    onContextMenu: (event: MouseEvent<HTMLButtonElement>) => event.preventDefault(),
  };
}

/**
 * The seats as cups: hold the minus or plus to run, or tap the number and type
 * it. `least` keeps it above the seats already taken. The host's own cup is
 * always there, filled: a host always has a seat.
 */
export function CupSeats({ value, onChange, least = SEATS_MIN }: { value: number; onChange: (seats: number) => void; least?: number }) {
  const [grew, setGrew] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  const floor = Math.max(SEATS_MIN, least);
  const latest = useRef(value);
  latest.current = value;
  const fewer = useHoldRepeat(() => { setGrew(false); onChange(Math.max(floor, latest.current - 1)); });
  const more = useHoldRepeat(() => { setGrew(true); onChange(Math.min(SEATS_MAX, latest.current + 1)); });
  const settle = () => {
    if (typed === null) return;
    const n = Number.parseInt(typed, 10);
    if (Number.isFinite(n)) { setGrew(false); onChange(Math.min(SEATS_MAX, Math.max(floor, n))); }
    setTyped(null);
  };
  return (
    <div className="htc-seats">
      <span className="htc-seats-cups"><CupRow seats={value} freshLast={grew} /></span>
      <button type="button" className="htc-round tap-target" aria-label="One seat fewer, hold for more" disabled={value <= floor} {...fewer}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8H13" /></svg>
      </button>
      <span className="htc-seats-mid">
        <span className="htc-seat-count">
          <input className="htc-seat-n" type="text" inputMode="numeric" pattern="[0-9]*" name="seats" maxLength={2}
            aria-label="Seats for guests" data-testid="table-card-seats-number"
            value={typed ?? String(value)} size={Math.max(1, (typed ?? String(value)).length)}
            onFocus={event => { setTyped(String(value)); event.target.select(); }}
            onChange={event => setTyped(event.target.value.replace(/\D/g, ''))}
            onBlur={settle}
            onKeyDown={event => { if (event.key === 'Enter') { event.currentTarget.blur(); } }} />
          {' '}<span aria-live="polite">{value === 1 ? 'seat' : 'seats'} for guests</span>
        </span>
        <span className="htc-sub">and your own cup, the first</span>
      </span>
      <button type="button" className="htc-round tap-target" aria-label="One seat more, hold for more" disabled={value >= SEATS_MAX} {...more}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8H13M8 3V13" /></svg>
      </button>
    </div>
  );
}

/** How guests get a seat, as three drawn doors. */
export function DoorChoice({ value, doors, onChange }: { value: HostedTableDoor; doors: HostedTableDoor[]; onChange: (door: HostedTableDoor) => void }) {
  const shown = (['request', 'link', 'open'] as const).filter(door => doors.includes(door) || door === value);
  // The by-link way, until Teajia approves the host: named, so the choice is plain, but not yet a choice.
  const linkLater = !shown.includes('link');
  const id = useId();
  return (
    <div className="htc-doors" role="group" aria-label="How guests get a seat">
      <div className="htc-doors" role="radiogroup" aria-label="Seat options">
        {shown.map((door, index) => (
          <button key={door} type="button" role="radio" aria-checked={value === door} tabIndex={value === door ? 0 : -1}
            aria-labelledby={`${id}-${door}-name`} aria-describedby={`${id}-${door}`}
            className="htc-door" data-door={door} onClick={() => onChange(door)}
            onKeyDown={event => {
              const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1
                : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
              if (!step) return;
              event.preventDefault();
              const next = (index + step + shown.length) % shown.length;
              onChange(shown[next]);
              event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
            }}>
            <DoorDrawing kind={door} />
            <span><span id={`${id}-${door}-name`}>{DOOR_WORDS[door]}</span><i id={`${id}-${door}`}>{DOOR_HAPPENS[door]}</i></span>
          </button>
        ))}
      </div>
      {linkLater && (
        <p className="htc-door htc-door-later" data-door="link">
          <DoorDrawing kind="link" />
          <span>{DOOR_WORDS.link}<i>{DOOR_LATER}</i></span>
        </p>
      )}
    </div>
  );
}

function SpaceTile({ space, picked, onPick }: { space: TableCardSpace | null; picked: boolean; onPick: () => void }) {
  const cover = useSpaceCover(space ?? undefined);
  return (
    <button type="button" className={`htc-tile${cover ? '' : ' htc-drawn'}`} aria-pressed={picked} onClick={onPick}>
      {cover ? <img src={cover} alt="" className="htc-ph" loading="lazy" /> : <span className="htc-tile-drawing"><TeaTableDrawing /></span>}
      <span className="htc-tile-name">
        {space ? space.name : 'Somewhere else'}
        {space?.theirs && space.owner && <span className="htc-tile-owner">{space.owner}’s</span>}
      </span>
    </button>
  );
}

/** The photograph and the words over it: area, name, and which space. */
export function CardTop({ value, space, editing, onChange, onOpen, open, canSwitch, areaTestId, pageTitle, nameFixed }: {
  /** On a table already made: the area can still be written on the photograph, the name stands. */
  nameFixed?: boolean;
  value: TableCardValue; space: TableCardSpace | undefined; editing: boolean;
  onChange?: (next: Partial<TableCardValue>) => void; onOpen?: (tray: TableCardTray | null) => void; open?: TableCardTray | null;
  canSwitch?: boolean; areaTestId?: string; pageTitle?: boolean;
}) {
  const cover = useSpaceCover(space);
  const title = value.name.trim() || space?.name || 'A tea table';
  return (
    <div className={`htc-photo${cover ? '' : ' htc-drawn'}`}>
      {cover
        ? <img key={cover} src={cover} alt="" className="htc-ph htc-ph-in" />
        : <span className="htc-photo-drawing"><TeaTableDrawing /></span>}
      <span className="htc-shade" />
      {editing ? (
        <>
          <input className={`htc-area${canSwitch ? '' : ' htc-area-wide'}`} name="area" value={value.area} placeholder="Add the area" maxLength={80} aria-label="Area"
            readOnly={space?.theirs} onChange={event => onChange?.({ area: event.target.value })}
            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
          {canSwitch && (
            <button type="button" className="htc-other" aria-expanded={open === 'space'} onClick={() => onOpen?.(open === 'space' ? null : 'space')}>
              {space ? 'Other spaces' : 'A space'}<Chevron />
            </button>
          )}
          <span className="htc-words">
            {nameFixed
              ? <span className="htc-name" role={pageTitle ? 'heading' : undefined} aria-level={pageTitle ? 1 : undefined}>{title}</span>
              : <input className="htc-name" name="name" value={value.name} placeholder="Name the table" maxLength={120} aria-label="Name"
                onChange={event => onChange?.({ name: event.target.value })} />}
            {space && (!nameFixed || value.name.trim()) && <span className="htc-at">at {space.name}</span>}
          </span>
        </>
      ) : (
        <>
          {value.area.trim() && <span className="htc-area htc-area-wide" data-testid={areaTestId}>{value.area.trim()}</span>}
          <span className="htc-words">
            <span className="htc-name" role={pageTitle ? 'heading' : undefined} aria-level={pageTitle ? 1 : undefined}>{title}</span>
            {space && value.name.trim() && <span className="htc-at">at {space.name}</span>}
          </span>
        </>
      )}
    </div>
  );
}

export function Tray({ children }: { children: ReactNode }) {
  return <div className="htc-tray">{children}</div>;
}

/**
 * The card while the host writes it. One tray is open at a time; choosing
 * closes it, and choosing a day opens the hour when none is set yet.
 */
export function TableCardEditor({ value, onChange, spaces, otherSpaces = [], doors, open, onOpen, onAddSpace, timing, onTiming, dayButton, timeButton }: {
  dayButton?: Ref<HTMLButtonElement>; timeButton?: Ref<HTMLButtonElement>;
  value: TableCardValue; onChange: (next: Partial<TableCardValue>) => void;
  /** The end of the hour and the plan (GatheringTiming.tsx); both show when these are given. */
  timing?: GatheringTimingValue; onTiming?: (next: Partial<GatheringTimingValue>) => void;
  spaces: TableCardSpace[]; doors: HostedTableDoor[];
  /** Other people's shown spaces; a table at one waits on its owner's yes. */
  otherSpaces?: TableCardSpace[];
  open: TableCardTray | null; onOpen: (tray: TableCardTray | null) => void;
  /** Keeps a tea space of the host's own, named in the space tray; resolves with its id. */
  onAddSpace?: (space: { name: string; area: string }) => Promise<string>;
}) {
  const space = [...spaces, ...otherSpaces].find(s => s.id === value.spaceId);
  const pick = (s: TableCardSpace) => (
    <SpaceTile key={s.id} space={s} picked={value.spaceId === s.id}
      onPick={() => choose('space', { spaceId: s.id, area: s.area_hint?.trim() || (s.theirs ? '' : value.area) })} />
  );
  // The line just written writes itself in once.
  const [written, setWritten] = useState<TableCardTray | null>(null);
  const choose = (tray: TableCardTray, next: Partial<TableCardValue>, then: TableCardTray | null = null) => {
    onChange(next);
    setWritten(tray);
    onOpen(then);
  };
  // A line's words, with a quieter tail where the words have one ("4:00 to 6:00" and "in the afternoon").
  const line = (tray: TableCardTray, glyph: ReactNode, words: string, ask: string, tail = '') => (
    <button type="button" className="htc-line" aria-expanded={open === tray} onClick={() => onOpen(open === tray ? null : tray)}
      ref={tray === 'day' ? dayButton : tray === 'time' ? timeButton : undefined} data-testid={`table-card-${tray}`}>
      {glyph}
      <span key={words || ask} className={`htc-w${words ? (written === tray ? ' htc-written' : '') : ' htc-ask'}`}>
        {words || ask}{words && tail && <i className="htc-w-tail"> {tail}</i>}
      </span>
      <Chevron />
    </button>
  );
  return (
    <div className="htc-card" data-testid="table-card">
      <CardTop value={value} space={space} editing onChange={onChange} open={open} onOpen={onOpen}
        canSwitch={spaces.length > 0 || otherSpaces.length > 0 || Boolean(onAddSpace)} />
      {space?.theirs && (
        <p className="htc-asks" data-testid="table-card-asks">Opens once {space.owner || 'the space’s owner'} says yes.</p>
      )}
      {open === 'space' && (
        <Tray>
          <div className="htc-tiles">
            {spaces.map(pick)}
            <SpaceTile space={null} picked={value.spaceId === ''} onPick={() => choose('space', { spaceId: '' })} />
            {onAddSpace && (
              <NameSpaceTile onAdd={async named => {
                const id = await onAddSpace(named);
                choose('space', { spaceId: id, area: named.area });
              }} />
            )}
          </div>
          {otherSpaces.length > 0 && (
            <>
              <p className="htc-tray-head">Other spaces on Teajia</p>
              <div className="htc-tiles" data-testid="table-card-other-spaces">{otherSpaces.map(pick)}</div>
            </>
          )}
        </Tray>
      )}
      {line('day', <DayGlyph date={value.date} />, value.date ? dayWords(value.date) : '', 'Which day?')}
      {open === 'day' && <Tray><MoonCalendar value={value.date} onChange={date => choose('day', { date }, value.time ? null : 'time')} /></Tray>}
      {line('time', <SunGlyph time={value.time} />, ...hourLine(value.time, timing?.until ?? ''))}
      {open === 'time' && (
        <Tray>
          {timing && onTiming ? (
            <HourRange start={value.time} until={timing.until}
              onStart={time => {
                onChange({ time });
                // Two hours until the end is chosen; an end before the new start moves with it.
                if (!timing.until || timing.until <= time) onTiming({ until: clockPlus(time, 120) || '' });
              }}
              onUntil={until => { onTiming({ until }); setWritten('time'); onOpen(null); }} />
          ) : <WarmHours value={value.time} onChange={time => choose('time', { time })} />}
        </Tray>
      )}
      {timing && onTiming && (
        <button type="button" className="htc-line" aria-expanded={open === 'flow'} data-testid="table-card-flow"
          onClick={() => {
            if (open === 'flow') { onOpen(null); return; }
            // Opened with nothing written, the plan starts from a few ready lines.
            if (!timing.moments.length && !timing.flow) onTiming({ moments: readyMoments(value.time, timing.until) });
            onOpen('flow');
          }}>
          <PlanGlyph />
          <span className={`htc-w${planWords(timing) ? '' : ' htc-ask'}`}>{planWords(timing) || 'A plan, if you like'}</span>
          <Chevron />
        </button>
      )}
      {timing && onTiming && open === 'flow' && <Tray><PlanTray value={timing} start={value.time} onChange={onTiming} /></Tray>}
      <div className="htc-line htc-line-seats"><CupSeats value={value.seats} onChange={seats => onChange({ seats })} /></div>
      <div className="htc-line htc-line-doors" data-testid="table-card-door">
        <p className="htc-line-head">Who gets a seat</p>
        <DoorChoice value={value.door} doors={doors} onChange={door => onChange({ door })} />
      </div>
    </div>
  );
}

/** The link to send, written out under a card; a tap selects it. */
export function WrittenLink({ url, label, className = '' }: { url: string; label: string; className?: string }) {
  return (
    <input className={`htc-link ${className}`.trim()} type="text" aria-label={label} value={url} readOnly
      onFocus={event => event.target.select()} onClick={event => event.currentTarget.select()} />
  );
}

/** The card as made: nothing to edit, a gold keyline drawn round it once, the cups steaming. */
export function TableCardSealed({ value, space, until = '', hostPage }: {
  value: TableCardValue; space?: TableCardSpace; until?: string;
  /** On the host's own page for the table: the card is the page's title, the moon is named, and the cups and words say who has a seat. */
  hostPage?: { taken: number; steaming: boolean; seatsWords: string };
}) {
  const moon = hostPage && value.date ? moonEvent(readDay(value.date)) : null;
  const Card = hostPage ? 'header' : 'div';
  return (
    <Card className="htc-card htc-sealed" data-testid="table-card-sealed" data-host-card={hostPage ? 'sealed' : undefined}>
      <CardTop value={value} space={space} editing={false} pageTitle={Boolean(hostPage)} />
      <div className="htc-sealed-lines">
        {value.date && <p><DayGlyph date={value.date} />{dayWords(value.date)}{moon && <span className="htc-moon-word">{moon} moon</span>}</p>}
        {value.time && <p><SunGlyph time={value.time} />{rangeWords(value.time, until)}</p>}
        <p className="htc-sealed-seats" data-host-seats={hostPage ? true : undefined}>
          <CupRow seats={value.seats} taken={hostPage?.taken} steaming={hostPage?.steaming ?? true} />
          <span>{hostPage?.seatsWords ?? seatWords(value.seats)}</span>
        </p>
        <p data-host-door={hostPage ? value.door : undefined}><DoorDrawing kind={value.door} className="htc-glyph htc-glyph-door" />{DOOR_WORDS[value.door]}</p>
      </div>
      <svg className="htc-key" preserveAspectRatio="none" aria-hidden="true"><rect width="100%" height="100%" pathLength={1} /></svg>
    </Card>
  );
}

/**
 * A table's own page shows the card the host wrote (Adrian, 2026-12-05): the
 * space's photograph, the day with its moon, the hour, a cup for each seat
 * that fills as guests join, and the doors. Nothing to edit.
 */
export function TableGuestCard({ title, area, space, date, time, until = '', zone = '', seats, taken, door, children }: {
  title: string; area: string;
  /** The table's zone in words ("Bali time"), given only when the guest's own clock reads another hour; '' otherwise. */
  zone?: string;
  /** When it ends, on the table's clock; '' when the host gave no end. */
  until?: string;
  /** The shown tea space it is set in, with its cover; never where it is. */
  space: { id: string; name: string; cover: string | null } | null;
  date: string; time: string; seats: number; taken: number; door: HostedTableDoor;
  /** The doors under the card: join, write to the host, see the space. */
  children?: ReactNode;
}) {
  const value: TableCardValue = { spaceId: space?.id ?? '', area, name: title, date, time, seats, door };
  const shownSpace: TableCardSpace | undefined = space ? { id: space.id, name: space.name, photo_url: space.cover, theirs: true } : undefined;
  const free = Math.max(0, seats - taken);
  const moon = date ? moonEvent(readDay(date)) : null;
  return (
    // Its own ground, so the card reads the same off a tea space page.
    <div className="tsb htc-guest-ground"><div className="htc-card htc-sealed htc-guest" data-testid="table-guest-card">
      <CardTop value={value} space={shownSpace} editing={false} pageTitle areaTestId="session-area" />
      <div className="htc-sealed-lines">
        {date && <p><DayGlyph date={date} />{dayWords(date)}{moon && <span className="htc-moon-word">{moon} moon</span>}</p>}
        {time && <p><SunGlyph time={time} />{rangeWords(time, until)}{zone && `, ${zone}`}</p>}
        <p className="htc-sealed-seats" data-testid="table-guest-seats">
          <CupRow seats={seats} taken={taken} steaming />
          <span>{free === 0 ? 'The table is full' : free === seats ? seatWords(seats) : `${seatWords(free)} left`}</span>
        </p>
        <p><DoorDrawing kind={door} className="htc-glyph htc-glyph-door" />{GUEST_DOOR_WORDS[door]}</p>
      </div>
      {children && <div className="htc-guest-doors">{children}</div>}
      <svg className="htc-key" preserveAspectRatio="none" aria-hidden="true"><rect width="100%" height="100%" pathLength={1} /></svg>
    </div></div>
  );
}

/** How a guest gets a seat, said to the guest. */
const GUEST_DOOR_WORDS: Record<HostedTableDoor, string> = {
  request: 'The host says yes to each guest',
  link: 'Your name keeps a seat',
  open: 'Ask, and the host says yes',
};
