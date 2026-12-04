// The table card (Host a table, Adrian 2026-12-04: "I don't want it to look
// like a form... a fun, dynamic way to add your things"). The host makes a
// table by writing its invitation: the tea space's photograph edge to edge,
// the name typed onto it, and four written lines (day, hour, cups, door) that
// open their choices in place. Sealed, the same card is the table as made.
// Design: Fable's option 1, "The card writes itself"
// (project files host-table-facelift/options.md).
import { useState, type ReactNode } from 'react';
import { DoorDrawing, SeatCup, TeaTableDrawing } from '../../teaSpace/drawings';
import { mediaUrl } from '../../../lib/mediaUrl';
import type { HostedTableDoor } from '../../../lib/hostingApi';
import {
  WARM_HOURS, clockWords, comingDays, dayValue, dayWords, hourWords, moonPhase, moonWord, readDay, seatWords, weekdayShort,
} from '../../../lib/tableWords';
import { DOOR_WORDS } from '../hostTableParts';
import { useTeaSpaceOwner } from '../TeaSpacePageEditor';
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
export interface TableCardSpace { id: string; name: string; area_hint?: string | null; photo_url?: string | null }
export type TableCardTray = 'space' | 'day' | 'time' | 'door';

const SEATS_MIN = 1;
const SEATS_MAX = 40;

/** The space's cover: the first photograph on its page, else the one kept with the place. */
function useSpaceCover(space: TableCardSpace | undefined): string | null {
  const { answer } = useTeaSpaceOwner(space?.id ?? '', Boolean(space));
  const first = answer.data?.page.photos[0];
  if (first) return mediaUrl(first);
  return space?.photo_url ?? null;
}

const Chevron = () => (
  <svg className="htc-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4 L6 8 L10 4" /></svg>
);

function Moon({ day, size = 5 }: { day: Date; size?: number }) {
  const p = moonPhase(day);
  const k = Math.cos(2 * Math.PI * p);
  const rx = (Math.abs(k) * size).toFixed(2);
  const lit = `M0 ${-size} A${size} ${size} 0 0 1 0 ${size} A${rx} ${size} 0 0 ${k > 0 ? 0 : 1} 0 ${-size}Z`;
  return (
    <svg className="htc-moon" viewBox={`${-size - 1} ${-size - 1} ${size * 2 + 2} ${size * 2 + 2}`} aria-hidden="true">
      <circle className="htc-moon-rim" r={size} />
      <path className="htc-moon-lit" d={lit} transform={p < 0.5 ? undefined : 'scale(-1 1)'} />
    </svg>
  );
}

function SunGlyph({ time }: { time: string }) {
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

function DayGlyph({ date }: { date: string }) {
  if (!date) return <svg className="tsb-dr htc-glyph" viewBox="-12 -12 24 24" aria-hidden="true"><circle className="tsb-dash" r="8" /></svg>;
  return <span className="htc-glyph htc-glyph-moon"><Moon day={readDay(date)} size={8} /></span>;
}

/** The cups on their line, one per seat, wrapping past a row. */
export function CupRow({ seats, steaming, freshLast }: { seats: number; steaming?: boolean; freshLast?: boolean }) {
  return (
    <span className={`htc-cups${steaming ? ' steaming' : ''}`} aria-hidden="true">
      {Array.from({ length: seats }, (_, i) => (
        <SeatCup key={i} delay={(i * 260) % 2600} className={freshLast && i === seats - 1 ? 'htc-cup-new' : undefined} />
      ))}
    </span>
  );
}

/** The coming fourteen days, each with its moon, and "another day" for the device's own picker. */
export function ComingDays({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const days = comingDays(14);
  const today = dayValue(days[0]);
  return (
    <div>
      <div className="htc-days" role="group" aria-label="The coming days">
        {days.map(day => {
          const v = dayValue(day);
          return (
            <button key={v} type="button" className="htc-day" aria-pressed={value === v} onClick={() => onChange(v)}
              aria-label={`${dayWords(v)}, ${moonWord(day)}`}>
              <span className="htc-day-w">{weekdayShort(day)}</span>
              <span className="htc-day-n">{day.getDate()}</span>
              <Moon day={day} />
            </button>
          );
        })}
      </div>
      <label className="htc-another">
        another day
        <input type="date" name="date" min={today} value={value} aria-label="Another day" onChange={event => event.target.value && onChange(event.target.value)} />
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

/** The seats as cups, one fewer and one more; `least` keeps it above the seats already taken. */
export function CupSeats({ value, onChange, least = SEATS_MIN }: { value: number; onChange: (seats: number) => void; least?: number }) {
  const [grew, setGrew] = useState(false);
  const floor = Math.max(SEATS_MIN, least);
  return (
    <div className="htc-seats">
      <button type="button" className="htc-round tap-target" aria-label="One seat fewer" disabled={value <= floor}
        onClick={() => { setGrew(false); onChange(Math.max(floor, value - 1)); }}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8H13" /></svg>
      </button>
      <span className="htc-seats-mid">
        <CupRow seats={value} freshLast={grew} />
        <span className="htc-sub" aria-live="polite">{seatWords(value)}</span>
      </span>
      <button type="button" className="htc-round tap-target" aria-label="One seat more" disabled={value >= SEATS_MAX}
        onClick={() => { setGrew(true); onChange(Math.min(SEATS_MAX, value + 1)); }}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8H13M8 3V13" /></svg>
      </button>
    </div>
  );
}

/** How guests get a seat, as three drawn doors. */
export function DoorChoice({ value, doors, onChange }: { value: HostedTableDoor; doors: HostedTableDoor[]; onChange: (door: HostedTableDoor) => void }) {
  const shown = (['request', 'link', 'open'] as const).filter(door => doors.includes(door) || door === value);
  return (
    <div className="htc-doors" role="group" aria-label="How guests get a seat">
      {shown.map(door => (
        <button key={door} type="button" role="radio" aria-checked={value === door} className="htc-door" data-door={door}
          onClick={() => onChange(door)}>
          <DoorDrawing kind={door} />
          <span>{DOOR_WORDS[door]}</span>
        </button>
      ))}
    </div>
  );
}

function SpaceTile({ space, picked, onPick }: { space: TableCardSpace | null; picked: boolean; onPick: () => void }) {
  const cover = useSpaceCover(space ?? undefined);
  return (
    <button type="button" className={`htc-tile${cover ? '' : ' htc-drawn'}`} aria-pressed={picked} onClick={onPick}>
      {cover ? <img src={cover} alt="" className="htc-ph" loading="lazy" /> : <span className="htc-tile-drawing"><TeaTableDrawing /></span>}
      <span className="htc-tile-name">{space ? space.name : 'Somewhere else'}</span>
    </button>
  );
}

/** The photograph and the words over it: area, name, and which space. */
function CardTop({ value, space, editing, onChange, onOpen, open, canSwitch }: {
  value: TableCardValue; space: TableCardSpace | undefined; editing: boolean;
  onChange?: (next: Partial<TableCardValue>) => void; onOpen?: (tray: TableCardTray | null) => void; open?: TableCardTray | null;
  canSwitch?: boolean;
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
          <input className="htc-area" name="area" value={value.area} placeholder="Add the area" maxLength={80} aria-label="Area"
            onChange={event => onChange?.({ area: event.target.value })} />
          {canSwitch && (
            <button type="button" className="htc-other" aria-expanded={open === 'space'} onClick={() => onOpen?.(open === 'space' ? null : 'space')}>
              {space ? 'Other spaces' : 'A space'}<Chevron />
            </button>
          )}
          <span className="htc-words">
            <input className="htc-name" name="name" value={value.name} placeholder="Name the table" maxLength={120} aria-label="Name"
              onChange={event => onChange?.({ name: event.target.value })} />
            {space && <span className="htc-at">at {space.name}</span>}
          </span>
        </>
      ) : (
        <>
          {value.area.trim() && <span className="htc-area">{value.area.trim()}</span>}
          <span className="htc-words">
            <span className="htc-name">{title}</span>
            {space && value.name.trim() && <span className="htc-at">at {space.name}</span>}
          </span>
        </>
      )}
    </div>
  );
}

function Tray({ children }: { children: ReactNode }) {
  return <div className="htc-tray">{children}</div>;
}

/**
 * The card while the host writes it. One tray is open at a time; choosing
 * closes it, and choosing a day opens the hour when none is set yet.
 */
export function TableCardEditor({ value, onChange, spaces, doors, open, onOpen }: {
  value: TableCardValue; onChange: (next: Partial<TableCardValue>) => void;
  spaces: TableCardSpace[]; doors: HostedTableDoor[];
  open: TableCardTray | null; onOpen: (tray: TableCardTray | null) => void;
}) {
  const space = spaces.find(s => s.id === value.spaceId);
  // The line just written writes itself in once.
  const [written, setWritten] = useState<TableCardTray | null>(null);
  const choose = (tray: TableCardTray, next: Partial<TableCardValue>, then: TableCardTray | null = null) => {
    onChange(next);
    setWritten(tray);
    onOpen(then);
  };
  const line = (tray: TableCardTray, glyph: ReactNode, words: string, ask: string) => (
    <button type="button" className="htc-line" aria-expanded={open === tray} onClick={() => onOpen(open === tray ? null : tray)}
      data-testid={`table-card-${tray}`}>
      {glyph}
      <span key={words || ask} className={`htc-w${words ? (written === tray ? ' htc-written' : '') : ' htc-ask'}`}>{words || ask}</span>
      <Chevron />
    </button>
  );
  return (
    <div className="htc-card" data-testid="table-card">
      <CardTop value={value} space={space} editing onChange={onChange} open={open} onOpen={onOpen} canSwitch={spaces.length > 0} />
      {open === 'space' && (
        <Tray>
          <div className="htc-tiles">
            {spaces.map(s => (
              <SpaceTile key={s.id} space={s} picked={value.spaceId === s.id}
                onPick={() => choose('space', { spaceId: s.id, area: s.area_hint?.trim() || value.area })} />
            ))}
            <SpaceTile space={null} picked={value.spaceId === ''} onPick={() => choose('space', { spaceId: '' })} />
          </div>
        </Tray>
      )}
      {line('day', <DayGlyph date={value.date} />, value.date ? dayWords(value.date) : '', 'Which day?')}
      {open === 'day' && <Tray><ComingDays value={value.date} onChange={date => choose('day', { date }, value.time ? null : 'time')} /></Tray>}
      {line('time', <SunGlyph time={value.time} />, value.time ? hourWords(value.time) : '', 'What hour?')}
      {open === 'time' && <Tray><WarmHours value={value.time} onChange={time => choose('time', { time })} /></Tray>}
      <div className="htc-line htc-line-seats"><CupSeats value={value.seats} onChange={seats => onChange({ seats })} /></div>
      {line('door', <DoorDrawing kind={value.door} className="htc-glyph htc-glyph-door" />, DOOR_WORDS[value.door], '')}
      {open === 'door' && <Tray><DoorChoice value={value.door} doors={doors} onChange={door => choose('door', { door })} /></Tray>}
    </div>
  );
}

/** The card as made: nothing to edit, a gold keyline drawn round it once, the cups steaming. */
export function TableCardSealed({ value, space }: { value: TableCardValue; space?: TableCardSpace }) {
  return (
    <div className="htc-card htc-sealed" data-testid="table-card-sealed">
      <CardTop value={value} space={space} editing={false} />
      <div className="htc-sealed-lines">
        {value.date && <p><DayGlyph date={value.date} />{dayWords(value.date)}</p>}
        {value.time && <p><SunGlyph time={value.time} />{hourWords(value.time)}</p>}
        <p className="htc-sealed-seats"><CupRow seats={value.seats} steaming /><span>{seatWords(value.seats)}</span></p>
        <p><DoorDrawing kind={value.door} className="htc-glyph htc-glyph-door" />{DOOR_WORDS[value.door]}</p>
      </div>
      <svg className="htc-key" preserveAspectRatio="none" aria-hidden="true"><rect width="100%" height="100%" pathLength={1} /></svg>
    </div>
  );
}
