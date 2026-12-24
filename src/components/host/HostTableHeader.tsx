// The top of the host's page for one table: the card the host wrote when they
// made it (TableCard.tsx), now the table's own (Adrian, 2026-12-24: "it looked
// significantly better before when I went to host it"). The photograph, the
// name, and the written lines for the day, the hour, the cups and the door.
// While the table is ahead each line opens its tray, as it did when it was
// made, and one Save keeps what changed. Once it has ended the card is sealed,
// and "Change the table" (a step in the address) opens the lines again.
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../shared/Button';
import { api } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { useStepParam } from '../../hooks/useStepParam';
import { yourTablePlaceOpen } from '../../lib/yourTablePlace';
import { seatsTakenWord } from '../../lib/seatsWord';
import { dayWords, moonEvent, rangeWords, readDay, seatWords, tableClock } from '../../lib/tableWords';
import { sessionMoment } from '../../../shared/sessionEnd';
import { DoorDrawing } from '../teaSpace/drawings';
import type { HostedTableChange, HostedTableDoor } from '../../lib/hostingApi';
import {
  CardTop, Chevron, CupRow, CupSeats, DayGlyph, DoorChoice, MoonCalendar, SunGlyph, Tray, WarmHours, hourLine,
  type TableCardSpace, type TableCardValue,
} from './tableCard/TableCard';
import { DOOR_WORDS, TABLE_AREA_HINT, doorOf, hostTableQueryKey, type HostTablePartProps } from './hostTableParts';

/** Said beside Save while a new day or hour is picked and seats are taken: the guests hear of it (worker/src/tableMoved.ts). */
export function movedTellsLine(seatsTaken: number): string {
  return seatsTaken === 1 ? 'Your guest will be told the new day and hour.' : 'Your guests will be told the new day and hour.';
}

/** Whether the table's time is over, by the same end the worker reads. */
export function tableEnded(table: HostTablePartProps['detail']['table']): boolean {
  return sessionMoment({
    event_date: table.event_date, event_end_date: table.event_end_date,
    timezone: table.timezone, lifecycle_status: table.lifecycle_status,
  }) === 'after';
}

/** The tea space the table is set in, for its photograph. */
function useTableSpace(spaceId: string | null | undefined): TableCardSpace | undefined {
  const { user } = useAuth();
  const places = useQuery({
    queryKey: ['your-table', user?.email], queryFn: () => api.hosting.yourTable(), retry: false,
    enabled: yourTablePlaceOpen() && Boolean(spaceId),
  });
  return places.data?.places.find(place => place.id === spaceId);
}

type Line = 'day' | 'time' | 'seats' | 'door';

export function HostTableHeader({ tableId, detail }: HostTablePartProps) {
  const { table, doors } = detail;
  const queryClient = useQueryClient();
  const space = useTableSpace(table.space_id);
  const ended = tableEnded(table);
  const came = detail.guests.filter(guest => guest.attended === 1).length;
  const saved = tableClock(table.event_date, table.timezone);
  const until = table.event_end_date ? tableClock(table.event_end_date, table.timezone).time : '';
  // What the host is changing; a line not in it is as saved.
  const [draft, setDraft] = useState<Partial<{ date: string; time: string; seats: number; door: HostedTableDoor; area: string }>>({});
  // The open tray is a step in the address, so Back closes it.
  const [open, setOpen] = useStepParam('line');
  const [changing, setChanging] = useStepParam('card');
  const mayChange = table.lifecycle_status === 'published';
  const editing = mayChange && (!ended || changing === 'change');
  const value: TableCardValue = {
    spaceId: table.space_id ?? '', name: space?.name === table.title ? '' : table.title,
    area: draft.area ?? table.area_hint ?? '', date: draft.date ?? saved.date, time: draft.time ?? saved.time,
    seats: draft.seats ?? table.seats, door: draft.door ?? doorOf(table.door),
  };
  const next: HostedTableChange = {};
  if (value.door !== doorOf(table.door)) next.door = value.door;
  if (value.seats !== table.seats) next.seats = value.seats;
  if (value.date !== saved.date || value.time !== saved.time) { next.date = value.date; next.time = value.time; }
  if (value.area.trim() !== (table.area_hint ?? '')) next.area = value.area.trim() || null;
  const changed = Object.keys(next).length > 0;
  const change = useMutation({
    mutationFn: (sent: HostedTableChange) => api.tables.change(tableId, sent),
    retry: false,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: hostTableQueryKey(tableId) });
      setDraft({});
      if (open) setOpen(null, { refine: true }); // history: refine
    },
  });
  const tasting = useMutation({
    mutationFn: (on: boolean) => api.tables.setTasting(tableId, on),
    retry: false,
    onSettled: () => queryClient.invalidateQueries({ queryKey: hostTableQueryKey(tableId) }),
  });
  const isTasting = tasting.isPending ? tasting.variables === true : table.is_tasting === true;
  const today = tableClock(new Date().toISOString(), table.timezone).date;
  const moon = value.date ? moonEvent(readDay(value.date)) : null;
  const [hour, , tail] = hourLine(value.time, until);
  const pick = (part: typeof draft) => {
    setDraft(now => ({ ...now, ...part }));
    setOpen(null, { refine: true }); // history: refine
  };

  const line = (key: Line, glyph: ReactNode, words: ReactNode) => (
    <button type="button" className="htc-line" aria-expanded={open === key} data-host-line={key} data-host-door={key === 'door' ? value.door : undefined}
      onClick={() => setOpen(open === key ? null : key)}>
      {glyph}<span className="htc-w">{words}</span><Chevron />
    </button>
  );
  const cups = <CupRow seats={value.seats} taken={ended ? came : table.seats_taken} steaming={!ended} />;

  if (!editing) {
    return (
      <header className="htc-card htc-sealed" data-host-card="sealed">
        <CardTop value={value} space={space} editing={false} pageTitle />
        <div className="htc-sealed-lines">
          <p><DayGlyph date={value.date} />{dayWords(value.date)}{moon && <span className="htc-moon-word">{moon} moon</span>}</p>
          <p><SunGlyph time={value.time} />{rangeWords(value.time, until)}</p>
          <p className="htc-sealed-seats" data-host-seats>{cups}<span>{ended ? seatWords(table.seats) : seatsTakenWord(table.seats_taken, table.seats)}</span></p>
          <p data-host-door={table.door ?? 'request'}><DoorDrawing kind={value.door} className="htc-glyph htc-glyph-door" />{DOOR_WORDS[value.door]}</p>
        </div>
        <svg className="htc-key" preserveAspectRatio="none" aria-hidden="true"><rect width="100%" height="100%" pathLength={1} /></svg>
      </header>
    );
  }

  return (
    <header className="htc-card" data-host-card="open">
      <CardTop value={value} space={space} editing nameFixed pageTitle onChange={part => setDraft(now => ({ ...now, ...part }))} />
      {line('day', <DayGlyph date={value.date} />, <>{dayWords(value.date)}{moon && <i className="htc-w-tail"> {moon} moon</i>}</>)}
      {open === 'day' && <Tray><MoonCalendar value={value.date < today ? today : value.date} onChange={date => pick({ date })} /></Tray>}
      {line('time', <SunGlyph time={value.time} />, <>{hour}{tail && <i className="htc-w-tail"> {tail}</i>}</>)}
      {open === 'time' && <Tray><WarmHours value={value.time} onChange={time => pick({ time })} /></Tray>}
      <button type="button" className="htc-line htp-line-cups" aria-expanded={open === 'seats'} data-host-line="seats" data-host-seats
        onClick={() => setOpen(open === 'seats' ? null : 'seats')}>
        {cups}<span className="htp-line-sub">{seatsTakenWord(table.seats_taken, value.seats)}</span><Chevron />
      </button>
      {open === 'seats' && <Tray><CupSeats value={value.seats} least={table.seats_taken} onChange={seats => setDraft(now => ({ ...now, seats }))} /></Tray>}
      {line('door', <DoorDrawing kind={value.door} className="htc-glyph htc-glyph-door" />, DOOR_WORDS[value.door])}
      {open === 'door' && <Tray><DoorChoice value={value.door} doors={doors} onChange={door => pick({ door })} /></Tray>}
      {typeof table.is_tasting === 'boolean' && (
        <label className="htc-line htc-tick htp-line-tick">
          <input type="checkbox" role="switch" checked={isTasting} aria-checked={isTasting} disabled={tasting.isPending}
            onChange={event => tasting.mutate(event.target.checked)} data-testid="host-table-tasting" />
          This is a tasting
        </label>
      )}
      {tasting.isError && <p className="htp-quiet htp-card-save" role="alert">{tasting.error.message}</p>}
      {(changed || change.isError || (ended && changing === 'change')) && (
        <div className="htp-card-save">
          {next.date && table.seats_taken > 0 && <p className="htp-quiet" data-host-when-tells>{movedTellsLine(table.seats_taken)}</p>}
          {next.area && <p className="htp-quiet">{TABLE_AREA_HINT}</p>}
          {change.isError && <p className="htp-quiet" role="alert">{change.error.message}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="quiet" className="tap-target"
              onClick={() => { setDraft({}); if (ended) setChanging(null); }}>{changed ? 'Cancel' : 'Done'}</Button>
            {changed && (
              <Button type="button" className="tap-target" disabled={change.isPending} onClick={() => change.mutate(next)}>
                {change.isPending ? 'Saving…' : 'Save'}
              </Button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
