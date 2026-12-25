// /account/host/:id: one of the host's own tables. The page is the card the
// host wrote (HostTableHeader), on the card's ground, and under it what the
// table asks for now (tableMoments.tsx): a table to come leads with the link
// to send, who has asked and the teas; a table that has ended leads with who
// came, the words, the teas, the photographs and the thank-you.
//
// Each line opens its part in place, as the card's own lines do (Adrian,
// 2026-12-24, picked "The card opens"). Every open part is a step in the address through useStepParam, so back and
// forward walk between them.
//
// While Launch 2 is closed (on the site, or still on the worker), and for
// anyone who is not this table's host, the page is the site's own not-found
// page, the same as an address that never existed (A10-3, A10-8).
import { Fragment, Suspense, lazy, useRef, useState, type FormEvent } from 'react';
import { PageBack } from '../components/shared/PageBack';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/shared/Button';
import { anyoneHostsOpen } from '../lib/anyoneHosts';
import { HostTableHeader } from '../components/host/HostTableHeader';
import { TableDoors, TableSend, nextMoment, useTableMoments, type TableMoment } from '../components/host/tableMoments';
import { Chevron } from '../components/host/tableCard/TableCard';
import { SeatNoticeList } from '../components/host/SeatNoticeList';
import { TeaSpaceRoot } from '../components/teaSpace/TeaSpaceBands';
import { hostTableQueryKey, tableQuiet, tableText, type HostTablePartProps } from '../components/host/hostTableParts';
import { useAuth } from '../hooks/useAuth';
import { useStepParam } from '../hooks/useStepParam';
import { api, hasToken } from '../lib/api';
import { authPagePath } from '../lib/authNavigation';
import { fewHostsOpen } from '../lib/fewHosts';
import { PART_QUERY, partView } from '../lib/closedPart';
import { SiteNotFound } from '../components/SiteNotFound';
import { LoadFailed } from '../components/shared/LoadFailed';

// The shop's own pour page, given this table: it pours into the table's tea list (`?pour=1`).
const PourView = lazy(() => import('../admin/views/PourView'));

export default function HostedTablePage() {
  if (!fewHostsOpen()) return <SiteNotFound />;
  return <OwnTable />;
}

/** How often a host's open table reads its guests again. */
const TABLE_LIVE_MS = 15_000;

function OwnTable() {
  const { id = '' } = useParams();
  const { pathname, search } = useLocation();
  const { isSessionReady } = useAuth();
  const signedIn = hasToken();
  const table = useQuery({
    queryKey: hostTableQueryKey(id),
    queryFn: () => api.tables.get(id),
    enabled: signedIn && isSessionReady && Boolean(id),
    ...PART_QUERY,
    // Who is going, live while the host has the table open (Adrian, 2026-12-15:
    // "you should be able to real time and live see who's going").
    refetchInterval: TABLE_LIVE_MS,
  });
  const view = partView(table);
  const [pouring] = useStepParam('pour');

  if (!signedIn) return <Navigate replace to={authPagePath('signin', pathname + search)} />;
  if (!id || view.state === 'closed' || (table.error as { status?: number } | null)?.status === 403) return <SiteNotFound />;
  let content;
  if (!isSessionReady || view.state === 'loading' || view.state === 'off') content = <p className={tableText} role="status">Opening the table…</p>;
  else if (view.state === 'failed') content = <LoadFailed sentence="Could not open the table just now." onRetry={view.retry} />;
  else if (pouring) return <Suspense fallback={null}><PourView tableId={id} /></Suspense>;
  else content = <TableLines tableId={id} detail={view.data} />;
  return (
    <TeaSpaceRoot padNav>
      <div className="htp" data-host-page="table">
        <PageBack fallback="/account/host" className="htp-back justify-self-start" />
        {content}
      </div>
    </TeaSpaceRoot>
  );
}

/** What a moment reads as: its answer, or its question in the card's italic. */
const momentWords = (moment: TableMoment) => (
  <span className={`htc-w${moment.words ? '' : ' htc-ask'}`}>{moment.words || moment.ask}</span>
);

/**
 * Under the card the table's moments are more written lines, and each opens
 * its part in place, as the card's own lines open their trays. One is open at a time; the first one unanswered starts open.
 */
function TableLines(props: HostTablePartProps) {
  const { ended, moments, ready } = useTableMoments(props);
  const [part, setPart] = useStepParam('part');
  // What was next when the page opened stays open while the host answers it:
  // adding the first guest must not close the line the second is written on.
  const [first, setFirst] = useState<ReturnType<typeof nextMoment>>();
  if (ready && first === undefined) setFirst(nextMoment(moments));
  // An older link's part (`after`, `guests`) opens what is next too.
  // A line the address names opens at once, even while the others are still being read,
  // and one that is open stays open while saving who came reads them again.
  const has = (key: TableMoment['key'] | null | undefined) => moments.some(moment => moment.key === key);
  // Once the last guest asking is answered, their line goes and who is coming opens, where the host can write to them.
  const allAnswered = (first === 'asked' || part === 'asked') && !has('asked') && has('coming');
  const next = allAnswered ? 'coming' : first && has(first) ? first : nextMoment(moments);
  const open = part === 'none' ? null : moments.find(moment => moment.key === part && !moment.waits)?.key ?? (first === undefined ? null : next);
  const notices = <SeatNoticeList notices={props.detail.notices ?? []} headingId="host-table-notices" />;
  return (
    <>
      <HostTableHeader {...props} />
      {!ended && <TableSend {...props} />}
      <div className="htp-main space-y-6">
        {!ended && notices}
        <div className="htc-card htp-lines" data-host-lines>
          {moments.map(moment => (
            <Fragment key={moment.key}>
              <button type="button" className="htc-line" aria-expanded={open === moment.key} disabled={moment.waits} data-host-moment={moment.key}
                onClick={() => setPart(open === moment.key ? 'none' : moment.key)}>
                {moment.glyph}{momentWords(moment)}{!moment.waits && <Chevron />}
              </button>
              {open === moment.key && <div className="htc-tray htp-part">{moment.body}</div>}
            </Fragment>
          ))}
        </div>
        {ended && notices}
      </div>
      <TableDoors {...props}>{anyoneHostsOpen() && <SameTableAgain {...props} />}</TableDoors>
    </>
  );
}

/**
 * The day and time a week after a table, on the table's own clock, for the
 * "Same table again" form (review A11-13). Falls back to the device's zone.
 */
export function aWeekOn(eventDate: string, timezone: string | null, now = Date.now()): { date: string; time: string } {
  const at = Date.parse(eventDate);
  // A table long past starts the next one a week from today, at its own time.
  const base = Number.isFinite(at) ? at : now;
  let next = base + 7 * 24 * 60 * 60 * 1000;
  while (next <= now) next += 7 * 24 * 60 * 60 * 1000;
  const format = (zone?: string) => new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(next));
  let parts: Intl.DateTimeFormatPart[];
  try { parts = format(timezone ?? undefined); } catch { parts = format(); }
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

/**
 * Same table again (review A11-13): one tap opens a form already filled from
 * this table, a week on; making it copies the table with its teas and way,
 * as the same_table_again tool does. The form is a step in the address.
 */
function SameTableAgain({ tableId, detail }: HostTablePartProps) {
  const [step, setStep] = useStepParam('again');
  const navigate = useNavigate();
  const saving = useRef(false);
  const start = aWeekOn(detail.table.event_date, detail.table.timezone);
  const make = useMutation({
    mutationFn: (when: { date: string; time: string }) => api.tables.again(tableId, when),
    retry: false,
    onSuccess: made => navigate(`/account/host/${encodeURIComponent(made.id)}`),
  });
  if (step !== 'form') {
    return (
      <Button type="button" variant="quiet" className="tap-target" onClick={() => setStep('form')}>Same table again</Button>
    );
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const fields = new FormData(event.currentTarget);
    saving.current = true;
    make.mutate({ date: String(fields.get('date')), time: String(fields.get('time')) }, { onSettled: () => { saving.current = false; } });
  }
  const labelClass = 'htp-label grid min-w-0 flex-1 gap-1';
  return (
    <form className="htp-again" onSubmit={submit} data-host-again>
      <p className="htp-sub">The same table, on a new day</p>
      <div className="flex flex-wrap gap-3">
        <label className={labelClass}>
          Day
          <input type="date" name="date" className="btn-field block min-h-tap w-full min-w-0" defaultValue={start.date} required />
        </label>
        <label className={labelClass}>
          Time
          <input type="time" name="time" className="btn-field block min-h-tap w-full min-w-0" defaultValue={start.time} required />
        </label>
      </div>
      {detail.table.timezone && <p className={tableQuiet}>Time zone: {detail.table.timezone.replace(/_/g, ' ')}</p>}
      {make.isError && <p className={tableQuiet} role="alert">{(make.error as Error).message}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="quiet" className="tap-target" onClick={() => setStep(null)}>Cancel</Button>
        <Button type="submit" className="tap-target" disabled={make.isPending}>{make.isPending ? 'Making the table…' : 'Make the table'}</Button>
      </div>
    </form>
  );
}
