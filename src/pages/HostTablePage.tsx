import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '../components/shared/Button';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useAuth } from '../hooks/useAuth';
import { useStepParam } from '../hooks/useStepParam';
import { api, hasToken, type HostedTableDoor } from '../lib/api';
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
import { TeaSpaceRoot } from '../components/teaSpace/TeaSpaceBands';
import {
  TableCardEditor, TableCardSealed, type TableCardSpace, type TableCardTray, type TableCardValue,
} from '../components/host/tableCard/TableCard';
import { dayWords } from '../lib/tableWords';
import { tableFormDefaults } from '../lib/tableDefaults';
import { SiteNotFound } from '../components/SiteNotFound';
import { LoadFailed } from '../components/shared/LoadFailed';
import { PART_QUERY, partView } from '../lib/closedPart';

const textClass = `${TYPOGRAPHY_CLASSES.body} text-tea-text-sec`;
/** The one action under the signed-out welcome. Placeholder, Adrian to name. */
const HOST_WELCOME_ACTION = 'Sign in or create an account';

// Closed on the site, the address is what it was before Launch 2: the site's
// not-found page, never a blank one (A10-8, W1-16).
export default function HostTablePage() {
  return fewHostsOpen() ? <HostingAccess /> : <SiteNotFound />;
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
    ...PART_QUERY,
  });
  const view = partView(hosting);

  if (!signedIn) return <HostingWelcome returnTo={pathname + search} />;
  // Open on the site and not yet on the worker: the address is not a page yet (A10-3).
  if (view.state === 'closed') return <SiteNotFound />;

  let content: ReactNode;
  if (!isSessionReady || view.state === 'loading' || view.state === 'off') {
    content = <p className={textClass} role="status">Checking hosting access…</p>;
  } else if (view.state === 'failed') {
    content = <LoadFailed sentence="Could not check hosting access just now." onRetry={view.retry} />;
  } else if (view.data.stopped) {
    // Launch 3: Teajia paused this person's hosting. Told to them alone, here.
    // Launch 5, M6: a stopped host still sees and may disconnect their assistant keys; none of them works.
    content = (
      <>
        <p className={textClass}>New tables are paused on your account. Write to Teajia to talk it over.</p>
        {hostTokensOpen() && <HostAssistantSection />}
      </>
    );
  } else if (!view.data.doors?.length) {
    content = (
      <>
        <p className={textClass}>Hosting opens by invitation for now.</p>
        {hostTokensOpen() && <HostAssistantSection onlyWithKeys />}
      </>
    );
  } else {
    content = (
      <>
        <MakeTable key={user?.email} doors={view.data.doors} />
        {yourTablePlaceOpen() && <YourTablePlaceSection />}
        {circlesOpen() && <HostCirclesSection />}
        {hostTokensOpen() && <HostAssistantSection />}
      </>
    );
  }

  // The tea space look: the same ground and type as a space's own page.
  return (
    <TeaSpaceRoot padNav>
      <main className="htc-page">
        {content}
        {view.state === 'ready' && isSessionReady && (Boolean(view.data.doors?.length) || view.data.record_only) && (
          <section className="mt-8 space-y-2 border-t border-tea-border pt-4" data-testid="host-record">
            <p className={textClass}>Free to host, and your record is yours.</p>
            <HostRecordDownload key={user?.email} />
          </section>
        )}
      </main>
    </TeaSpaceRoot>
  );
}

/**
 * What a signed-out visitor sees first (home board, start-1, host-0): what a
 * host does, that it is free, and that the record is theirs. One action ends
 * it: sign in, where joining is one tap more, and both come back here.
 */
function HostingWelcome({ returnTo }: { returnTo: string }) {
  return (
    <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-nav space-y-6" data-testid="hosting-welcome">
      <header className="space-y-2">
        <h1 className={TYPOGRAPHY_CLASSES.h1}>Host a table</h1>
        <p className={textClass}>Pour for people you know, at home, in a studio or in a tea space.</p>
      </header>
      <ol className="space-y-3 list-decimal pl-5">
        <li className={textClass}>Choose a day, a place and how many seats.</li>
        <li className={textClass}>Invite your guests with one link.</li>
        <li className={textClass}>Pour. Afterwards, write the recap: the teas, a photo, a few words.</li>
      </ol>
      <p className={textClass}>Hosting is free, and your record is yours to keep.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Link to={authPagePath('signin', returnTo)} className="btn-primary tap-target">{HOST_WELCOME_ACTION}</Link>
      </div>
    </main>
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
  const lastSpaceId = lastSent ? lastSent.place_id ?? null : tables.data?.tables?.[0]?.space_id ?? null;
  const defaultSpace = spaces.find(space => space.id === lastSpaceId) ?? spaces[0];
  // What the host has changed on the card; the rest is what the site knows.
  const [edits, setEdits] = useState<Partial<TableCardValue>>({});
  const [open, setOpen] = useState<TableCardTray | null>('day');
  const value: TableCardValue = {
    spaceId: defaultSpace?.id ?? '',
    area: defaultSpace?.area_hint?.trim() || known.area,
    name: '', date: '', time: '',
    seats: known.seats,
    door: known.door,
    ...edits,
  };
  const space = spaces.find(s => s.id === value.spaceId);
  const justMade = create.data?.id === tableId && lastSent ? { link: create.data.link, value, space } : undefined;

  function make() {
    if (!value.date) { setOpen('day'); return; }
    if (!value.time) { setOpen('time'); return; }
    if (saving.current) return;
    saving.current = true;
    create.mutate({
      date: value.date,
      time: value.time,
      timezone,
      seats: value.seats,
      door: value.door,
      name: value.name.trim() || null,
      area: value.area.trim() || null,
      place_id: value.spaceId || null,
    }, { onSettled: () => { saving.current = false; } });
  }

  if (tableId) {
    return (
      <TableMade key={tableId} id={tableId} justMade={justMade} spaces={spaces}
        onAnother={() => { setEdits({}); setOpen('day'); create.reset(); setTableId(null); }} />
    );
  }
  const ready = Boolean(value.date && value.time);
  return (
    <div data-testid="make-table">
      <h1 className="sr-only">Host a table</h1>
      <TableCardEditor value={value} onChange={next => setEdits(current => ({ ...current, ...next }))}
        spaces={spaces} doors={doors} open={open} onOpen={setOpen} />
      {create.isError && <p className={`${textClass} mt-3`} role="alert">{create.error.message}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/account" className="btn-quiet tap-target">Cancel</Link>
        <Button type="button" className={`tap-target${ready ? '' : ' htc-waiting'}`} disabled={create.isPending} onClick={make}>
          {create.isPending ? 'Making the table…' : 'Make the table'}
        </Button>
      </div>
    </div>
  );
}

/** A table's day and hour on its own clock, as the card writes them. */
function tableClock(eventDate: string, timezone: string | null): { date: string; time: string } {
  const format = (zone?: string) => new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(eventDate));
  let parts: Intl.DateTimeFormatPart[];
  try { parts = format(timezone ?? undefined); } catch { parts = format(); }
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

/** The ending: the card sealed, the link, and the ways to send it. */
function TableMade({ id, justMade, spaces, onAnother }: {
  id: string; justMade?: { link: string; value: TableCardValue; space?: TableCardSpace }; spaces: TableCardSpace[]; onAnother: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const { user } = useAuth();
  const { data, isError, refetch } = useQuery({
    queryKey: ['host-table-link', user?.email, id],
    queryFn: () => api.tables.get(id),
    enabled: !justMade,
    retry: false,
  });
  const table = data?.table;
  const made = justMade ?? (table && {
    link: table.link,
    space: spaces.find(space => space.id === table.space_id),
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
  const { link, value, space } = made;
  const copy = () => {
    navigator.clipboard?.writeText(link).then(() => setCopied(true)).catch(() => undefined);
  };
  return (
    <div data-testid="table-made">
      <h1 className="htc-title htc-rise">The table <span className="htc-gi">is set.</span></h1>
      <div className="htc-rise" style={{ '--htc-i': 1 } as CSSProperties}>
        <TableCardSealed value={value} space={space} />
      </div>
      <div className="htc-rise" style={{ '--htc-i': 3 } as CSSProperties}>
        <button type="button" className="htc-link" aria-label="Copy the table link" onClick={copy}>{link.replace(/^https?:\/\//, '')}</button>
        {copied && <p className={`${textClass} mt-1`} role="status">Link copied</p>}
        <ShareLinkRow className="mt-3" url={link} message={value.date ? `Join my tea table on ${dayWords(value.date)}.` : 'Join my tea table.'} />
      </div>
      <div className="htc-rise mt-4 flex flex-wrap items-center justify-between gap-2" style={{ '--htc-i': 4 } as CSSProperties}>
        <Link className="btn-quiet tap-target" to={`/account/host/${encodeURIComponent(id)}`}>Open the table’s page</Link>
        <Button type="button" variant="quiet" className="tap-target" onClick={onAnother}>Make another table</Button>
      </div>
    </div>
  );
}
