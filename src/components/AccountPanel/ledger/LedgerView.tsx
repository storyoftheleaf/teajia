// Your Table (Adrian chose "One pile at a time", 2026-12-24, over the Ledger
// of 2026-12-02; plan: todo/plans/your-table.md). One page that grows with
// what the person does: a guest sees their seats, teas and journal; a host
// adds their tables; a seller adds their shop's money, parcels and replies;
// the site's owner adds the site. What waits on them comes first, sorted into
// piles (useYourPiles.tsx, PileDesk.tsx), then what is theirs. Every row acts
// in place and opens to say more; nothing is counted as an achievement.
import React from 'react';
import type { IconProps } from '@phosphor-icons/react';
import { Stack } from '@phosphor-icons/react/dist/csr/Stack';
import { useQuery } from '@tanstack/react-query';
import { api, type HostedTableSummary } from '../../../lib/api';
import { seatsTakenWord } from '../../../lib/seatsWord';
import { MY_SEATS_KEY, pastSeatPath, type MySeat } from '../../../lib/mySeatsTypes';
import { fetchMySeats } from '../../../lib/mySeatsApi';
import { useMyNeedsYou, NEEDS_YOU_POLL_MS } from '../../../hooks/useNeedsYouWaiting';
import { MY_FAVOURITES_KEY } from '../../../lib/favouritesTypes';
import { ADD_CHEST_TEA_PATH, tasteChestTeaPath, type CellarItem } from '../../../lib/teaChestTypes';
import type { AttentionItem } from '../../../lib/attentionTypes';
import type { WaitingSummaryRow } from '../../../../shared/needsYou/kinds';
import type { CustomerTasting } from '../../../types';
import type { TeaMasterReadiness } from '../../readiness/teaMasterReadiness';
import type { PayAccessTable } from '../../profile/types';
import { favouritesPath } from '../../../lib/favouritesOpen';
import { SENT_PATH } from '../../../lib/sentPaths';
import { HOST_TABLE_PATH, hostedTablesOpen, useMayHost } from '../../../hooks/useMayHost';
import { formatCredit } from '../../../lib/hostCreditApi';
import { TEA_CREDIT_PATH } from '../../../hooks/useMyTeaCredit';
import { ATLAS_ROOT } from '../../../atlas/atlasPaths';
import { useIsWide } from '../../../hooks/useIsWide';
import { useStepParam } from '../../../hooks/useStepParam';
import { normalizeJourney } from '../../shared/orderJourneyDomain';
import { formatOrderAmount } from '../../../lib/orderMoney';
import { useBaliReceipts } from '../../shared/useBaliReceipts';
import { useRates } from '../../../admin/hooks/useAdminData';
import type { ShelfPart } from '../../../admin/components/today/ShopToday';
import { useOpenTeaChestStock, useTeaChestStockAccount } from '../TeaChestStockLinks';
import { selectHasBundle, selectIsOwnerTier, useAppStore } from '../../../lib/store';
import type { InvoicesTable } from '../invoicesWaiting';
import { buildWaitingLine } from '../LaunchpadView';
import { daysWord } from '../primitives';
import { YourPlace } from './YourPlace';
import { LedgerCostAsks } from './LedgerCostAsks';
import { PileDesk, pileCount } from './PileDesk';
import { PILE_TITLES, WHOLE_DAY, waitingWords, type PileId } from './piles';
import { QuickStarts, quickStarts, workLinks } from './QuickStarts';
import { SinceYesterday } from './SinceYesterday';
import { heldUntil, whenWord } from './ledgerTimes';
import { useOrderMoves } from './useOrderMoves';
import { useYourPiles, type PayOrder } from './useYourPiles';
import { LEDGER_LABEL, LedgerBlock, LedgerDoorGrid, LedgerDoors, LedgerGo, LedgerLine, LedgerRow, LedgerSection, LedgerSub, LedgerTeas, LedgerTile, dayMark, dayWords } from './ledgerParts';

// The owner's stock and numbers: their own chunk, the chart in a further one.
const ShelfWords = React.lazy(() => import('../../../admin/components/today/ShopToday').then(m => ({ default: m.ShelfWords })));
const ShelfList = React.lazy(() => import('../../../admin/components/today/ShopToday').then(m => ({ default: m.ShelfList })));
const ShopFolds = React.lazy(() => import('../../../admin/components/today/ShopToday').then(m => ({ default: m.ShopFolds })));
const ToastProvider = React.lazy(() => import('../../../admin/components/Toast').then(m => ({ default: m.ToastProvider })));
const QuickNote = React.lazy(() => import('./QuickNote'));

const SHELF_TITLES: Record<ShelfPart, string> = { count: 'To count', low: 'Running low', cost: 'No cost yet' };
const OPENING = <p className="m-0 py-3 font-body text-ui-14 italic text-tea-text-sec">Opening…</p>;

export interface LedgerViewProps {
  user: { name?: string; email: string } | null;
  avatarDataUrl: string | null;
  onAvatarClick: () => void;
  hasManageRoom: boolean;
  manageEntryPath: string;
  manageRooms?: ReadonlyArray<{ id: string; label: string; path: string; Icon?: React.ComponentType<IconProps> }>;
  isPlatformOwner: boolean;
  siteProblemCount?: number;
  canReadAtlas?: boolean;
  membershipsCount: number;
  invoicesTable?: InvoicesTable | null;
  attentionItems?: AttentionItem[] | null;
  /** Curate's Waiting, one line a group, for whoever may curate. */
  curate?: WaitingSummaryRow[];
  readiness?: TeaMasterReadiness | null;
  payAccess?: PayAccessTable | null;
  onApprovePayAccess?: (grantId: string) => void;
  onDeclinePayAccess?: (grantId: string) => void;
  payAccessBusy?: boolean;
  teaCredit?: { available: number; currency: string } | null;
  lastTasting: CustomerTasting | null;
  dispositionName: string | null;
  onOpenLocationSwitcher: () => void;
  onSignOut: () => void;
  /** Light or dark, among the doors at the foot. */
  themeDoor?: { label: string; onClick: (event: React.MouseEvent) => void };
}

/** A Tea Chest tea in a few words: its kind, year and what is left. */
function chestMeta(item: CellarItem): string {
  return [item.type, item.year ? String(item.year) : null, item.grams > 0 ? `${item.grams} g left` : 'None left'].filter(Boolean).join(' · ');
}

const today = () => new Date().toISOString().slice(0, 10);

/** What a next seat says about itself, in a few words. */
function seatWords(seat: MySeat): string {
  if (seat.status === 'confirmed') return 'Your seat is kept.';
  if (seat.status === 'waitlist') return 'On the waitlist.';
  return 'Asked for, waiting on the host.';
}

/** The one line under the name: the most pressing thing, or nothing. */
export function ledgerLead({ siteProblems, waiting, asking, toPay = 0, nextSeat }: {
  siteProblems: number;
  waiting: AttentionItem[] | null;
  asking: number;
  /** The person's own orders waiting for their payment. */
  toPay?: number;
  nextSeat: MySeat | null;
}): string | null {
  if (siteProblems > 0) return siteProblems === 1 ? 'one site problem to fix.' : `${daysWord(siteProblems)} site problems to fix.`;
  if (waiting && waiting.length > 0) return buildWaitingLine(waiting);
  if (asking > 0) return asking === 1 ? 'someone is asking for a seat.' : `${daysWord(asking)} people asking for a seat.`;
  if (toPay > 0) return toPay === 1 ? 'an order is waiting for your payment.' : `${daysWord(toPay)} orders are waiting for your payment.`;
  if (nextSeat) {
    const when = whenWord(nextSeat.event_date, nextSeat.timezone);
    if (nextSeat.status === 'confirmed') return when === 'today' ? 'your seat is kept for today.' : `your seat is kept for ${when}.`;
    if (nextSeat.status === 'waitlist') return `you are on the waitlist for ${when}.`;
    return `your seat for ${when} is asked for.`;
  }
  return null;
}

/** The host's tables still to come, soonest first. */
function upcomingTables(tables: HostedTableSummary[]): HostedTableSummary[] {
  const now = today();
  return tables
    .filter(table => (table.event_end_date ?? table.event_date).slice(0, 10) >= now && !['cancelled', 'completed', 'archived'].includes(table.lifecycle_status))
    .sort((a, b) => (a.event_date < b.event_date ? -1 : 1));
}

export const LedgerView: React.FC<LedgerViewProps> = props => {
  const {
    user, avatarDataUrl, onAvatarClick, hasManageRoom, manageEntryPath, manageRooms = [], isPlatformOwner,
    siteProblemCount = 0, canReadAtlas = false, membershipsCount, invoicesTable = null, attentionItems = null, curate = [],
    readiness = null, payAccess = null, onApprovePayAccess, onDeclinePayAccess, payAccessBusy = false,
    teaCredit = null, lastTasting, dispositionName, onOpenLocationSwitcher, onSignOut, themeDoor,
  } = props;
  const displayName = user?.name || user?.email?.split('@')[0] || 'You';
  const { mayHost } = useMayHost();
  const tablesOpen = hostedTablesOpen();
  const signedIn = Boolean(user);
  const wide = useIsWide();
  // The owner tier, and nobody else, reads the shop's numbers and stock backlog here.
  const isOwnerTier = useAppStore(selectIsOwnerTier);
  const hasStock = useAppStore(s => selectHasBundle(s, 'stock'));
  const hasSell = useAppStore(s => selectHasBundle(s, 'sell'));
  const hasGather = useAppStore(s => selectHasBundle(s, 'gather'));
  const activeAccountId = useAppStore(s => s.activeAccountId);
  // Someone who keeps stock has the Tea Chest as Stock's other side.
  const chestIsStock = signedIn && (hasStock || isOwnerTier);
  const chestAccount = useTeaChestStockAccount(chestIsStock || (signedIn && hasGather));
  const openChestStock = useOpenTeaChestStock(chestIsStock);

  const seats = useQuery({ queryKey: MY_SEATS_KEY, queryFn: fetchMySeats, enabled: signedIn, staleTime: 60_000, retry: false });
  const favourites = useQuery({ queryKey: MY_FAVOURITES_KEY, queryFn: () => api.favourites.list(), enabled: signedIn, staleTime: 60_000, retry: false });
  const orders = useQuery({ queryKey: ['me', 'orders'], queryFn: () => api.me.orders(), enabled: signedIn, staleTime: 60_000, retry: false });
  const tables = useQuery({
    queryKey: ['me-tables', user?.email],
    queryFn: () => api.tables.list().catch(() => ({ tables: [] as HostedTableSummary[] })),
    enabled: signedIn && tablesOpen,
    staleTime: 15_000,
    // Who is coming, as it changes (Adrian, 2026-12-15).
    refetchInterval: NEEDS_YOU_POLL_MS,
    retry: false,
  });
  // The person's own page, read as Settings reads it, for the "Your page" door once it is published.
  const ownPage = useQuery({ queryKey: ['profile', 'self'], queryFn: api.profile.getSelf, enabled: signedIn, staleTime: 1000 * 60 * 5, retry: false });
  const ownPageSlug = ownPage.data?.profile?.is_published ? ownPage.data.profile.slug : null;
  const chest = useQuery({ queryKey: ['cellar'], queryFn: () => api.cellar.list(), enabled: signedIn, staleTime: 60_000, retry: false });
  const { data: rates } = useRates();
  // What waits on the person that nothing else tells them about.
  const needsYou = useMyNeedsYou();

  const nextSeats = seats.data?.next ?? [];
  const pastSeats = seats.data?.past ?? [];
  const keptTeas = favourites.data?.shop_teas ?? [];
  // Newest first, the teas with some left before the ones drunk up.
  const chestTeas = [...(chest.data?.items ?? [])]
    .sort((a, b) => Number(b.grams > 0) - Number(a.grams > 0) || (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, wide ? 8 : 6);
  const myOrders = useBaliReceipts(orders.data?.orders ?? []);
  const openOrders = myOrders.filter(order => {
    const journey = order.receipt?.journey ?? normalizeJourney(order.journey);
    return journey ? journey.stage !== 'closed' : !['Cancelled', 'Void', 'Voided'].includes(order.status);
  }).slice(0, 3);
  const myTables = upcomingTables(tables.data?.tables ?? []);
  // A hosted table lives in the host's own Tea Chest account. Someone who runs
  // sessions and is standing in that account opens it in the Sessions room;
  // anywhere else the room could not read it, so it opens as the host's table.
  const inRoom = hasGather && Boolean(chestAccount.data?.account?.id) && chestAccount.data?.account?.id === activeAccountId;
  const tablePath = (id: string) => (inRoom ? `/admin/events/${encodeURIComponent(id)}` : `${HOST_TABLE_PATH}/${encodeURIComponent(id)}`);
  const guestsPath = (id: string) => (inRoom ? `${tablePath(id)}?tab=requests` : `${tablePath(id)}?part=guests`);
  const teasPath = (id: string) => (inRoom ? tablePath(id) : `${tablePath(id)}?part=teas`);
  const asking = myTables.reduce((sum, table) => sum + table.guests.requested, 0);

  // Anyone with a Manage room works here: the piles, the quick starts, the news.
  const worksHere = hasManageRoom || Boolean(invoicesTable) || attentionItems !== null || isOwnerTier;

  // An order asks for payment until the person has said the money is on its
  // way; after that it waits on the shop, not on them.
  const payOrders: PayOrder[] = myOrders.filter(order =>
    order.receipt ? order.receipt.canPay :
    ['awaiting_payment', 'part_paid'].includes(normalizeJourney(order.journey)?.stage ?? '')
    && !order.payment?.hold_expired && !((order.payment?.claims_pending ?? 0) > 0)
  ).map(order => ({
    id: order.id, number: order.invoice_number, since: order.created_at, teas: order.line_items_count,
    partial: (order.receipt?.journey ?? normalizeJourney(order.journey))?.stage === 'part_paid',
    total: order.receipt?.amount ?? formatOrderAmount(order.total_amount_usd, order.currency, rates ?? []),
  }));
  const firstOffer = needsYou.data?.seat_offers?.[0] ?? null;
  const lead = firstOffer ? `a seat is held for you until ${heldUntil(firstOffer.until, firstOffer.timezone)}.` : ledgerLead({ siteProblems: isPlatformOwner ? siteProblemCount : 0, waiting: attentionItems, asking, toPay: payOrders.length, nextSeat: nextSeats[0] ?? null });

  // ── What waits on them ──────────────────────────────────────────────────
  const moves = useOrderMoves();
  const { piles, tidy } = useYourPiles({
    signedIn, email: user?.email, tables: myTables, tablePath, guestsPath, teasPath, needs: needsYou.data, payOrders,
    attentionItems, curate, invoicesTable, payAccess, payAccessBusy, onApprovePayAccess, onDeclinePayAccess, readiness,
    siteProblems: isPlatformOwner ? siteProblemCount : 0, moves,
  });
  const total = piles.reduce((sum, pile) => sum + pileCount(pile, moves), 0);
  // Once a day is worked pile by pile it stays so, however far it is worked down.
  const [busyDay, setBusyDay] = React.useState(false); // history: not a step
  if (total > WHOLE_DAY && !busyDay) setBusyDay(true);
  const [pileParam, setPileParam] = useStepParam('pile');
  const [shelfParam, setShelf] = useStepParam('shelf');
  const [shelfRow, setShelfRow] = useStepParam('shelf_row');
  const shelfPart = isOwnerTier && shelfParam in SHELF_TITLES ? shelfParam as ShelfPart : null;
  const asked = pileParam in PILE_TITLES && piles.some(pile => pile.id === pileParam) ? pileParam as PileId : null;
  const chosen = asked ?? (wide && busyDay ? (piles.find(pile => pile.rows.length > 0) ?? piles[0])?.id ?? null : null);
  const choosePile = (pile: PileId | null) => { tidy(); setPileParam(pile, { drop: ['row', 'pick', 'later', 'shelf', 'shelf_row', 'question', 'count_by'] }); };
  const openShelf = (part: ShelfPart) => setShelf(part, { drop: ['pile', 'row', 'pick', 'later', 'question', 'shelf_row'] });
  const [noteOpen, setNoteOpen] = useStepParam('note');
  const [picking] = useStepParam('pick');

  // ── Coming up ───────────────────────────────────────────────────────────
  const onTheirWay = openOrders.filter(order => !payOrders.some(pay => pay.id === order.id));
  const coming = [
    // A table that has ended waits under Tables to be saved; it is not coming up as well.
    ...myTables.filter(table => !(needsYou.data?.who_came ?? []).some(over => over.table_id === table.id)).slice(0, 3).map(table => (
      <LedgerLine
        key={`table-${table.id}`}
        tile={<LedgerTile mark={dayMark(table.event_date, table.timezone)} />}
        title={table.title}
        meta={['You host', dayWords(table.event_date, table.timezone), table.area_hint, seatsTakenWord(table.seats_taken ?? table.guests.confirmed, table.seats)].filter(Boolean).join(' · ')}
        to={tablePath(table.id)}
      />
    )),
    ...nextSeats.slice(0, 2).map(seat => (
      <LedgerLine
        key={`seat-${seat.id}`}
        tile={<LedgerTile photo={seat.photo} mark={dayMark(seat.event_date, seat.timezone)} />}
        title={seat.title}
        meta={[dayWords(seat.event_date, seat.timezone), seat.area, seatWords(seat)].filter(Boolean).join(' · ')}
        to={`/event/${encodeURIComponent(seat.slug)}`}
      />
    )),
    ...onTheirWay.map(order => (
      <LedgerLine
        key={`order-${order.id}`}
        tile={<LedgerTile mark={dayMark(order.created_at)} />}
        title={`Order ${order.invoice_number}`}
        meta={order.receipt ? [order.receipt.journey.label, order.receipt.amount].join(' · ') : order.payment?.hold_expired ? 'Stock hold expired' : [order.line_items_count > 0 ? `${order.line_items_count} ${order.line_items_count === 1 ? 'tea' : 'teas'}` : null, formatOrderAmount(order.total_amount_usd, order.currency, rates ?? [])].filter(Boolean).join(' · ')}
        to={`/account/orders/${encodeURIComponent(order.id)}`}
      />
    )),
  ];
  const comingUp = coming.length > 0 && (
    <section data-section="coming" aria-label="Coming up">
      <h2 className={`${LEDGER_LABEL} m-0 pb-2`}>Coming up</h2>
      <ul className="m-0 list-none border-t border-tea-border p-0">{coming}</ul>
    </section>
  );
  const news = worksHere && hasSell && <SinceYesterday owner={isOwnerTier} limit={wide ? 5 : 3} />;
  const shelfWords = (isOwnerTier || curate.length > 0) && (
    <section data-block="shelf" aria-label="The shelf">
      <h2 className={`${LEDGER_LABEL} m-0 flex min-h-tap items-center gap-2.5`}><Stack size={18} weight="light" className="text-tea-text-sec" />The shelf</h2>
      <React.Suspense fallback={OPENING}><ShelfWords curate={curate} ownsStock={isOwnerTier} setPart={openShelf} /></React.Suspense>
    </section>
  );
  const aside = (news || shelfWords || comingUp) ? <div className="flex flex-col gap-6 border-t border-tea-border pt-4 lg:border-t-0 lg:pt-0">{news}{comingUp}{shelfWords}</div> : null;
  const shelf = shelfPart && (
    <section aria-label={SHELF_TITLES[shelfPart]} data-testid="ledger-shelf">
      <h2 className="m-0 flex items-center gap-3 pb-3 font-display text-ui-30 font-medium leading-none text-tea-text"><Stack size={26} weight="light" className="shrink-0 text-tea-gold-lt" />{SHELF_TITLES[shelfPart]}</h2>
      <React.Suspense fallback={OPENING}>
        <ToastProvider>
          {shelfPart === 'cost' ? <LedgerCostAsks /> : <ShelfList part={shelfPart} open={shelfRow} setOpen={setShelfRow} />}
        </ToastProvider>
      </React.Suspense>
    </section>
  );

  // ── Yours ───────────────────────────────────────────────────────────────
  const teas = (
    <LedgerBlock id="tea-chest" label="Your Tea Chest" {...(chestIsStock ? { onOpen: () => openChestStock.mutate() } : { to: '/account/cellar' })}
      end={<LedgerGo to={ADD_CHEST_TEA_PATH} gold>Add</LedgerGo>}>
      {openChestStock.error && <p role="alert" className="m-0 py-2 font-body text-ui-13 text-tea-text-sec">{openChestStock.error.message}</p>}
      {chestTeas.length > 0
        ? <LedgerTeas wide teas={chestTeas.map(item => ({ id: item.id, name: item.name, meta: chestMeta(item), photo: item.imageUrl, to: '/account/cellar', go: { label: 'Taste', to: tasteChestTeaPath(item.id) } }))} />
        : <p className="m-0 py-3 font-body text-ui-15 italic text-tea-text-sec">Bought, given or brought home: put a tea here to taste it and keep notes.</p>}
    </LedgerBlock>
  );
  const own = (
    <>
      <YourPlace signedIn={signedIn} hasTea={(chest.data?.items?.length ?? 0) > 0} />
      {keptTeas.length > 0 && (
        <LedgerBlock id="teas-kept" label="Teas you kept" to={favouritesPath()}>
          <LedgerTeas teas={keptTeas.slice(0, wide ? 4 : 3).map(tea => ({ id: tea.id, name: tea.name, meta: tea.type, photo: tea.image_url, to: tea.path }))} />
        </LedgerBlock>
      )}
      {lastTasting && (
        <LedgerBlock id="journal" label="Your journal" to="/account/journal">
          <ul className="m-0 list-none p-0">
            <LedgerRow
              tile={<LedgerTile photo={lastTasting.productImage} mark={dayMark(lastTasting.createdAt)} />}
              title={lastTasting.productName}
              meta={`Tasted ${dayWords(lastTasting.createdAt)}`}
              to="/account/journal"
              end={<LedgerGo to="/account/journal" gold>Write</LedgerGo>}
            />
          </ul>
        </LedgerBlock>
      )}
      {pastSeats.length > 0 && (
        <LedgerBlock id="your-sits" label="Your tables" to="/account/sits">
          <ul className="m-0 list-none p-0">
            {pastSeats.slice(0, 3).map(seat => (
              <LedgerLine
                key={seat.id}
                tile={<LedgerTile photo={seat.photo} mark={dayMark(seat.event_date, seat.timezone)} />}
                title={seat.title}
                meta={[dayWords(seat.event_date, seat.timezone), seat.host ? `with ${seat.host}` : null, seat.area].filter(Boolean).join(' · ')}
                to={pastSeatPath(seat)}
              />
            ))}
          </ul>
        </LedgerBlock>
      )}
      {teaCredit && (
        <LedgerBlock id="tea-credit" label="Tea credit">
          <ul className="m-0 list-none p-0">
            <LedgerLine
              tile={<LedgerTile mark={['·']} />}
              title={teaCredit.available > 0 ? `${formatCredit(teaCredit.available, teaCredit.currency)} ready to use on tea` : 'From the tables you host'}
              meta="Credit in tea, from the tables you host"
              to={TEA_CREDIT_PATH}
            />
          </ul>
        </LedgerBlock>
      )}
    </>
  );
  const hasOwn = keptTeas.length > 0 || Boolean(lastTasting) || pastSeats.length > 0 || Boolean(teaCredit);

  // ── Doors ───────────────────────────────────────────────────────────────
  const begins = [
    ...(mayHost && myTables.length === 0 && !worksHere ? [{ id: 'host', title: 'Host a table', meta: 'A table of your own, in a space you choose.', to: HOST_TABLE_PATH }] : []),
    ...(dispositionName === null && !worksHere ? [{ id: 'discover', title: 'Find your tea', meta: 'A few questions, and a first tea to try', to: '/discover' }] : []),
  ];
  // The rooms the phone's brown row does not carry already.
  const onTheRow = new Set(workLinks(manageRooms, () => {}).map(link => link.id));
  const otherRooms = manageRooms.length > 0
    ? manageRooms.filter(room => !onTheRow.has(room.id)).map(room => ({ id: room.id, label: room.label, to: room.path, Icon: room.Icon }))
    : [{ id: 'manage', label: 'Manage', to: manageEntryPath }];
  const doors = (
    <>
      {isOwnerTier && (
        <LedgerBlock id="the-shop" label="The shop">
          <React.Suspense fallback={OPENING}><ShopFolds /></React.Suspense>
        </LedgerBlock>
      )}
      {/* The laptop's rail carries the Manage rooms already; on a phone the brown row carries most of them, so only the rest are doors here. */}
      {hasManageRoom && !wide && otherRooms.length > 0 && (
        <div data-block="manage">
          <LedgerSub>Manage</LedgerSub>
          <LedgerDoorGrid doors={otherRooms} />
        </div>
      )}
      {isPlatformOwner && (
        <LedgerBlock id="site-doors" label="The site">
          <LedgerDoors doors={[
            ...(canReadAtlas ? [{ label: 'Tea atlas', to: ATLAS_ROOT }] : []),
            { label: 'Library', to: '/account/docs' },
            { label: 'Fixes', to: '/account/fixes' },
          ]} />
        </LedgerBlock>
      )}
      {begins.length > 0 && (
        <div data-block="begin">
          <LedgerSub>Begin</LedgerSub>
          <ul className="m-0 list-none p-0">
            {begins.map(door => <LedgerLine key={door.id} title={door.title} meta={door.meta} to={door.to} />)}
          </ul>
        </div>
      )}
      <footer className="mt-4" data-block="foot">
        <LedgerDoors doors={[
          ...(membershipsCount > 1 ? [{ label: 'All your tables', onClick: onOpenLocationSwitcher }] : []),
          ...(ownPageSlug ? [{ label: 'Your page', to: `/people/${encodeURIComponent(ownPageSlug)}` }] : []),
          ...(myOrders.length > 0 ? [{ label: 'Orders', to: '/account/orders' }] : []),
          ...(invoicesTable ? [{ label: 'Invoices', to: SENT_PATH }] : []),
          { label: 'Settings', to: '/account/settings' },
          ...(themeDoor ? [themeDoor] : []),
          { label: 'Sign out', onClick: onSignOut },
        ]} />
      </footer>
    </>
  );

  // The few things a person puts on their table themselves, one tap each.
  // Someone who works here starts from the quick starts instead.
  const firstChestTea = chestTeas.find(item => item.grams > 0) ?? chestTeas[0] ?? null;
  const addDoors = [
    { label: 'A tea you own', to: ADD_CHEST_TEA_PATH },
    { label: 'A tasting', to: firstChestTea ? tasteChestTeaPath(firstChestTea.id) : '/account/journal' },
    ...(mayHost ? [{ label: 'A table', to: HOST_TABLE_PATH }] : []),
    ...(!avatarDataUrl ? [{ label: 'Your photo', onClick: onAvatarClick }] : []),
  ];
  const rowLinks = worksHere && !wide ? workLinks(hasManageRoom ? manageRooms : [], () => setNoteOpen('1')) : [];
  const starts = worksHere && wide ? quickStarts({ sells: hasSell, stocks: hasStock, hosts: mayHost, owns: isOwnerTier, onNote: () => setNoteOpen('1') }) : [];

  // On a phone a pile or a part of the shelf is its own step, with the name
  // and everything of theirs left behind it.
  const inStep = !wide && Boolean(asked || shelfPart);
  const date = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()).replace(',', '');

  return (
    <div className="mx-auto w-full max-w-[82rem] px-4 pb-12 lg:px-10" data-testid="your-table-ledger">
      {!inStep && (
        <header className={`flex flex-wrap items-center gap-x-4 gap-y-2 pt-6 lg:pt-10 ${worksHere ? 'pb-5 lg:pb-7' : 'border-b border-tea-border pb-4'}`}>
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onAvatarClick}
              className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-tea-accent-sub focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold"
              aria-label="Edit your photo"
            >
              {avatarDataUrl
                ? <img src={avatarDataUrl} alt="" className="h-full w-full object-cover" />
                : <span className="font-display text-ui-20 text-tea-gold-lt">{displayName.charAt(0).toUpperCase()}</span>}
            </button>
            <div className="min-w-0">
              <p className={`cut-line truncate font-display font-normal leading-none tracking-[0.01em] text-tea-text ${worksHere ? 'text-ui-26' : 'text-ui-36 lg:text-ui-40'}`} title={displayName}>{displayName}</p>
              {worksHere && <p className="m-0 mt-1.5 font-sans text-ui-13 leading-none text-tea-text-sec" data-testid="ledger-day">{[date, waitingWords(total)].filter(Boolean).join(' · ')}</p>}
            </div>
          </div>
          {!worksHere && lead && <p className="m-0 min-w-0 text-balance font-display text-ui-22 italic leading-tight text-tea-gold-lt" data-testid="ledger-lead">{lead}</p>}
          {wide && starts.length > 0 && <div className="ml-auto"><QuickStarts starts={starts} storey={false} /></div>}
        </header>
      )}
      {rowLinks.length > 0 && picking !== '1' && noteOpen !== '1' && <QuickStarts starts={rowLinks} storey />}

      {!worksHere && !inStep && (
        <nav className="mb-6 border-b border-tea-border" aria-label="Add to your table" data-block="add">
          <LedgerDoors label="Add" doors={addDoors} />
        </nav>
      )}

      <PileDesk piles={piles} moves={moves} whole={!busyDay} chosen={chosen} choosePile={choosePile} aside={aside} shelf={shelf} />

      {!inStep && (
        <LedgerSection id="yours" title="Yours" className="mt-4 lg:mt-10 lg:border-t lg:border-tea-border">
          <div data-column="yours">
            {teas}
            <div className={hasOwn ? 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-14' : ''}>
              <div className="min-w-0">{own}</div>
              <div className="min-w-0">{doors}</div>
            </div>
          </div>
        </LedgerSection>
      )}

      {noteOpen === '1' && <React.Suspense fallback={null}><QuickNote onClose={() => setNoteOpen(null)} wordsPath={hasStock ? '/admin/stock/words' : null} /></React.Suspense>}
    </div>
  );
};
