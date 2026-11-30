import { useRef, useState, type FormEvent, type ReactNode } from 'react';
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
import { hostTokensOpen } from '../lib/hostTokens';
import { TABLE_AREA_HINT } from '../components/host/hostTableParts';
import { tableFormDefaults } from '../lib/tableDefaults';
import { SiteNotFound } from '../components/SiteNotFound';
import { LoadFailed } from '../components/shared/LoadFailed';
import { PART_QUERY, partView } from '../lib/closedPart';

const textClass = `${TYPOGRAPHY_CLASSES.body} text-tea-text-sec`;
const fieldClass = 'btn-field block min-h-tap w-full min-w-0';
const labelClass = `${TYPOGRAPHY_CLASSES.label} grid min-w-0 gap-1 text-tea-text-sec`;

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
        <YourRecord />
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-nav">
      {content}
    </main>
  );
}

/**
 * What a signed-out visitor sees first (home board, start-1): what hosting is,
 * that it is free, and how to begin. Sign-in comes after, and returns here.
 */
function HostingWelcome({ returnTo }: { returnTo: string }) {
  return (
    <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-nav space-y-6" data-testid="hosting-welcome">
      <header className="space-y-2">
        <h1 className={TYPOGRAPHY_CLASSES.h1}>Host a table</h1>
        <p className={textClass}>
          Pour for friends at home, in a studio or in a tea space. Teajia keeps the invitations, the teas
          you poured and who came, so the next table is easier than the last.
        </p>
      </header>
      <ol className="space-y-3 list-decimal pl-5">
        <li className={textClass}>Choose a day, a place and how many seats.</li>
        <li className={textClass}>Send the link to the people you want at the table.</li>
        <li className={textClass}>Pour. Afterwards, add a photo or a few words if you like.</li>
      </ol>
      <p className={textClass}>Hosting is free, and your record is yours to download at any time.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Link to={authPagePath('signin', returnTo)} className="btn-primary tap-target">Sign in to host</Link>
        <Link to={authPagePath('signup', returnTo)} className="btn-secondary tap-target">Make an account</Link>
      </div>
    </main>
  );
}

/**
 * The host's record, theirs to take away (slice H11). Adrian's words,
 * 2026-11-26, said once on the host's own page. One JSON file, never a zip.
 */
function YourRecord() {
  const download = useMutation({
    mutationFn: api.hosting.record,
    retry: false,
    onSuccess: record => {
      const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.download = `teajia-record-${record.made_at.slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    },
  });
  return (
    <section className="mt-8 space-y-2 border-t border-tea-border pt-4" data-testid="host-record">
      <p className={textClass}>Free to host, and your record is yours.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" className="tap-target" disabled={download.isPending}
          onClick={() => download.mutate()}>
          {download.isPending ? 'Preparing your record…' : 'Download my record'}
        </Button>
      </div>
      {download.isError && <p className={textClass} role="alert">Could not prepare your record. Try again in a moment.</p>}
    </section>
  );
}

function MakeTable({ doors }: { doors: HostedTableDoor[] }) {
  const [tableId, setTableId] = useStepParam('made');
  const queryClient = useQueryClient();
  const saving = useRef(false);
  const { user } = useAuth();
  // What the site already knows: the last table's seats and door, and the area of "your table".
  const tables = useQuery({ queryKey: ['host-tables-last', user?.email], queryFn: () => api.tables.list(), retry: false, staleTime: 0 });
  const places = useQuery({
    queryKey: ['your-table', user?.email], queryFn: () => api.hosting.yourTable(), retry: false,
    enabled: yourTablePlaceOpen(),
  });
  // "Make another" starts a fresh form: the day and the time empty, the rest as the last table had it.
  const [round, setRound] = useState(0);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timezoneLabel = new Intl.DateTimeFormat(undefined, { timeZone: timezone, timeZoneName: 'longGeneric' })
    .formatToParts().find(part => part.type === 'timeZoneName')?.value ?? timezone.replace(/_/g, ' ');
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
  // The table just made is the last table; before any this visit, the newest on the host's list.
  const lastSent = create.variables;
  const known = tableFormDefaults(doors,
    lastSent ? { seats: lastSent.seats ?? 6, door: lastSent.door ?? 'request', area_hint: lastSent.area ?? null } : tables.data?.tables?.[0],
    places.data?.places);
  // Which tea space the table is in (tea spaces, step 2): the last table's, else the first; with one, that one.
  const spaces = (places.data?.places ?? []).filter(place => place.is_table);
  const lastSpaceId = lastSent ? lastSent.place_id ?? null : tables.data?.tables?.[0]?.space_id ?? null;
  const defaultSpaceId = spaces.find(space => space.id === lastSpaceId)?.id ?? spaces[0]?.id ?? '';
  const [pickedSpace, setPickedSpace] = useState<string | undefined>(undefined);
  const spaceId = pickedSpace !== undefined && (pickedSpace === '' || spaces.some(space => space.id === pickedSpace)) ? pickedSpace : defaultSpaceId;
  const spaceArea = spaces.find(space => space.id === spaceId)?.area_hint?.trim();
  const area = spaceArea || known.area;
  const justMade = create.data?.id === tableId && create.variables
    ? { link: create.data.link, day: formatDay(create.variables.date, 'UTC') }
    : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const fields = new FormData(event.currentTarget);
    saving.current = true;
    create.mutate({
      date: String(fields.get('date')),
      time: String(fields.get('time')),
      timezone,
      seats: Number(fields.get('seats')),
      door: fields.get('door') === 'link' || fields.get('door') === 'open' ? fields.get('door') as 'link' | 'open' : 'request',
      name: String(fields.get('name')).trim() || null,
      area: String(fields.get('area') ?? '').trim() || null,
      place_id: spaceId || null,
    }, { onSettled: () => { saving.current = false; } });
  }

  return (
    <div className="space-y-4">
      <h1 className={TYPOGRAPHY_CLASSES.h1}>{tableId ? 'Your table is ready' : 'Host a table'}</h1>
      {tableId && <TableLink key={tableId} id={tableId} justMade={justMade} onAnother={() => { setRound(n => n + 1); setPickedSpace(undefined); setTableId(null); }} />}
      <form key={round} hidden={Boolean(tableId)} className="space-y-3" onSubmit={submit}>
        <div className="flex flex-wrap gap-3">
          <label className={`${labelClass} flex-1`}>
            Day
            <input type="date" name="date" className={fieldClass} required />
          </label>
          <label className={`${labelClass} flex-1`}>
            Time
            <input type="time" name="time" className={fieldClass} required aria-describedby="table-timezone" />
          </label>
        </div>
        <p id="table-timezone" className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec`}>Time zone: {timezoneLabel}</p>
        <div className="grid grid-cols-3 gap-3">
          <label className={labelClass}>
            Seats
            <input type="number" name="seats" key={`seats-${known.seats}`} className={fieldClass} defaultValue={known.seats} min={1} max={40} step={1} required />
          </label>
          <label className={`${labelClass} col-span-2`}>
            Name (optional)
            <input type="text" name="name" className={fieldClass} maxLength={120} />
          </label>
        </div>
        {spaces.length > 1 && (
          <label className={labelClass}>
            Tea space
            <select className={fieldClass} value={spaceId} data-testid="table-tea-space"
              onChange={event => setPickedSpace(event.target.value)}>
              {spaces.map(space => <option key={space.id} value={space.id}>{space.name}</option>)}
              <option value="">None of them</option>
            </select>
          </label>
        )}
        {spaces.length === 1 && spaceId && (
          <p className={textClass} data-testid="table-tea-space-one">At {spaces[0].name}</p>
        )}
        <label className={labelClass}>
          Area (optional)
          <input type="text" name="area" key={`area-${spaceId}-${area}`} defaultValue={area} className={fieldClass} maxLength={80} aria-describedby="table-area-hint" />
        </label>
        <p id="table-area-hint" className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec`}>{TABLE_AREA_HINT}</p>
        <fieldset>
          <legend className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>How guests get a seat</legend>
          {doors.includes('request') && (
            <label className={`${textClass} flex min-h-tap items-center gap-2`}>
              <input type="radio" name="door" value="request" key={`request-${known.door}`} defaultChecked={known.door === 'request'} className="accent-tea-gold" />
              I say yes to each guest
            </label>
          )}
          {doors.includes('link') && (
            <label className={`${textClass} flex min-h-tap items-center gap-2`}>
              <input type="radio" name="door" value="link" key={`link-${known.door}`} defaultChecked={known.door === 'link'} className="accent-tea-gold" />
              Anyone with the link has a seat
            </label>
          )}
          {doors.includes('open') && (
            <label className={`${textClass} flex min-h-tap items-center gap-2`}>
              <input type="radio" name="door" value="open" key={`open-${known.door}`} defaultChecked={known.door === 'open'} className="accent-tea-gold" />
              People on Teajia can find it, and I say yes to each guest
            </label>
          )}
        </fieldset>
        {create.isError && <p className={textClass} role="alert">{create.error.message}</p>}
        <div className="flex justify-end">
          <Button type="submit" className="tap-target" disabled={create.isPending}>
            {create.isPending ? 'Making the table…' : 'Make the table'}
          </Button>
        </div>
      </form>
    </div>
  );
}

function formatDay(date: string, timezone?: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: timezone }).format(new Date(date));
}

function TableLink({ id, justMade, onAnother }: { id: string; justMade?: { link: string; day: string }; onAnother: () => void }) {
  const [feedback, setFeedback] = useState('');
  const { user } = useAuth();
  const { data, isError, refetch } = useQuery({
    queryKey: ['host-table-link', user?.email, id],
    queryFn: () => api.tables.get(id),
    enabled: !justMade,
    retry: false,
  });
  const table = data?.table;
  const details = justMade ?? (table && { link: table.link, day: formatDay(table.event_date, table.timezone ?? undefined) });
  if (!details) {
    return isError
      ? <LoadFailed sentence="Could not open the table link just now." onRetry={() => void refetch()} />
      : <p className={textClass} role="status">Opening the table link…</p>;
  }

  const { day, link } = details;
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Join my tea table on ${day}. ${link}`)}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setFeedback('Link copied.');
    } catch {
      setFeedback('Select the link above to copy it.');
    }
  }

  return (
    <div className="space-y-3">
      <p className={textClass}>{day}</p>
      <input className={fieldClass} type="text" aria-label="Table link" value={link} readOnly
        onFocus={event => event.target.select()} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" className="tap-target" onClick={() => void copyLink()}>Copy link</Button>
        <a className="btn-secondary tap-target" href={whatsapp} target="_blank" rel="noreferrer">Send in WhatsApp</a>
      </div>
      {feedback && <p className={textClass} role="status">{feedback}</p>}
      <Link className="btn-quiet tap-target" to={`/account/host/${encodeURIComponent(id)}`}>Open the table’s page</Link>
      <Button type="button" variant="quiet" className="tap-target" onClick={onAnother}>Make another table</Button>
    </div>
  );
}
