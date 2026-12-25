import { useCallback, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '../components/shared/Button';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useAuth } from '../hooks/useAuth';
import { useStepParam } from '../hooks/useStepParam';
import { api, hasToken, type HostedTableDoor, type SpaceAskState } from '../lib/api';
import { authPagePath } from '../lib/authNavigation';
import { fewHostsOpen } from '../lib/fewHosts';
import { yourTablePlaceOpen } from '../lib/yourTablePlace';
import { YourTablePlaceSection } from '../components/host/YourTablePlace';
import { HostCirclesSection } from '../components/host/HostCircles';
import { circlesOpen } from '../lib/circles';
import { HostAssistantSection } from '../components/host/HostAssistant';
import { HostRecordDownload } from '../components/host/HostRecordDownload';
import { hostTokensOpen } from '../lib/hostTokens';
import { doorOf } from '../components/host/hostTableParts';
import { ShareLinkRow } from '../components/shared/ShareLinkRow';
import { HostWalk, walkDoors } from '../components/host/HostWalk';
import StoryEditorBar from './read/StoryEditorBar';
import { StoryEditProvider } from './read/storyEdit';
import { TeaSpaceRoot } from '../components/teaSpace/TeaSpaceBands';
import {
  TableCardEditor, TableCardSealed, WrittenLink, type TableCardSpace, type TableCardTray, type TableCardValue,
} from '../components/host/tableCard/TableCard';
import { timingPayload, type GatheringTimingValue } from '../components/host/tableCard/GatheringTiming';
import { dayWords, tableClock } from '../lib/tableWords';
import { tableFormDefaults } from '../lib/tableDefaults';
import { LoadFailed } from '../components/shared/LoadFailed';
import { PageBack } from '../components/shared/PageBack';
import { PART_QUERY, partView } from '../lib/closedPart';
import { isTeajiaWork, useTeaSpaces } from '../lib/teaHousesApi';
import { mediaUrl } from '../lib/mediaUrl';
import { SpaceAsksSection } from '../components/host/SpaceAsks';
import { EarlierTable } from '../components/host/EarlierTable';

const textClass = `${TYPOGRAPHY_CLASSES.body} text-tea-text-sec`;
const HOST_UNAVAILABLE = 'New tables are temporarily unavailable.';
/** The card itself, a step past the walk a new host meets first. */
const SET_TABLE = '/account/host?set=1';

// Home and the footer always lead here. A closed service can explain that
// without ever looking up or exposing a private table.
function HostingUnavailable() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-6 pb-nav space-y-6">
      <PageBack fallback="/" />
      <h1 className={TYPOGRAPHY_CLASSES.h1}>{HOST_UNAVAILABLE}</h1>
    </div>
  );
}

export default function HostTablePage() {
  return fewHostsOpen() ? <HostingAccess /> : <HostingUnavailable />;
}

function HostingAccess() {
  const { pathname, search } = useLocation();
  const { user, isSessionReady } = useAuth();
  const signedIn = hasToken();
  const hosting = useQuery({
    queryKey: ['host-table-access', user?.email],
    queryFn: () => api.hosting.get(),
    enabled: signedIn && isSessionReady,
    staleTime: 60_000,
    refetchOnWindowFocus: 'always',
    ...PART_QUERY,
  });
  const view = partView(hosting);
  const tables = useQuery({
    queryKey: ['host-tables-last', user?.email], queryFn: () => api.tables.list(), retry: false, staleTime: 0,
    enabled: signedIn && isSessionReady,
  });
  const list = tables.data?.tables;
  const [walk, setWalk] = useStepParam('walk');

  if (!signedIn) return <HostingWelcome returnTo={pathname + search} />;
  // The site can be available before its worker during a release.
  if (view.state === 'closed') return <HostingUnavailable />;

  // Someone who has never set a table meets the walk first; its button, and any
  // address that names a step of this page, opens the card.
  const mayMake = view.state === 'ready' && isSessionReady && !view.data.stopped && !!view.data.doors?.length;
  const readingTables = mayMake && (!search || !!walk) && tables.isPending;
  const walking = mayMake && !!list && (!!walk || (!search && list.length === 0));

  let content: ReactNode;
  if (!isSessionReady || view.state === 'loading' || view.state === 'off' || readingTables) {
    content = <p className={textClass} role="status">Checking hosting access…</p>;
  } else if (view.state === 'failed') {
    content = <LoadFailed sentence="Could not check hosting access just now." onRetry={view.retry} />;
  } else if (view.data.stopped) {
    // Launch 3: Teajia paused this person's hosting. Told to them alone, here.
    // Launch 5, M6: a stopped host still sees and may disconnect their assistant keys; none of them works.
    content = (
      <>
        <p className={textClass}>New tables are paused on your account. Write to Teajia to talk it over.</p>
        {hostTokensOpen() && <HostAssistantSection onlyWithKeys />}
      </>
    );
  } else if (!view.data.doors?.length) {
    content = (
      <>
        <p className={textClass} role="status">{HOST_UNAVAILABLE}</p>
        {hostTokensOpen() && <HostAssistantSection onlyWithKeys />}
      </>
    );
  } else {
    content = (
      <>
        {yourTablePlaceOpen() && !walking && <SpaceAsksSection />}
        {!walking && <MakeTable key={user?.email} doors={view.data.doors} />}
        <EarlierTable />
        <HostFoot record hasPersonalAccount={!!view.data.account_id} onWalk={walking ? undefined : () => setWalk('1')} />
        {/* No assistant on the page to make a table (Adrian, 2026-12-15: "less is more"); a host who already made a key still sees it, to disconnect it. */}
        {hostTokensOpen() && <HostAssistantSection onlyWithKeys />}
      </>
    );
  }

  // The tea space look: the same ground and type as a space's own page.
  return (
    <TeaSpaceRoot padNav revealDeps={[walking]}>
      <div className={walking ? 'hwk-top' : 'htc-page'}>
        <PageBack className="mb-3" />
        {walking && yourTablePlaceOpen() && <SpaceAsksSection />}
      </div>
      {walking && <Walk setTable={SET_TABLE} doors={walkDoors(list)} />}
      <div className="htc-page">
        {content}
        {/* A person who no longer hosts keeps the door to their record (the host's own sits under the card). */}
        {view.state === 'ready' && isSessionReady && !view.data.doors?.length && view.data.record_only && (
          <div className="htc-foot htc-foot-doors" data-testid="host-record"><HostRecordDownload key={user?.email} door /></div>
        )}
      </div>
    </TeaSpaceRoot>
  );
}

/**
 * Under the card (Adrian, 2026-12-15: the tea space and the record "not
 * thought out or integrated"): a host's own tables, their tea spaces, and
 * quiet doors to keep a copy of the record and to make a circle. A new host
 * with nothing yet sees only the doors.
 */
function HostFoot({ record, hasPersonalAccount, onWalk }: { record: boolean; hasPersonalAccount: boolean; onWalk?: () => void }) {
  const { user } = useAuth();
  const tables = useQuery({ queryKey: ['host-tables-last', user?.email], queryFn: () => api.tables.list(), retry: false, staleTime: 0 });
  const history = partView(tables, data => Array.isArray(data?.tables));
  const [, setCircleStep] = useStepParam('circle');
  const list = history.state === 'ready' ? history.data.tables : [];
  // A first table creates the personal account. Before then the circles API
  // has nothing to look up and deliberately returns 404.
  const showCircles = circlesOpen() && (hasPersonalAccount || list.length > 0);
  const circles = useQuery({ queryKey: ['host-circles', user?.email], queryFn: () => api.circles.list(), enabled: showCircles, ...PART_QUERY });
  const circlesView = partView(circles);
  return (
    <div className="htc-foot" data-testid="host-foot">
      {history.state === 'failed' && (
        <LoadFailed sentence="We could not open your hosted tables just now." onRetry={history.retry} />
      )}
      {list.length > 0 && (
        <section aria-labelledby="host-foot-tables">
          <h2 id="host-foot-tables" className="htc-foot-head">Your tables</h2>
          <ul className="htc-foot-list">
            {list.map(table => (
              <li key={table.id}>
                <Link to={`/account/host/${encodeURIComponent(table.id)}`} className="htc-foot-row">
                  <span>{table.title}</span><i>{dayWords(tableClock(table.event_date, table.timezone).date)}</i>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {yourTablePlaceOpen() && <YourTablePlaceSection />}
      {showCircles && <HostCirclesSection />}
      <div className="htc-foot-doors" data-testid="host-record">
        {onWalk && <button type="button" className="htc-foot-door" onClick={onWalk}>What Teajia takes care of</button>}
        {record && <HostRecordDownload key={user?.email} door />}
        {showCircles && circlesView.state === 'ready' && !circlesView.data.circles?.length && (
          <button type="button" className="htc-foot-door" onClick={() => setCircleStep('new')}>Make a circle or series</button>
        )}
      </div>
    </div>
  );
}

/** The walk, with the photo editing Adrian has on every page's photographs. */
function Walk(props: Parameters<typeof HostWalk>[0]) {
  return <StoryEditProvider slug="host"><HostWalk {...props} /><StoryEditorBar corner /></StoryEditProvider>;
}

/**
 * What a signed-out visitor sees first: the same walk a new host meets.
 * "Set your table" goes by sign-in, where joining is one tap more, and comes
 * back to the card, not to the walk they have just read.
 */
function HostingWelcome({ returnTo }: { returnTo: string }) {
  return (
    <TeaSpaceRoot padNav testId="hosting-welcome">
      <Walk setTable={authPagePath('signin', returnTo.includes('?') ? returnTo : SET_TABLE)} />
    </TeaSpaceRoot>
  );
}

/**
 * Make a table by writing its card (Adrian, 2026-12-04: "I don't want it to
 * look like a form"). What the site already knows is written in already: the
 * last table's seats and door, the tea space and its area. Usually only the
 * day and the hour are left to choose.
 */
function MakeTable({ doors }: { doors: HostedTableDoor[] }) {
  const [tableId, setTableId] = useStepParam('made');
  // "Host a table here" on a tea space's page opens the card at that space.
  const { search } = useLocation();
  const askedSpace = new URLSearchParams(search).get('space');
  const queryClient = useQueryClient();
  const saving = useRef(false);
  const { user } = useAuth();
  const tables = useQuery({ queryKey: ['host-tables-last', user?.email], queryFn: () => api.tables.list(), retry: false, staleTime: 0 });
  const places = useQuery({
    queryKey: ['your-table', user?.email], queryFn: () => api.hosting.yourTable(), retry: false,
    enabled: yourTablePlaceOpen(),
  });
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const create = useMutation({
    mutationFn: api.tables.create,
    retry: false,
    onSuccess: table => {
      void queryClient.invalidateQueries({ queryKey: ['host-tables-last', user?.email] });
      setTableId(table.id);
      // A first table can make this person a host of circles; read them again (W1-13).
      void queryClient.invalidateQueries({ queryKey: ['host-circles'] });
    },
  });
  const lastSent = create.variables;
  const known = tableFormDefaults(doors,
    lastSent ? { seats: lastSent.seats ?? 6, door: lastSent.door ?? 'request', area_hint: lastSent.area ?? null } : tables.data?.tables?.[0],
    places.data?.places);
  // The host's tea spaces; the table starts in the last table's, else the first.
  const spaces: TableCardSpace[] = (places.data?.places ?? []).filter(place => place.is_table);
  // Everyone else's shown spaces (Adrian, 2026-12-05): a table there opens on the owner's yes.
  const shown = useTeaSpaces();
  const otherSpaces: TableCardSpace[] = yourTablePlaceOpen() ? (shown.data?.spaces ?? [])
    .filter(other => !isTeajiaWork(other) && !spaces.some(own => own.id === other.id))
    .map(other => ({
      id: other.id, name: other.name, area_hint: other.area, theirs: true, owner: other.served_by?.name ?? null,
      photo_url: other.photos[0] ? mediaUrl(other.photos[0]) : null,
    })) : [];
  const lastSpaceId = lastSent ? lastSent.place_id ?? null : tables.data?.tables?.[0]?.space_id ?? null;
  const defaultSpace = spaces.find(space => space.id === lastSpaceId) ?? spaces[0];
  // What the host has changed on the card; the rest is what the site knows.
  const [edits, setEdits] = useState<Partial<TableCardValue>>(() => (askedSpace ? { spaceId: askedSpace } : {}));
  const [open, setOpen] = useState<TableCardTray | null>('day');
  const [timing, setTiming] = useState<GatheringTimingValue>({ flow: '', until: '', moments: [], pourersBy: '' });
  const value: TableCardValue = {
    spaceId: defaultSpace?.id ?? '',
    area: defaultSpace?.area_hint?.trim() || known.area,
    name: '', date: '', time: '',
    seats: known.seats,
    door: known.door,
    ...edits,
  };
  const space = [...spaces, ...otherSpaces].find(s => s.id === value.spaceId);
  // Someone else's space keeps the area its owner wrote.
  if (space?.theirs) value.area = space.area_hint?.trim() ?? '';
  const justMade = create.data?.id === tableId && lastSent
    ? { link: create.data.link, value, space, ask: create.data.space_ask ?? null, until: timing.until }
    : undefined;

  const dayButton = useRef<HTMLButtonElement>(null);
  const timeButton = useRef<HTMLButtonElement>(null);
  function make() {
    if (!value.date || !value.time) {
      const missing = !value.date ? dayButton : timeButton;
      setOpen(!value.date ? 'day' : 'time');
      // Opening a tray alone leaves it above the viewport on a phone.
      requestAnimationFrame(() => {
        missing.current?.focus({ preventScroll: true });
        missing.current?.scrollIntoView({ block: 'start' });
      });
      return;
    }
    if (saving.current) return;
    saving.current = true;
    create.mutate({
      date: value.date,
      time: value.time,
      timezone,
      seats: value.seats,
      door: value.door,
      name: value.name.trim() || null,
      area: space?.theirs ? null : value.area.trim() || null,
      place_id: value.spaceId || null,
      timing: timingPayload(timing),
    }, { onSettled: () => { saving.current = false; } });
  }

  if (tableId) {
    return (
      <TableMade key={tableId} id={tableId} justMade={justMade} spaces={[...spaces, ...otherSpaces]}
        onAnother={() => { setEdits({}); setTiming({ flow: '', until: '', moments: [], pourersBy: '' }); setOpen('day'); create.reset(); setTableId(null); }} />
    );
  }
  /** A tea space named in the card's space tray: kept, and the table set in it. */
  async function addSpace(named: { name: string; area: string }): Promise<string> {
    const before = new Set((places.data?.places ?? []).map(place => place.id));
    const next = await api.hosting.addTeaSpace({ name: named.name, area_hint: named.area });
    queryClient.setQueryData(['your-table', user?.email], next);
    const made = next.places.find(place => place.is_table && !before.has(place.id));
    if (!made) throw new Error('Your space was kept, but could not be chosen. Choose it from the spaces.');
    return made.id;
  }
  return (
    <div data-testid="make-table">
      <h1 className="sr-only">Host a table</h1>
      <TableCardEditor value={value} dayButton={dayButton} timeButton={timeButton} onChange={next => setEdits(current => ({ ...current, ...next }))}
        spaces={spaces} otherSpaces={otherSpaces} doors={doors} open={open} onOpen={setOpen}
        timing={timing} onTiming={next => setTiming(current => ({ ...current, ...next }))}
        onAddSpace={yourTablePlaceOpen() ? addSpace : undefined} />
      {create.isError && <p className={`${textClass} mt-3`} role="alert">{create.error.message}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/account" className="btn-quiet tap-target">Cancel</Link>
        <Button type="button" className="tap-target" disabled={create.isPending} onClick={make}>
          {create.isPending ? 'Making the table…' : 'Make the table'}
        </Button>
      </div>
    </div>
  );
}

/** The ending: the card sealed, the link, and the ways to send it. */
type SpaceAskWords = { status: SpaceAskState; space: string; owner: string | null };

function TableMade({ id, justMade, spaces, onAnother }: {
  id: string; justMade?: { link: string; value: TableCardValue; space?: TableCardSpace; ask: SpaceAskWords | null; until: string };
  spaces: TableCardSpace[]; onAnother: () => void;
}) {
  const { user } = useAuth();
  // The button that made it sits under a tall card, so the ending starts at its first line.
  const top = useCallback((ending: HTMLDivElement | null) => { if (ending) window.scrollTo({ top: 0 }); }, []);
  const { data, isError, refetch } = useQuery({
    queryKey: ['host-table-link', user?.email, id],
    queryFn: () => api.tables.get(id),
    enabled: !justMade,
    retry: false,
  });
  const table = data?.table;
  const queryClient = useQueryClient();
  // A table held for an owner's yes can be taken back, waiting or told not this time.
  const withdraw = useMutation({
    mutationFn: () => api.tables.withdraw(id),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['host-tables-last'] }); void queryClient.invalidateQueries({ queryKey: ['host-table-link'] }); void queryClient.invalidateQueries({ queryKey: ['host-table'] }); onAnother(); },
  });
  const made = justMade ?? (table && {
    link: table.link,
    until: table.event_end_date ? tableClock(table.event_end_date, table.timezone).time : '',
    space: spaces.find(space => space.id === table.space_id) ?? spaces.find(space => space.theirs && space.name === table.space_ask_name),
    ask: table.space_ask && table.space_ask_name
      ? { status: table.space_ask, space: table.space_ask_name, owner: null } satisfies SpaceAskWords : null,
    value: {
      ...tableClock(table.event_date, table.timezone),
      spaceId: table.space_id ?? '', area: table.area_hint ?? '', seats: table.seats, door: doorOf(table.door),
      // A table made without a name is called by its space, which the card already says.
      name: spaces.some(space => space.name === table.title) ? '' : table.title,
    } satisfies TableCardValue,
  });
  if (!made) {
    return isError
      ? <LoadFailed sentence="Could not open the table link just now." onRetry={() => void refetch()} />
      : <p className={textClass} role="status">Opening the table link…</p>;
  }
  const { link, value, space, ask, until } = made;
  // At someone else's space the table opens on its owner's yes; until then there is no link to send.
  const waiting = ask && ask.status !== 'yes';
  const owner = ask?.owner || space?.owner || 'The space’s owner';
  return (
    <div data-testid="table-made" ref={top}>
      {waiting
        ? <h1 className="htc-title htc-rise">The table <span className="htc-gi">{ask.status === 'asked' ? 'is asked for.' : ask.status === 'withdrawn' ? 'is taken back.' : 'is not this time.'}</span></h1>
        : <h1 className="htc-title htc-rise">The table <span className="htc-gi">is set.</span></h1>}
      <div className="htc-rise" style={{ '--htc-i': 1 } as CSSProperties}>
        <TableCardSealed value={value} space={space} until={until} />
      </div>
      {!waiting && (
        <div className="htc-rise" style={{ '--htc-i': 3 } as CSSProperties}>
          <WrittenLink url={link} label="Table link" />
          <ShareLinkRow linkShown className="mt-3" url={link} message={value.date ? `Join my tea table on ${dayWords(value.date)}.` : 'Join my tea table.'} />
        </div>
      )}
      {waiting && ask.status !== 'withdrawn' && (
        <p className={`${textClass} htc-rise mt-3`} style={{ '--htc-i': 3 } as CSSProperties} data-testid="table-asked">
          {ask.status === 'asked'
            ? `${owner} will see it on their hosting page. The link opens once they say yes.`
            : `${owner} can’t have it at ${ask.space} this time. The table stays closed.`}
        </p>
      )}
      {waiting && ask.status !== 'withdrawn' && (
        <div className="htc-rise mt-3" style={{ '--htc-i': 3 } as CSSProperties}>
          <Button type="button" variant="quiet" className="tap-target" data-testid="table-withdraw"
            disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>
            {ask.status === 'asked' ? 'Take back the ask' : 'Let this table go'}
          </Button>
          {withdraw.isError && <p className={`${textClass} mt-2`} role="alert">That did not go through. Try again.</p>}
        </div>
      )}
      <div className="htc-rise mt-4 flex flex-wrap items-center justify-between gap-2" style={{ '--htc-i': 4 } as CSSProperties}>
        <Link className="btn-quiet tap-target" to={`/account/host/${encodeURIComponent(id)}`}>Open the table’s page</Link>
        <Button type="button" variant="quiet" className="tap-target" onClick={onAnother}>Make another table</Button>
      </div>
    </div>
  );
}
