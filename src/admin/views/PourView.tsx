// The pour page (Adrian, 2026-11-27): pull a tea out, tap it, type the weight
// or skip it. The tea joins that day's sit and the grams come out of stock when you have permission.
// Nothing is started first: the day's sit is made by its first pour, and it
// can be named, placed and sent afterwards. The worker side is
// worker/src/pourSit.ts.
//
// Given a table (`tableId`, the page at /account/host/:id?pour=1), the same page
// pours into that table: the table is the sit, its teas are the table's own
// tea list, and the shelves are the ones that host may pour from
// (worker/src/tablePour.ts). There is no day to choose and nothing to send:
// the table has its own page for that.
//
// Steps live in the address (CLAUDE.md, "Back and forward"): `tea` is the
// number pad open on one tea, `sit` is the sit's own sheet. Day, kind, search
// and order refine in place.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useCardShare } from '../../components/shared/CardShare';
import { ArrowDown, ArrowUp, Delete, Share2 } from 'lucide-react';
import { moveKey } from '../../components/shared/useDragReorder';
import { Link, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { API_URL, ApiError, authedFetch } from '../../lib/api';
import { notifyCommerceChanged } from '../../lib/refreshCommerce';
import { mediaUrl } from '../../lib/mediaUrl';
import { TYPOGRAPHY_CLASSES, getTeaLedgerTones } from '../../designTokens';
import { useTheme } from '../../context/ThemeContext';
import { useStepParam } from '../../hooks/useStepParam';
import { useAdminBack } from '../hooks/useAdminBack';
import { selectIsOwnerTier, useAppStore } from '../../lib/store';
import { PourersSheet } from '../components/PourersSheet';
import { hostTableQueryKey } from '../../components/host/hostTableParts';
import { BottomSheet } from '../../components/shared/BottomSheet';
import { Button } from '../../components/shared/Button';
import { addKey, byPrice, gramsOf, groupCounts, leafPhotoOf, localDay, pricePerGram, matchesTea, namedKindsFrom, namedWithin, sitForDay, type NamedKind, type PouredTea, type PourGrouping, type PourSit, type PourTea } from './pourPage';
// Fills the Wisdom data before this screen draws (wisdomData.ts).
import '../../wisdom/reference/wisdomDataEager';

type Place = { id: string; name: string; space: boolean; sat: boolean };
type PendingAction = {
  key: string; productId: string | null; label: string;
} & (
  { method: 'POST'; path: ''; padId: string; placeId: string; body: { grams: number | null; product_id?: string; name?: string; date?: string; timezone?: string; sit_id?: string } }
  | { method: 'DELETE'; path: string; body: { pour_id?: string | null } }
);

function readPendingAction(slot: string): PendingAction | null {
  try {
    return JSON.parse(sessionStorage.getItem(slot) ?? 'null') as PendingAction | null;
  } catch {
    return null;
  }
}

/** The pour doors of the shop, or of one table of the host's own. */
function pourDoors(tableId?: string) {
  const base = tableId ? `/api/me/tables/${encodeURIComponent(tableId)}/pour` : '/api/admin/pour';
  const api = (path: string, init?: RequestInit) => authedFetch(`${API_URL}${base}${path}`, { reportIncident: false, ...init });
  const send = (method: string, path: string, body?: unknown, key?: string) =>
    api(path, { method, headers: { 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
  return { api, send };
}
type Doors = ReturnType<typeof pourDoors>;
const grams = (value: number | null) => (value === null ? '' : `${value} g`);

export default function PourView({ tableId }: { tableId?: string } = {}) {
  const accountId = useAppStore(state => state.activeAccountId);
  const userEmail = useAppStore(state => state.authUser?.email);
  const slot = `teajia-pour:${JSON.stringify([userEmail, accountId, tableId])}`;
  return <PourShelf key={slot} slot={slot} tableId={tableId} />;
}

function PourShelf({ tableId, slot }: { tableId?: string; slot: string }) {
  const { api, send } = useMemo(() => pourDoors(tableId), [tableId]);
  const tablePath = tableId ? `/account/host/${encodeURIComponent(tableId)}` : null;
  const ownsShop = useAppStore(selectIsOwnerTier);
  const queryClient = useQueryClient();
  const [pourersOpen, setPourersOpen] = useStepParam('pourers');
  const today = useMemo(() => localDay(new Date()), []);
  const timezone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);
  const [day, setDay] = useStepParam('day', today);
  const [kind, setKind] = useStepParam('kind');
  // The first screen by the shop's types or by supplier; a named kind (Liu Bao) is chosen inside a type.
  const [byParam, setBy] = useStepParam('by', 'type');
  const by: PourGrouping = byParam === 'supplier' && !tableId ? 'supplier' : 'type';
  const [within, setWithin] = useStepParam('within');
  const [query, setQuery] = useStepParam('q');
  const { theme } = useTheme();
  const [order, setOrder] = useStepParam('order', 'price');
  const [teaId, setTeaId] = useStepParam('tea');
  const [sheet, setSheet] = useStepParam('sit');
  // Opened from a tea space: the sit made or poured into here is placed there, unless it already has a place.
  const [placeId] = useStepParam('place');
  // Opened from a session's own page: pours go into that session until another sit is chosen.
  const [sessionId] = useStepParam('session');
  const back = useAdminBack(tablePath ? `${tablePath}?pour=1` : '/admin/pour');
  const { key: locationKey } = useLocation();
  const currentEntry = useRef<string | null>(locationKey);
  useLayoutEffect(() => {
    currentEntry.current = locationKey;
    return () => { currentEntry.current = null; };
  }, [locationKey]);

  const [teas, setTeas] = useState<PourTea[] | null>(null);
  const [sits, setSits] = useState<PourSit[]>([]);
  const [chosenSit, setChosenSit] = useState<string | null>(null);
  // The tea just poured, said once on the sit: guests see the sit's teas in this order.
  const [justPoured, setJustPoured] = useState<{ name: string; at: number } | null>(null);
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [pending, setPending] = useState(() => readPendingAction(slot));
  const remember = (action: PendingAction | null) => {
    setPending(action);
    try {
      if (action) sessionStorage.setItem(slot, JSON.stringify(action));
      else sessionStorage.removeItem(slot);
    } catch {
      // The action stays available on this screen when browser storage is blocked.
    }
  };

  const shelfRead = useRef(0);
  const readShelf = useCallback(async () => {
    const reading = ++shelfRead.current;
    try {
      const result = await api(tableId ? '' : '/teas');
      if (reading !== shelfRead.current) return undefined;
      setTeas(result.teas);
      if (tableId) setSits(result.sit ? [result.sit] : []);
      return result;
    } catch (error) {
      if (reading !== shelfRead.current) return undefined;
      if (tableId) {
        setTeas([]);
        setSits([]);
      }
      throw error;
    }
  }, [api, tableId]);
  useEffect(() => {
    const refresh = () => {
      void readShelf().then(result => {
        if (result) setFailed(current => current === 'The shelf could not be read.' ? '' : current);
      }, () => setFailed('The shelf could not be read.'));
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    refresh();
    if (tableId) document.addEventListener('visibilitychange', onVisible);
    return () => {
      shelfRead.current++;
      if (tableId) document.removeEventListener('visibilitychange', onVisible);
    };
  }, [readShelf, tableId]);
  // The kinds a family holds (Liu Bao inside Dark) come from the Wisdom Base, read after the shelf is showing.
  const [named, setNamed] = useState<NamedKind[]>([]);
  useEffect(() => {
    let live = true;
    void import('../../wisdom/reference/generatedPages').then(wisdom => {
      if (live) setNamed(namedKindsFrom(wisdom.GENERATED_TEA_REFERENCE_PAGES));
    }, () => undefined);
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (tableId) return undefined;
    let live = true;
    setChosenSit(null);
    api(`/sits?date=${encodeURIComponent(day)}`).then(result => { if (live) setSits(result.sits); }, () => { if (live) setSits([]); });
    return () => { live = false; };
  }, [day, api, tableId]);

  const daySits = sits.filter(sit => sit.date.slice(0, 10) === day);
  const sit = tableId ? sits[0] ?? null : daySits.find(one => one.id === (chosenSit ?? sessionId)) ?? sitForDay(sits, day);
  const keep = (next: PourSit | null) => {
    // The table's own page lists these teas: it reads them again when it is next opened.
    if (tableId) void queryClient.invalidateQueries({ queryKey: hostTableQueryKey(tableId) });
    if (!next) return;
    setSits(current => (current.some(one => one.id === next.id) ? current.map(one => (one.id === next.id ? next : one)) : [next, ...current]));
    setChosenSit(next.id);
  };
  const placed = async (next: PourSit, requestedPlace = placeId): Promise<PourSit> => {
    if (!requestedPlace || next.place) return next;
    return send('PUT', `/sits/${encodeURIComponent(next.id)}`, { place_id: requestedPlace }).then(result => result.sit as PourSit, () => next);
  };
  const guard = async (work: () => Promise<void>) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setFailed('');
    try { await work(); } catch (reason) { setFailed(reason instanceof Error ? reason.message : 'That did not save. Try again.'); } finally { saving.current = false; setBusy(false); }
  };

  // A type's tile wears its dry leaf under a light veil of the page; other tiles keep the type's colour wash.
  const tileLook = (type: string | null): React.CSSProperties | undefined => {
    if (!type) return undefined;
    const photo = leafPhotoOf(type);
    const wash = getTeaLedgerTones(type, theme).wash;
    return photo
      ? { backgroundImage: `linear-gradient(rgb(var(--tea-bg-rgb) / 0.22), rgb(var(--tea-bg-rgb) / 0.22)), url(${photo})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : { backgroundImage: `linear-gradient(to bottom right, ${wash}, transparent 70%)` };
  };
  const pouredTotal = Math.round((sit?.teas ?? []).reduce((sum, one) => sum + (one.grams ?? 0), 0) * 10) / 10;
  const kinds = useMemo(() => groupCounts(teas ?? [], by), [teas, by]);
  // The groups are the first screen; a group, or words in the search, opens the teas.
  const inside = Boolean(kind) || Boolean(query.trim());
  const inGroup = useMemo(() => (teas ?? []).filter(tea => matchesTea(tea, { by, group: kind }, '', named)), [teas, by, kind, named]);
  const withinKinds = useMemo(() => (kind ? namedWithin(inGroup, named) : []), [kind, inGroup, named]);
  const shown = useMemo(() => {
    const list = (teas ?? []).filter(tea => matchesTea(tea, { by, group: kind, within }, query, named));
    if (order === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name));
    return order === 'newest' ? list : byPrice(list);
  }, [teas, by, kind, within, query, order, named]);
  const tea = teaId === 'name' ? null : (teas ?? []).find(one => one.id === teaId) ?? null;
  const typedName = query.trim();

  const submitAction = (action: PendingAction) => guard(async () => {
    remember(action);
    let result;
    try {
      result = await send(action.method, action.path, action.body, action.key);
    } catch (reason) {
      // A server refusal is final. A lost or incomplete response may hide a
      // committed write, so hold the original request until it can be replayed.
      if (reason instanceof ApiError && reason.status >= 400 && reason.status < 500 && ![408, 429].includes(reason.status)) {
        remember(null);
        if (tableId && (reason.status === 403 || reason.status === 404)) await readShelf().catch(() => undefined);
      }
      throw reason;
    }
    remember(null);
    if (action.productId) notifyCommerceChanged(undefined, false, [action.productId]);
    const acknowledgedSit = result.sit as PourSit | null;
    let nextSit = acknowledgedSit;
    if (action.method === 'POST' && nextSit && !tableId && currentEntry.current !== null) {
      nextSit = await placed(nextSit, action.placeId);
    }
    // A later serving or take-back can commit before this answer arrives.
    // A hosted table reads its shelf and servings together.
    await readShelf().then(fresh => {
      if (tableId) nextSit = fresh?.sit ?? null;
    }, () => {
      if (tableId) nextSit = null;
      setFailed('Saved. The shelf could not be refreshed.');
    });
    keep(nextSit);

    if (action.method === 'POST') {
      const acknowledged = acknowledgedSit?.teas.find(one => one.id === result.poured);
      const index = acknowledged && nextSit
        ? nextSit.teas.findIndex(one => one.id === acknowledged.id && one.pour_id === acknowledged.pour_id)
        : -1;
      setJustPoured(index < 0 ? null : { name: action.label, at: index + 1 });
      if (teaId === action.padId && currentEntry.current === locationKey) back();
    }
  });
  const pour = (weight: number | null) => {
    if (pending || !teaId) return;
    void submitAction({
      key: crypto.randomUUID(), method: 'POST', path: '', padId: teaId, placeId, productId: tea?.id ?? null, label: tea?.name ?? typedName,
      body: {
        ...(tableId ? {} : { date: day, timezone, sit_id: sit?.id }), grams: weight,
        ...(tea ? { product_id: tea.id } : { name: typedName }),
      },
    });
  };
  // Put a tea earlier or later in the order the sit drank them; guests' cards follow.
  const move = (index: number, step: -1 | 1) => {
    if (!sit || pending || tableId) return;
    const ids = sit.teas.map(one => one.id);
    const target = index + step;
    if (target < 0 || target >= ids.length) return;
    // moveKey places before the slot named, so one later is two slots on.
    const order = moveKey(ids, ids[index], step === 1 ? index + 2 : target);
    void guard(async () => keep((await send('PUT', `/sits/${encodeURIComponent(sit.id)}`, { order })).sit));
  };
  const takeBack = (poured: PouredTea) => {
    if (pending) return;
    void submitAction({
      key: crypto.randomUUID(), method: 'DELETE', path: `/${encodeURIComponent(poured.id)}`,
      body: { pour_id: poured.pour_id }, productId: poured.product_id, label: poured.name,
    });
  };
  const padOpen = Boolean(teaId) && (Boolean(tea) || (teaId === 'name' && Boolean(typedName)));
  const recovery = (compact = false) => pending && (
    <div className="flex flex-wrap items-center justify-between gap-2" role="status">
      <span className={TYPOGRAPHY_CLASSES.bodyLight}>
        {busy ? 'Saving…' : 'Waiting for confirmation'}
        {!compact && ` · ${pending.method === 'POST' ? 'Pour' : 'Take back'} ${pending.label}`}
        {pending.method === 'POST' && pending.body.grams ? ` · ${pending.body.grams} g` : ''}
      </span>
      {!busy && <Button type="button" variant="secondary" className="tap-target" onClick={() => void submitAction(pending)}>Retry</Button>}
    </div>
  );
  const openSit = () => guard(async () => {
    if (!sit) keep(await placed((await send('POST', '/sits', { date: day, timezone })).sit));
    setSheet('open');
  });

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 md:px-4 lg:px-8 pb-nav-gap">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 py-3">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <h1 className={TYPOGRAPHY_CLASSES.h1}>Pour</h1>
          {tablePath ? (
            <Link to={tablePath} className="btn-secondary btn-sm tap-target">The table</Link>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              {ownsShop && (
                <Button type="button" variant="quiet" size="sm" className="tap-target" onClick={() => setPourersOpen('open')}>Who pours</Button>
              )}
              <label className="flex items-center gap-2">
                <span className={TYPOGRAPHY_CLASSES.label}>Day</span>
                <input type="date" value={day} aria-label="Day of the sit" className="btn-field"
                  onChange={event => setDay(event.target.value || today, { refine: true })} />
              </label>
            </div>
          )}
        </header>

        <section aria-label="This sit" className="rounded-md border border-tea-border bg-tea-surface p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className={`${TYPOGRAPHY_CLASSES.h3} break-words`}>{sit ? sit.title : 'Nothing poured yet'}</h2>
              {daySits.length > 1 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {daySits.map(one => (
                    <Button key={one.id} type="button" variant="chip" aria-pressed={one.id === sit?.id}
                      onClick={() => setChosenSit(one.id)}>{one.title}</Button>
                  ))}
                </div>
              )}
            </div>
            {!tableId && (
              <Button type="button" variant={sit?.teas.length ? 'primary' : 'secondary'} className="tap-target" disabled={busy}
                icon={<Share2 size={16} strokeWidth={1.75} aria-hidden />} onClick={openSit}>
                Send this sit
              </Button>
            )}
          </div>
          {sit && justPoured && sit.teas.some(one => one.name === justPoured.name) && (
            <p role="status" className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-2`}>
              {justPoured.name} is tea {justPoured.at} at this sit. Guests see the teas in this order.
            </p>
          )}
          {sit && sit.teas.length > 0 && (
            <details className="mt-2" open={Boolean(justPoured) || undefined}>
              <summary className={`${TYPOGRAPHY_CLASSES.bodyLight} tap-target cursor-pointer text-tea-text-sec`}>
                {sit.teas.length} {sit.teas.length === 1 ? 'tea' : 'teas'} poured{pouredTotal > 0 ? `, ${pouredTotal} g` : ''}
              </summary>
            <ol className="mt-1 flex flex-col divide-y divide-tea-border">
              {sit.teas.map((poured, index) => (
                <li key={poured.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className={`${TYPOGRAPHY_CLASSES.bodyLight} w-5 shrink-0 text-tea-text-sec`}>{index + 1}</span>
                  <span className={`${TYPOGRAPHY_CLASSES.body} min-w-32 flex-1 break-words`}>{poured.name}</span>
                  <span className={`${TYPOGRAPHY_CLASSES.mono} text-tea-text-sec`}>
                    {grams(poured.grams)}{poured.short ? ', more than the shelf held' : ''}
                  </span>
                  {!tableId && sit.teas.length > 1 && (
                    <span className="flex shrink-0 gap-1">
                      <Button type="button" variant="quiet" size="sm" className="tap-target" disabled={busy || Boolean(pending) || index === 0}
                        aria-label={`Move ${poured.name} earlier`} onClick={() => move(index, -1)}><ArrowUp size={16} aria-hidden /></Button>
                      <Button type="button" variant="quiet" size="sm" className="tap-target" disabled={busy || Boolean(pending) || index === sit.teas.length - 1}
                        aria-label={`Move ${poured.name} later`} onClick={() => move(index, 1)}><ArrowDown size={16} aria-hidden /></Button>
                    </span>
                  )}
                  <Button type="button" variant="quiet" size="sm" className="tap-target" disabled={busy || Boolean(pending) || !poured.can_take_back}
                    aria-label={`Take back ${poured.name}`} onClick={() => takeBack(poured)}>Take back</Button>
                  {!poured.can_take_back && (
                    <span className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec`}>Stock access needed to take back</span>
                  )}
                </li>
              ))}
            </ol>
            </details>
          )}
        </section>

        {!padOpen && !pending && failed && <p role="alert" className={TYPOGRAPHY_CLASSES.body}>{failed}</p>}
        {!padOpen && recovery()}

        <div className="flex flex-col gap-2">
          <input type="search" value={query} placeholder="Find a tea" aria-label="Find a tea"
            className="btn-field w-full" onChange={event => setQuery(event.target.value, { refine: true })} />
        </div>

        {teas === null && !failed && <p role="status" className={TYPOGRAPHY_CLASSES.bodyLight}>Reading the shelf…</p>}
        {!inside && !tableId && (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Open the shelf by">
            <Button type="button" variant="chip" className="tap-target" aria-pressed={by === 'type'} onClick={() => setBy('type', { refine: true })}>Type</Button>
            <Button type="button" variant="chip" className="tap-target" aria-pressed={by === 'supplier'} onClick={() => setBy('supplier', { refine: true })}>Supplier</Button>
          </div>
        )}
        {!inside && (
          <ul className="-mx-3 grid grid-cols-3 gap-px border-y border-tea-border bg-tea-border sm:mx-0 sm:border-x" aria-label={by === 'supplier' ? 'Supplier' : 'Kind of tea'}>
            {kinds.map(one => (
              <li key={one.kind} className="min-w-0 bg-tea-bg">
                <Button type="button" variant="plain" onClick={() => setKind(one.kind)}
                  style={tileLook(by === 'type' ? one.kind : null)}
                  className="group relative flex h-32 w-full items-center justify-center overflow-hidden p-1.5 transition-transform active:scale-[0.98] sm:h-40 sm:p-3">
                  {/* The name sits in a small centred plate over the leaf, so it reads in either theme. */}
                  <span className="relative flex max-w-full flex-col items-center gap-0.5 rounded-xl border border-tea-border bg-tea-bg/80 px-2.5 py-1.5 text-center backdrop-blur-sm transition-colors group-hover:border-tea-gold sm:gap-1 sm:px-4 sm:py-2">
                    <span className="break-words font-display text-ui-20 leading-tight text-tea-text sm:text-ui-30">{one.kind}</span>
                    <span className="text-ui-11 uppercase tracking-widest text-tea-text-sec">{one.count} {one.count === 1 ? 'tea' : 'teas'}</span>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        {inside && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Button type="button" variant="quiet" size="sm" className="tap-target" onClick={() => (kind ? back() : setQuery('', { refine: true }))}>{by === 'supplier' ? 'All suppliers' : 'All kinds'}</Button>
                {kind && <h2 className={TYPOGRAPHY_CLASSES.h2}>{kind}</h2>}
              </div>
              {withinKinds.length > 0 && (
                <div className="flex basis-full flex-wrap gap-1" role="group" aria-label={`Inside ${kind}`}>
                  <Button type="button" variant="chip" className="tap-target" aria-pressed={!within} onClick={() => setWithin('', { refine: true })}>All {kind}</Button>
                  {withinKinds.map(one => (
                    <Button key={one.kind} type="button" variant="chip" className="tap-target" aria-pressed={within === one.kind}
                      onClick={() => setWithin(one.kind, { refine: true })}>{one.kind} · {one.count}</Button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1" role="group" aria-label="Order">
                <Button type="button" variant="chip" className="tap-target" aria-pressed={order !== 'name' && order !== 'newest'} onClick={() => setOrder('price', { refine: true })}>Price, low to high</Button>
                <Button type="button" variant="chip" className="tap-target" aria-pressed={order === 'newest'} onClick={() => setOrder('newest', { refine: true })}>Newest</Button>
                <Button type="button" variant="chip" className="tap-target" aria-pressed={order === 'name'} onClick={() => setOrder('name', { refine: true })}>A to Z</Button>
              </div>
            </div>
            <ul className="-mx-3 flex flex-col divide-y divide-tea-border border-y border-tea-border sm:mx-0">
              {shown.map(one => (
                <li key={one.id}>
                  <Button type="button" variant="plain" onClick={() => setTeaId(one.id)}
                    style={{ backgroundImage: `linear-gradient(to right, ${getTeaLedgerTones(one.type || kind, theme).wash}, transparent 38%)` }}
                    className="flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left transition-colors active:bg-tea-elevated">
                    {one.image_url && (
                      <img src={mediaUrl(one.image_url)} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-md object-cover" />
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="line-clamp-2 break-words font-display text-ui-20 leading-tight text-tea-text">{one.name}</span>
                      <span className="text-ui-11 text-tea-text-sec">
                        {[one.year, one.sample ? 'sample' : null, one.shelf === 'chest' ? 'your chest' : null, `${one.stock_grams ?? 0} g`].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className={`${TYPOGRAPHY_CLASSES.mono} shrink-0 text-tea-text`}>{pricePerGram(one)}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
        {teas !== null && typedName && (
          <div>
            <Button type="button" variant="secondary" className="tap-target btn-words" onClick={() => setTeaId('name')}>
              Pour “{typedName}” by name
            </Button>
          </div>
        )}
      </div>

      <NumberPad open={padOpen}
        name={tea ? tea.name : typedName}
        shelf={tea?.can_deduct ? `${tea.stock_grams ?? 0} g on the shelf` : undefined}
        canWeigh={!tea || tea.can_deduct === true}
        busy={busy || Boolean(pending)} onClose={back} onPour={pour}
        recovery={recovery(pending?.method === 'POST' && pending.padId === teaId)}
        error={pending ? '' : failed} />
      {!tableId && ownsShop && <PourersSheet open={pourersOpen === 'open'} onClose={back} />}
      {sit && !tableId && (
        <SitSheet open={sheet === 'open'} sit={sit} busy={busy} onClose={back} api={api}
          onChange={change => guard(async () => keep((await send('PUT', `/sits/${encodeURIComponent(sit.id)}`, change)).sit))} />
      )}
    </div>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;

function NumberPad({ open, name, shelf, canWeigh, busy, onClose, onPour, recovery, error }: {
  open: boolean; name: string; shelf?: string; canWeigh: boolean; busy: boolean; onClose: () => void; onPour: (grams: number | null) => void;
  recovery: React.ReactNode; error: string;
}) {
  const [typed, setTyped] = useState('');
  useEffect(() => { if (open) setTyped(''); }, [open, name]);
  const weight = gramsOf(typed);

  if (recovery) {
    return (
      <BottomSheet open={open} onOpenChange={next => { if (!next) onClose(); }} title={name} description={shelf}>
        <div className="px-3 pb-2">{recovery}</div>
      </BottomSheet>
    );
  }
  const feedback = error && <p role="alert" className={`${TYPOGRAPHY_CLASSES.bodyLight} px-3 pb-2`}>{error}</p>;
  if (!canWeigh) {
    return (
      <BottomSheet open={open} onOpenChange={next => { if (!next) onClose(); }} title={name}
        description="Stock access is needed to deduct grams.">
        {feedback}
        <Button type="button" className="tap-target" disabled={busy} onClick={() => onPour(null)}>Record without weight</Button>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet open={open} onOpenChange={next => { if (!next) onClose(); }} title={name} description={shelf}>
      <div className="-mx-2 flex flex-col sm:mx-auto sm:w-full sm:max-w-sm">
        {feedback}
        <output aria-live="polite" aria-label="Weight in grams"
          className="flex h-16 items-center justify-end gap-2 px-6 sm:h-20">
          <span className="font-sans text-4xl tabular-nums leading-none text-tea-text sm:text-6xl">{typed || '0'}</span>
          <span className="font-sans text-xl text-tea-text-sec">g</span>
        </output>
        <div className="grid grid-cols-3 gap-px border-y border-tea-border bg-tea-border">
          {KEYS.map(key => (
            <Button key={key} type="button" variant="plain" aria-label={key === 'back' ? 'Delete' : key === '.' ? 'Decimal point' : key}
              onClick={() => setTyped(current => addKey(current, key))}
              className="flex h-12 items-center justify-center bg-tea-bg font-sans text-3xl tabular-nums text-tea-text transition-colors active:bg-tea-elevated sm:h-20">
              {key === 'back' ? <Delete size={26} strokeWidth={1.5} aria-hidden /> : key}
            </Button>
          ))}
          <Button type="button" variant="plain" disabled={busy} onClick={() => onPour(null)}
            className="flex h-12 items-center justify-center bg-tea-bg font-sans text-base text-tea-text-sec transition-colors active:bg-tea-elevated disabled:opacity-50 sm:h-20">
            No weight
          </Button>
          <Button type="button" disabled={busy || weight === null} onClick={() => onPour(weight)}
            className="col-span-2 !h-12 !text-xl sm:!h-20">
            Enter
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}

function SitSheet({ open, sit, busy, onClose, onChange, api }: {
  open: boolean; sit: PourSit; busy: boolean; onClose: () => void; onChange: (change: Record<string, unknown>) => void; api: Doors['api'];
}) {
  const [title, setTitle] = useState(sit.title);
  const [note, setNote] = useState(sit.note ?? '');
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => { setTitle(sit.title); setNote(sit.note ?? ''); }, [sit.id, sit.title, sit.note, open]);
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    api('/places').then(result => { if (live && Array.isArray(result?.places)) setPlaces(result.places); }, () => undefined);
    return () => { live = false; };
  }, [open, api]);
  const spaces = places.filter(place => place.space);
  const others = places.filter(place => !place.space);
  return (
    <BottomSheet open={open} onOpenChange={next => { if (!next) onClose(); }} title="Send this sit" large>
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-2 pt-1">
        <label className="flex flex-col gap-1">
          <span className={TYPOGRAPHY_CLASSES.label}>Name</span>
          <input type="text" value={title} maxLength={120} className="btn-field w-full"
            onChange={event => setTitle(event.target.value)}
            onBlur={() => { if (title.trim() && title.trim() !== sit.title) onChange({ title: title.trim() }); }} />
        </label>

        <label className="flex flex-col gap-1">
          <span className={TYPOGRAPHY_CLASSES.label}>The way in</span>
          <select value={sit.place?.id ?? ''} disabled={busy} className="btn-field w-full"
            onChange={event => onChange({ place_id: event.target.value || null })}>
            <option value="">None</option>
            {spaces.length > 0 && (
              <optgroup label="Your tea spaces">
                {spaces.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
              </optgroup>
            )}
            {others.length > 0 && (
              <optgroup label="Places you sit at">
                {others.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
              </optgroup>
            )}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className={TYPOGRAPHY_CLASSES.label}>A note to your guests</span>
          <textarea value={note} rows={4} maxLength={4000}
            className="w-full rounded-md border border-tea-border bg-tea-surface p-2 font-serif text-base text-tea-text focus:border-tea-gold focus:outline-none"
            onChange={event => setNote(event.target.value)}
            onBlur={() => { if (note.trim() !== (sit.note ?? '')) onChange({ note: note.trim() }); }} />
        </label>

        <div className="flex flex-col gap-2 border-t border-tea-border pt-3">
          <p className={TYPOGRAPHY_CLASSES.bodyLight}>
            {sit.casual ? 'Anyone with the link can open this casual sit.' : 'Guests keep their existing RSVP and approval rules.'}
          </p>
          {sit.link ? (
            <SitLinkActions key={sit.id} link={sit.link} title={sit.title} busy={busy} onDisable={() => onChange({ link: false })} />
          ) : (
            <div className="flex justify-end">
              <Button type="button" className="tap-target" disabled={busy} onClick={() => onChange({ link: true })}>Create link</Button>
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

function SitLinkActions({ link, title, busy, onDisable }: {
  link: string; title: string; busy: boolean; onDisable: () => void;
}) {
  const { share, copy, copiedUrl, manualUrl } = useCardShare({ inSheet: true });
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  return (
    <>
      <p data-vaul-no-drag className={`${TYPOGRAPHY_CLASSES.mono} select-all break-all text-tea-text-sec`}>{link}</p>
      {manualUrl === link && <p role="status" className={TYPOGRAPHY_CLASSES.bodyLight}>Select the link above and copy it manually.</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="quiet" className="tap-target" disabled={busy} onClick={onDisable}>Turn off link</Button>
        {canShare && (
          <Button type="button" variant="secondary" className="tap-target" disabled={busy}
            onClick={() => void share({ card: { title, kicker: 'Teajia · A tea sit' }, url: link })}>Share</Button>
        )}
        <Button type="button" className="tap-target" disabled={busy} onClick={() => void copy(link)}>
          {copiedUrl === link ? 'Copied' : 'Copy link'}
        </Button>
      </div>
    </>
  );
}
