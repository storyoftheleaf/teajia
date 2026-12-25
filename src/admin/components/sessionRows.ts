import { sessionClock, zoneIfElsewhere } from '../../../shared/sessionClock';
import type { TeaEvent } from '../../types/events';

/** A tasting as GET /api/sessions lists it. */
export interface TastingRecord {
  id: string;
  title?: string | null;
  status: 'active' | 'completed';
  created_at: string;
  completed_at?: string | null;
  member_count: number;
  tea_count: number;
  /** The table it is tied to, when it is. Its day and place come from there. */
  event_id?: string | null;
  /** The code guests can still use now. */
  join_code?: string | null;
}

export type SessionTab = 'upcoming' | 'past' | 'drafts';

interface RowBase {
  key: string;
  to: string;
  title: string;
  /** Day, hour and place in words, in the order they are read. */
  facts: string[];
  tabs: SessionTab[];
  status: string;
  at: number;
  search: string;
}
export type SessionRow =
  | RowBase & { kind: 'table'; event: TeaEvent }
  | RowBase & { kind: 'tasting'; tasting: TastingRecord };

const HALF_A_YEAR = 182 * 86_400_000;
/** The table's own clock, with the year on a day far from now. Its zone is named only for someone whose clock reads another hour. */
function dayAndHour(value: string, now: number, zone?: string | null): string[] {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return [];
  const clock = sessionClock(value, zone ?? undefined);
  const day = date.toLocaleDateString('en-US', { timeZone: clock && zone ? zone : undefined, weekday: 'short', month: 'short', day: 'numeric', year: Math.abs(date.getTime() - now) < HALF_A_YEAR ? undefined : 'numeric' });
  const elsewhere = zoneIfElsewhere(value, zone);
  return [day, clock ? [clock.hour, elsewhere].filter(Boolean).join(', ') : date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })];
}

const placeOf = (event: TeaEvent) => event.areaHint || event.locationName || '';
/** The words a date is searched by, the year among them. */
const longDay = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
export const spacedCode = (code: string) => code.replace(/^(\d{3})(\d{3})$/, '$1 $2');

/** Every table and tasting as one list. A tasting stays in Upcoming until its host ends it. */
export function sessionRows(events: TeaEvent[], tastings: TastingRecord[], now = Date.now()): SessionRow[] {
  const byId = new Map(events.map(event => [event.id, event]));
  const tables = events.map((event): SessionRow => {
    const at = new Date(event.eventDate).getTime();
    const past = at < now;
    const draft = event.status === 'draft';
    const facts = [...dayAndHour(event.eventDate, now, event.timezone), placeOf(event)].filter(Boolean);
    return {
      kind: 'table', key: `table-${event.id}`, to: `/admin/events/${event.id}`, title: event.title, facts, status: event.status, at, event,
      tabs: [...(past ? ['past' as const] : draft ? [] : ['upcoming' as const]), ...(draft ? ['drafts' as const] : [])],
      search: ['table', event.title, event.subtitle, ...facts, longDay(event.eventDate), event.locationName, event.areaHint, event.status].join(' ').toLowerCase(),
    };
  });
  const tasted = tastings.map((tasting): SessionRow => {
    const event = tasting.event_id ? byId.get(tasting.event_id) : undefined;
    const when = event?.eventDate ?? tasting.created_at;
    const open = tasting.status === 'active';
    const title = tasting.title || event?.title || 'Tasting';
    const facts = [...dayAndHour(when, now, event?.timezone), event ? placeOf(event) : ''].filter(Boolean);
    const status = open ? 'open' : 'completed';
    // Left open for more than a day: its code has run out, so it waits under what is still to come.
    const left = open && new Date(when).getTime() < now - 86_400_000;
    return {
      kind: 'tasting', key: `tasting-${tasting.id}`, to: `/admin/tasting-events/${tasting.id}`, title, facts, status, tasting,
      at: left ? Infinity : new Date(when).getTime(), tabs: [open ? 'upcoming' : 'past'],
      search: ['tasting', title, ...facts, longDay(when), event?.locationName, event?.areaHint, status, tasting.join_code, tasting.join_code && spacedCode(tasting.join_code)].join(' ').toLowerCase(),
    };
  });
  return [...tables, ...tasted];
}

/** One tab's rows, or all of them (tab null), that hold the searched words: the next first, what is past last first. */
export function pickSessions(rows: SessionRow[], tab: SessionTab | null, query = ''): SessionRow[] {
  const words = query.trim().toLowerCase();
  const picked = rows.filter(row => (!tab || row.tabs.includes(tab)) && row.search.includes(words));
  const isPast = (row: SessionRow) => row.tabs.includes('past');
  return picked.sort((a, b) => Number(isPast(a)) - Number(isPast(b)) || (isPast(a) ? b.at - a.at : a.at === b.at ? 0 : a.at - b.at));
}
