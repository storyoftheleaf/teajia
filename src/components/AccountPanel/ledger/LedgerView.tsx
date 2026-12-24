// Your Table as the Ledger (Adrian chose look 2 of three, 2026-12-02; plan:
// /mnt/project-files/your-table-redesign/who-sees-what.md, mirrored in
// https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/your-table.md). One page that grows with what the person does:
// a guest sees their seats, sits, teas kept and journal; a host adds their
// tables and pay requests; a seller adds their shop's money and requests; the
// site admin adds the site. Two columns on a wide screen: what needs you on a
// quiet tint, what is yours beside it. Every block shows its real contents and
// opens or acts in place; nothing is counted as an achievement.
import React from 'react';
import type { IconProps } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type HostedTableSummary } from '../../../lib/api';
import { MY_SEATS_KEY, pastSeatPath, type MySeat } from '../../../lib/mySeatsTypes';
import { fetchMySeats } from '../../../lib/mySeatsApi';
import { useMyNeedsYou, NEEDS_YOU_POLL_MS } from '../../../hooks/useNeedsYouWaiting';
import { sentInvoicePath } from '../../../lib/sentPaths';
import { markBuyerWordsSeen, markMovedSeen, markTaggedSeen } from '../../../lib/myNeedsYouApi';
import { dayWords as tableDayWords, tableClock } from '../../../lib/tableWords';
import { MY_NEEDS_YOU_KEY } from '../../../lib/myNeedsYouTypes';
import { recapPath } from '../../../lib/publicSitConnections';
import { yourTablePlaceOpen } from '../../../lib/yourTablePlace';
import { MY_FAVOURITES_KEY } from '../../../lib/favouritesTypes';
import { ADD_CHEST_TEA_PATH, tasteChestTeaPath, type CellarItem } from '../../../lib/teaChestTypes';
import type { AttentionItem } from '../../../lib/api';
import type { CustomerTasting } from '../../../types';
import type { TeaMasterReadiness } from '../../readiness/teaMasterReadiness';
import type { PayAccessTable } from '../../profile/types';
import { sinceLine } from '../../profile/PayAccessPanel';
import { favouritesPath } from '../../../lib/favouritesOpen';
import { HOST_TABLE_PATH, hostedTablesOpen, useMayHost } from '../../../hooks/useMayHost';
import { formatCredit } from '../../../lib/hostCreditApi';
import { TEA_CREDIT_PATH } from '../../../hooks/useMyTeaCredit';
import { ATLAS_ROOT } from '../../../atlas/atlasPaths';
import { useStepParam } from '../../../hooks/useStepParam';
import { normalizeJourney } from '../../shared/orderJourneyDomain';
import { OrderJourneyStatus } from '../../shared/OrderJourneyStatus';
import { formatOrderAmount } from '../../../lib/orderMoney';
import { useRates } from '../../../admin/hooks/useAdminData';
import { InvoicesSection } from '../InvoicesSection';
import { useOpenTeaChestStock, useTeaChestStockAccount } from '../TeaChestStockLinks';
import { selectHasBundle, selectIsOwnerTier, useAppStore } from '../../../lib/store';
import { SENT_PATH } from '../../../lib/sentPaths';
import type { InvoicesTable } from '../invoicesWaiting';
import { buildWaitingLine } from '../LaunchpadView';
import { daysWord } from '../primitives';
import { YourPlace } from './YourPlace';
import { LedgerCostAsks } from './LedgerCostAsks';
import { RecordQuestionAsk } from './RecordQuestions';
import { LedgerAsk, LedgerBlock, LedgerDoorGrid, LedgerDoors, LedgerGo, LedgerLine, LedgerRow, LedgerSection, LedgerSub, LedgerTeas, LedgerTile, dayMark, dayWords } from './ledgerParts';

const TodayList = React.lazy(() => import('../../../admin/components/today/TodayList').then(m => ({ default: m.TodayList })));
// The owner's Today (what /admin/dashboard was): its own chunk, the chart in a further one.
const ShopWaiting = React.lazy(() => import('../../../admin/components/today/ShopToday').then(m => ({ default: m.ShopWaiting })));
const ShopFolds = React.lazy(() => import('../../../admin/components/today/ShopToday').then(m => ({ default: m.ShopFolds })));
const ToastProvider = React.lazy(() => import('../../../admin/components/Toast').then(m => ({ default: m.ToastProvider })));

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
}

/** A Tea Chest tea in a few words: its kind, year and what is left. */
function chestMeta(item: CellarItem): string {
  return [item.type, item.year ? String(item.year) : null, item.grams > 0 ? `${item.grams} g left` : 'None left'].filter(Boolean).join(' · ');
}

const today = () => new Date().toISOString().slice(0, 10);

/** A sentence's first letter raised, for a title that starts on a number word. */
const cap = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** "Sunday" within the week, else "6 December". */
function whenWord(iso: string, timeZone?: string | null): string {
  const date = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  const days = (date.getTime() - Date.now()) / 86_400_000;
  try {
    if (days < 0.5) return 'today';
    return new Intl.DateTimeFormat('en-GB', days < 6.5 ? { weekday: 'long', timeZone: timeZone || undefined } : { day: 'numeric', month: 'long', timeZone: timeZone || undefined }).format(date);
  } catch {
    return dayWords(iso);
  }
}

/** A deadline as a guest reads it: "6 pm today", else "6 pm Sat 19 Dec". */
/**
 * A moved table's new day and hour on the table's own clock, short enough for the row's second line on a
 * phone: "Moved: Sat, 4:00 pm". The tile beside it carries the date, and the invitation the whole sentence.
 */
export function movedWhen(iso: string, timeZone?: string | null): string {
  const clock = tableClock(iso, timeZone || 'UTC');
  const [hour, minute] = clock.time.split(':').map(Number);
  const weekday = tableDayWords(clock.date).slice(0, 3);
  return `Moved: ${weekday}, ${((hour + 11) % 12) + 1}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

function heldUntil(iso: string, timeZone?: string | null): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'soon';
  try {
    const zone = timeZone || undefined;
    const time = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: zone }).format(date).replace(':00', '');
    const sameDay = new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(date) === new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date());
    return sameDay ? `${time} today` : `${time} ${dayWords(iso, timeZone)}`;
  } catch {
    return date.toUTCString();
  }
}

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

const NEED_COLS: Record<number, string> = { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3' };

export const LedgerView: React.FC<LedgerViewProps> = props => {
  const {
    user, avatarDataUrl, onAvatarClick, hasManageRoom, manageEntryPath, manageRooms = [], isPlatformOwner,
    siteProblemCount = 0, canReadAtlas = false, membershipsCount, invoicesTable = null, attentionItems = null,
    readiness = null, payAccess = null, onApprovePayAccess, onDeclinePayAccess, payAccessBusy = false,
    teaCredit = null, lastTasting, dispositionName, onOpenLocationSwitcher, onSignOut,
  } = props;
  const displayName = user?.name || user?.email?.split('@')[0] || 'You';
  const { mayHost } = useMayHost();
  const tablesOpen = hostedTablesOpen();
  const signedIn = Boolean(user);
  // Today's gate (the dashboard route admitted the owner tier and nobody else).
  const isOwnerTier = useAppStore(selectIsOwnerTier);
  const hasStock = useAppStore(s => selectHasBundle(s, 'stock'));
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
  // What waits on the person that nothing else tells them about: a seat offered
  // to them, guests' photographs and tea asks at their tables, and hosts asking
  // to pour at their tea space (answered here, in place).
  const needsYou = useMyNeedsYou();
  const queryClient = useQueryClient();
  const spaceAsksKey = ['space-asks', user?.email] as const;
  const spaceAsks = useQuery({ queryKey: spaceAsksKey, queryFn: () => api.hosting.spaceAsks(), enabled: signedIn && yourTablePlaceOpen(), staleTime: 60_000, retry: false });
  const answerSpace = useMutation({
    mutationFn: ({ id, yes }: { id: string; yes: boolean }) => api.hosting.answerSpaceAsk(id, yes ? 'yes' : 'no'),
    onSuccess: result => queryClient.setQueryData(spaceAsksKey, { asks: result.asks }),
  });

  const nextSeats = seats.data?.next ?? [];
  const pastSeats = seats.data?.past ?? [];
  const keptTeas = favourites.data?.shop_teas ?? [];
  // Newest first, the teas with some left before the ones drunk up.
  const chestTeas = [...(chest.data?.items ?? [])]
    .sort((a, b) => Number(b.grams > 0) - Number(a.grams > 0) || (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 4);
  const openOrders = (orders.data?.orders ?? []).filter(order => {
    const journey = normalizeJourney(order.journey);
    return journey ? journey.stage !== 'closed' : !['Cancelled', 'Void', 'Voided'].includes(order.status);
  }).slice(0, 3);
  const myTables = upcomingTables(tables.data?.tables ?? []).slice(0, 3);
  // A hosted table lives in the host's own Tea Chest account. Someone who runs
  // sessions and is standing in that account opens it in the Sessions room;
  // anywhere else the room could not read it, so it opens as the host's table.
  const inRoom = hasGather && Boolean(chestAccount.data?.account?.id) && chestAccount.data?.account?.id === activeAccountId;
  const tablePath = (id: string) => (inRoom ? `/admin/events/${encodeURIComponent(id)}` : `${HOST_TABLE_PATH}/${encodeURIComponent(id)}`);
  const guestsPath = (id: string) => (inRoom ? `${tablePath(id)}?tab=requests` : `${tablePath(id)}?part=guests`);
  const asking = myTables.reduce((sum, table) => sum + table.guests.requested, 0);

  // The shop's own queue. Reported payments are confirmed on their invoice row
  // in Money, so the list below it carries everything else that waits.
  const [openRow, setOpenRow] = useStepParam('row');
  const shopWaiting = (attentionItems ?? []).filter(item => item.kind !== 'claim');
  // Anyone with a Manage room keeps its door here, whatever has loaded.
  const isSeller = hasManageRoom || Boolean(invoicesTable) || attentionItems !== null || isOwnerTier;
  const setupNext = readiness && !readiness.isComplete ? readiness.nextStep : null;
  const pendingPay = payAccess?.pending ?? [];
  // Someone who may host but has nothing waiting keeps "Host a table" among their own things,
  // so a guest's page does not open on an empty Hosting column.
  const isHost = myTables.length > 0 || pendingPay.length > 0 || Boolean(setupNext) || Boolean(teaCredit);

  // An order asks for payment until the person has said the money is on its
  // way; after that it waits on the shop, not on them.
  const payOrders = (orders.data?.orders ?? []).filter(order =>
    ['awaiting_payment', 'part_paid'].includes(normalizeJourney(order.journey)?.stage ?? '')
    && !order.payment?.hold_expired && !((order.payment?.claims_pending ?? 0) > 0)
  );
  const firstOffer = needsYou.data?.seat_offers?.[0] ?? null;
  const lead = firstOffer ? `a seat is held for you until ${heldUntil(firstOffer.until, firstOffer.timezone)}.` : ledgerLead({ siteProblems: isPlatformOwner ? siteProblemCount : 0, waiting: attentionItems, asking, toPay: payOrders.length, nextSeat: nextSeats[0] ?? null });

  // ── Needs you: every ask, with its buttons, before anything else ────────
  const seatOffers = (needsYou.data?.seat_offers ?? []).map(offer => {
    const pass = `/event/${encodeURIComponent(offer.slug)}`;
    return (
      <LedgerAsk
        key={`offer-${offer.id}`}
        testId="ledger-ask-seat-offer"
        tile={<LedgerTile photo={offer.photo} mark={dayMark(offer.event_date, offer.timezone)} />}
        title={offer.title}
        note={`Held till ${heldUntil(offer.until, offer.timezone)}`}
        to={pass}
        actions={[{ label: 'Claim', to: pass, primary: true }]}
      />
    );
  });
  const payAsks = payOrders.map(order => {
    const path = `/account/orders/${encodeURIComponent(order.id)}`;
    const partial = normalizeJourney(order.journey)?.stage === 'part_paid';
    const total = formatOrderAmount(order.total_amount_usd, order.currency, rates ?? []);
    return (
      <LedgerAsk
        key={order.id}
        testId="ledger-ask-pay"
        tile={<LedgerTile mark={dayMark(order.created_at)} />}
        title={partial ? `${order.invoice_number} · Part paid` : `Order ${order.invoice_number}`}
        meta={!partial && order.line_items_count > 0 ? `${order.line_items_count} ${order.line_items_count === 1 ? 'tea' : 'teas'}` : null}
        amount={partial ? `Total ${total}` : total}
        to={path}
        actions={[{ label: 'Pay', to: path, primary: true }]}
      />
    );
  });
  // A table the person holds a seat at moved to a new day or hour (worker/src/tableMoved.ts): shown until they look.
  const movedAsks = (needsYou.data?.table_moves ?? []).map(moved => {
    const invitation = `/event/${encodeURIComponent(moved.slug)}`;
    const seen = () => { void markMovedSeen(moved.id).then(() => queryClient.invalidateQueries({ queryKey: MY_NEEDS_YOU_KEY })).catch(() => undefined); };
    return (
      <LedgerAsk
        key={`moved-${moved.id}`}
        testId="ledger-ask-moved"
        tile={<LedgerTile mark={dayMark(moved.event_date, moved.timezone)} />}
        title={moved.title}
        note={movedWhen(moved.event_date, moved.timezone)}
        actions={[{ label: 'See', to: invitation, onClick: seen, primary: true }]}
      />
    );
  });
  const taggedAsks = (needsYou.data?.tagged ?? []).map(photo => {
    const path = recapPath(photo.slug);
    const seen = () => { void markTaggedSeen(photo.id).then(() => queryClient.invalidateQueries({ queryKey: MY_NEEDS_YOU_KEY })).catch(() => undefined); };
    return (
      <LedgerAsk
        key={`tagged-${photo.id}`}
        testId="ledger-ask-tagged"
        tile={<LedgerTile mark={dayMark(photo.event_date, photo.timezone)} />}
        title={`${photo.by} put you in a photo`}
        meta={photo.title}
        actions={[{ label: 'Look', to: path, onClick: seen, primary: true }]}
      />
    );
  });
  const connectAsks = (needsYou.data?.connect_asks ?? []).map(asked => (
    <LedgerAsk
      key={`connect-${asked.id}`}
      testId="ledger-ask-connect"
      tile={<LedgerTile mark={[(asked.name || '·').charAt(0).toUpperCase()]} />}
      title={`${asked.name} asks to connect`}
      meta={dayWords(asked.since)}
      actions={[{
        label: 'Yes',
        primary: true,
        onClick: () => { void api.connections.acceptInvite(asked.id).then(() => queryClient.invalidateQueries({ queryKey: MY_NEEDS_YOU_KEY })).catch(() => undefined); },
      }]}
    />
  ));
  const forYou = [...seatOffers, ...movedAsks, ...taggedAsks, ...connectAsks, ...payAsks];

  const atTables = [
    ...(setupNext && readiness ? [
      <LedgerAsk key="setup" tile={<LedgerTile mark={['·']} />} title={setupNext.label} note={setupNext.detail} to={setupNext.route} actions={[{ label: 'Begin', to: setupNext.route, primary: true }]} />,
    ] : []),
    ...myTables.filter(table => table.guests.requested > 0).map(table => (
      <LedgerAsk
        key={`ask-${table.id}`}
        testId="ledger-ask-seat"
        tile={<LedgerTile mark={dayMark(table.event_date, table.timezone)} />}
        title={table.guests.requested === 1 ? 'A seat ask' : cap(`${daysWord(table.guests.requested)} seat asks`)}
        meta={[table.title, `${table.guests.confirmed} of ${table.seats} taken`].filter(Boolean).join(' · ')}
        to={guestsPath(table.id)}
        actions={[{ label: 'Answer', to: guestsPath(table.id), primary: true }]}
      />
    )),
    ...(spaceAsks.data?.asks ?? []).map(ask => (
      <LedgerAsk
        key={`space-${ask.id}`}
        testId="ledger-ask-space"
        tile={<LedgerTile mark={dayMark(ask.date, ask.timezone)} />}
        title={`${ask.host} asks to pour`}
        meta={ask.space}
        actions={[
          { label: 'No', onClick: () => answerSpace.mutate({ id: ask.id, yes: false }), disabled: answerSpace.isPending },
          { label: 'Yes', onClick: () => answerSpace.mutate({ id: ask.id, yes: true }), disabled: answerSpace.isPending, primary: true },
        ]}
      />
    )),
    ...(needsYou.data?.guest_photos ?? []).map(table => {
      const path = `${HOST_TABLE_PATH}/${encodeURIComponent(table.table_id)}?part=after`;
      return (
        <LedgerAsk
          key={`photos-${table.table_id}`}
          testId="ledger-ask-photos"
          tile={<LedgerTile mark={dayMark(table.event_date, table.timezone)} />}
          title={table.count === 1 ? 'A guest photo' : cap(`${daysWord(table.count)} guest photos`)}
          meta={table.title}
          to={path}
          actions={[{ label: 'Look', to: path, primary: true }]}
        />
      );
    }),
    ...(needsYou.data?.who_came ?? []).map(table => {
      const path = `${HOST_TABLE_PATH}/${encodeURIComponent(table.table_id)}?part=after`;
      return (
        <LedgerAsk
          key={`came-${table.table_id}`}
          testId="ledger-ask-who-came"
          tile={<LedgerTile mark={dayMark(table.event_date, table.timezone)} />}
          title="Save who came"
          meta={[table.title, `${table.count} ${table.count === 1 ? 'guest' : 'guests'}`].join(' · ')}
          to={path}
          actions={[{ label: 'Save', to: path, primary: true }]}
        />
      );
    }),
    ...(needsYou.data?.tea_asks ?? []).map(table => {
      const path = inRoom ? `/admin/events/${encodeURIComponent(table.table_id)}` : `${HOST_TABLE_PATH}/${encodeURIComponent(table.table_id)}?part=teas`;
      return (
        <LedgerAsk
          key={`teas-${table.table_id}`}
          testId="ledger-ask-teas"
          tile={<LedgerTile mark={dayMark(table.event_date, table.timezone)} />}
          title={table.count === 1 ? 'A tea asked for' : cap(`${daysWord(table.count)} teas asked for`)}
          meta={table.title}
          to={path}
          actions={[{ label: 'Answer', to: path, primary: true }]}
        />
      );
    }),
    ...pendingPay.map(grant => (
      <LedgerAsk
        key={grant.id}
        testId="pay-access-request"
        tile={<LedgerTile mark={[(grant.user_name || '·').charAt(0).toUpperCase()]} />}
        title={`${grant.user_name} asks for pay details`}
        meta={sinceLine(grant)}
        actions={[
          { label: 'No', onClick: () => onDeclinePayAccess?.(grant.id), disabled: payAccessBusy },
          { label: 'Yes', onClick: () => onApprovePayAccess?.(grant.id), disabled: payAccessBusy, primary: true },
        ]}
      />
    )),
  ];

  const siteAsk = isPlatformOwner && siteProblemCount > 0 ? (
    <LedgerAsk
      key="site"
      tile={<LedgerTile mark={['!']} />}
      title={siteProblemCount === 1 ? 'One site problem' : cap(`${daysWord(siteProblemCount)} site problems`)}
      meta="Seen in the last two weeks"
      to="/account/fixes"
      actions={[{ label: 'Fix', to: '/account/fixes', primary: true }]}
    />
  ) : null;
  // Asked of the shops the person owns: a buyer's words, a tea asked back, an article offered.
  const shopAsks = [
    ...(needsYou.data?.buyer_words ?? []).map(said => {
      const seen = () => { void markBuyerWordsSeen(said.invoice_id).then(() => queryClient.invalidateQueries({ queryKey: MY_NEEDS_YOU_KEY })).catch(() => undefined); };
      return (
        <LedgerAsk
          key={`words-${said.invoice_id}`}
          testId="ledger-ask-buyer-words"
          tile={<LedgerTile mark={dayMark(said.since)} />}
          title={`${said.name ?? 'A buyer'} wrote about ${said.count === 1 ? 'a tea' : `${daysWord(said.count)} teas`}`}
          meta={said.invoice_number ?? undefined}
          actions={[{ label: 'Read', to: sentInvoicePath(said.invoice_id), onClick: seen, primary: true }]}
        />
      );
    }),
    ...(needsYou.data?.restock ?? []).map(tea => (
      <LedgerAsk
        key={`restock-${tea.product_id}`}
        testId="ledger-ask-restock"
        tile={<LedgerTile mark={dayMark(tea.since)} />}
        title={tea.count === 1 ? 'Asked back' : cap(`${daysWord(tea.count)} ask it back`)}
        meta={tea.name}
        to="/admin/tasting-notes"
        actions={[{ label: 'Answer', to: '/admin/tasting-notes', primary: true }]}
      />
    )),
    ...(needsYou.data?.article_offers ?? []).map(offer => (
      <LedgerAsk
        key={`article-${offer.id}`}
        testId="ledger-ask-article"
        tile={<LedgerTile mark={dayMark(offer.since)} />}
        title={offer.by ? `${offer.by} offers an article` : 'An article offered'}
        meta={offer.title}
        to="/admin/magazine?offerReview=inbox"
        actions={[{ label: 'Read', to: '/admin/magazine?offerReview=inbox', primary: true }]}
      />
    )),
  ];
  const shopWaits = isOwnerTier || shopWaiting.length > 0;
  const hasShopNeeds = Boolean(siteAsk) || Boolean(invoicesTable) || shopWaits || shopAsks.length > 0;

  // Small questions about the shop's records, for its owner.
  const questions = needsYou.data?.questions ?? [];

  const needGroups = [
    forYou.length > 0 ? <div key="for-you" className="min-w-0"><LedgerSub>For you</LedgerSub><ul className="m-0 list-none p-0">{forYou}</ul></div> : null,
    atTables.length > 0 || questions.length > 0 ? (
      <div key="tables" className="min-w-0">
        {atTables.length > 0 && <div data-block="your-tables"><LedgerSub>At your tables</LedgerSub><ul className="m-0 list-none p-0">{atTables}</ul></div>}
        {/* PLACEHOLDER label, Adrian to name. Under the tables, so it never takes a column and cuts the others short. */}
        {questions.length > 0 && <div data-block="questions"><LedgerSub>To settle</LedgerSub><ul className="m-0 list-none p-0">{questions.map(asked => <RecordQuestionAsk key={asked.id} asked={asked} />)}</ul></div>}
      </div>
    ) : null,
    hasShopNeeds ? (
      <div key="shop" className="min-w-0">
        <LedgerSub>Your shop</LedgerSub>
        {siteAsk && <ul className="m-0 list-none p-0">{siteAsk}</ul>}
        {shopAsks.length > 0 && <ul className="m-0 list-none p-0">{shopAsks}</ul>}
        {isOwnerTier && <LedgerCostAsks />}
        {invoicesTable && (
          <LedgerBlock id="money" label="Invoices" to={SENT_PATH}>
            <InvoicesSection table={invoicesTable} inPlace openOnly onLeave={() => {}} />
          </LedgerBlock>
        )}
        {shopWaits && (
          <div data-block="asked-for">
            <React.Suspense fallback={<p className="py-3 font-body text-ui-13 italic text-tea-text-sec">Opening…</p>}>
              <ToastProvider>
                {isOwnerTier
                  ? <ShopWaiting items={shopWaiting} open={openRow} setOpen={setOpenRow} />
                  : <TodayList items={shopWaiting} toCount={[]} stock={[]} products={[]} open={openRow} setOpen={setOpenRow} />}
              </ToastProvider>
            </React.Suspense>
          </div>
        )}
      </div>
    ) : null,
  ].filter(Boolean);

  // ── Coming up ───────────────────────────────────────────────────────────
  const onTheirWay = openOrders.filter(order => !payOrders.some(pay => pay.id === order.id));
  const coming = [
    ...myTables.map(table => (
      <LedgerLine
        key={`table-${table.id}`}
        tile={<LedgerTile mark={dayMark(table.event_date, table.timezone)} />}
        title={table.title}
        meta={['You host', dayWords(table.event_date, table.timezone), table.area_hint, `${table.guests.confirmed} of ${table.seats} seats taken`].filter(Boolean).join(' · ')}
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
        meta={order.payment?.hold_expired ? 'Stock hold expired' : [order.line_items_count > 0 ? `${order.line_items_count} ${order.line_items_count === 1 ? 'tea' : 'teas'}` : null, formatOrderAmount(order.total_amount_usd, order.currency, rates ?? [])].filter(Boolean).join(' · ')}
        to={`/account/orders/${encodeURIComponent(order.id)}`}
      />
    )),
  ];

  // ── Yours ───────────────────────────────────────────────────────────────
  const yours = (
    <>
      <YourPlace signedIn={signedIn} hasTea={(chest.data?.items?.length ?? 0) > 0} />
      <LedgerBlock id="tea-chest" label="Your Tea Chest" {...(chestIsStock ? { onOpen: () => openChestStock.mutate() } : { to: '/account/cellar' })} line={chestTeas.length > 0 ? 'Taste one, and write what you thought.' : null}>
        {openChestStock.error && <p role="alert" className="m-0 py-2 font-body text-ui-13 text-tea-text-sec">{openChestStock.error.message}</p>}
        <ul className="m-0 list-none p-0">
          {chestTeas.map(item => (
            <LedgerRow
              key={item.id}
              testId="ledger-chest-tea"
              tile={<LedgerTile photo={item.imageUrl} mark={[item.name.charAt(0).toUpperCase()]} />}
              title={item.name}
              meta={chestMeta(item)}
              to="/account/cellar"
              end={<LedgerGo to={tasteChestTeaPath(item.id)} gold>Taste</LedgerGo>}
            />
          ))}
          <LedgerRow
            testId="ledger-add-chest-tea"
            tile={<LedgerTile mark={['+']} />}
            title="Add a tea you own"
            meta="Bought, given or brought home: put it here to taste it and keep notes."
            to={ADD_CHEST_TEA_PATH}
            end={<LedgerGo to={ADD_CHEST_TEA_PATH} gold>Add</LedgerGo>}
          />
        </ul>
      </LedgerBlock>
      {keptTeas.length > 0 && (
        <LedgerBlock id="teas-kept" label="Teas you kept" to={favouritesPath()}>
          <LedgerTeas teas={keptTeas.slice(0, 8).map(tea => ({ id: tea.id, name: tea.name, meta: tea.type, photo: tea.image_url, to: tea.path }))} />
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
            {pastSeats.slice(0, 4).map(seat => (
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

  // ── Doors ───────────────────────────────────────────────────────────────
  const begins = [
    ...(mayHost && myTables.length === 0 ? [{ id: 'host', title: 'Host a table', meta: 'A table of your own, in a space you choose.', to: HOST_TABLE_PATH }] : []),
    ...(dispositionName === null ? [{ id: 'discover', title: 'Find your tea', meta: 'A few questions, and a first tea to try', to: '/discover' }] : []),
  ];
  const doors = (
    <>
      {hasManageRoom && (
        <div data-block="manage">
          <LedgerSub>Manage</LedgerSub>
          <LedgerDoorGrid doors={manageRooms.length > 0 ? manageRooms.map(room => ({ id: room.id, label: room.label, to: room.path, Icon: room.Icon })) : [{ id: 'manage', label: 'Manage', to: manageEntryPath }]} />
        </div>
      )}
      {isOwnerTier && (
        <LedgerBlock id="the-shop" label="The shop">
          <React.Suspense fallback={<p className="py-3 font-body text-ui-13 italic text-tea-text-sec">Opening…</p>}>
            <ShopFolds />
          </React.Suspense>
        </LedgerBlock>
      )}
      {isPlatformOwner && (
        <LedgerBlock id="site-doors" label="The site">
          <LedgerDoors doors={[
            ...(canReadAtlas ? [{ label: 'Tea atlas', to: ATLAS_ROOT }] : []),
            { label: 'Library', to: '/account/docs' },
            ...(siteProblemCount === 0 ? [{ label: 'Fixes', to: '/account/fixes' }] : []),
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
          ...((orders.data?.orders?.length ?? 0) > 0 ? [{ label: 'Orders', to: '/account/orders' }] : []),
          { label: 'Settings', to: '/account/settings' },
          { label: 'Sign out', onClick: onSignOut },
        ]} />
      </footer>
    </>
  );

  // The few things a person puts on their table themselves, one tap each,
  // above everything else so nobody hunts for them.
  const firstChestTea = chestTeas.find(item => item.grams > 0) ?? chestTeas[0] ?? null;
  const addDoors = [
    { label: 'A tea you own', to: ADD_CHEST_TEA_PATH },
    { label: 'A tasting', to: firstChestTea ? tasteChestTeaPath(firstChestTea.id) : '/account/journal' },
    ...(mayHost ? [{ label: 'A table', to: HOST_TABLE_PATH }] : []),
    ...(!avatarDataUrl ? [{ label: 'Your photo', onClick: onAvatarClick }] : []),
  ];

  const lowerCols = coming.length > 0 ? 'lg:grid-cols-3' : 'lg:grid-cols-2';

  return (
    <div className="mx-auto w-full max-w-[76rem] px-4 pb-12 lg:px-10" data-testid="your-table-ledger">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-tea-border pb-4 pt-8 lg:pt-12">
        <div className="flex min-w-0 items-center gap-4">
          <button
            type="button"
            onClick={onAvatarClick}
            className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-tea-accent-sub focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold"
            aria-label="Edit your photo"
          >
            {avatarDataUrl
              ? <img src={avatarDataUrl} alt="" className="h-full w-full object-cover" />
              : <span className="font-display text-ui-20 text-tea-gold">{displayName.charAt(0).toUpperCase()}</span>}
          </button>
          <p className="m-0 truncate font-display text-ui-36 font-normal leading-none tracking-[0.01em] text-tea-text lg:text-ui-40" title={displayName}>{displayName}</p>
        </div>
        {lead && <p className="m-0 min-w-0 text-balance font-display text-ui-22 italic leading-tight text-tea-gold-lt" data-testid="ledger-lead">{lead}</p>}
      </header>

      <nav className="border-b border-tea-border" aria-label="Add to your table" data-block="add">
        <LedgerDoors label="Add" doors={addDoors} />
      </nav>

      {needGroups.length > 0 && (
        <LedgerSection id="needs" title="Needs you" className="pb-2">
          {/* As many columns as there are groups, so two groups share the width
              rather than leaving a third column empty and cutting names short. */}
          <div className={`lg:grid lg:items-start lg:gap-x-10 ${NEED_COLS[needGroups.length] ?? 'lg:grid-cols-3'}`} data-column="needs">{needGroups}</div>
        </LedgerSection>
      )}

      <div className={`lg:grid lg:items-start lg:gap-x-10 ${lowerCols}`}>
        {coming.length > 0 && (
          <LedgerSection id="coming" title="Coming up">
            <ul className="m-0 mt-3 list-none border-t border-tea-border p-0">{coming}</ul>
          </LedgerSection>
        )}
        <LedgerSection id="yours" title="Yours">
          <div data-column="yours">{yours}</div>
        </LedgerSection>
        <LedgerSection id="doors" title="Doors">{doors}</LedgerSection>
      </div>
    </div>
  );
};
