// Your Table as the Ledger (Adrian chose look 2 of three, 2026-12-02; plan:
// /mnt/project-files/your-table-redesign/who-sees-what.md, mirrored in
// https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/your-table.md). One page that grows with what the person does:
// a guest sees their seats, sits, teas kept and journal; a host adds their
// tables and pay requests; a seller adds their shop's money and requests; the
// site admin adds the site. Two columns on a wide screen: what needs you on a
// quiet tint, what is yours beside it. Every block shows its real contents and
// opens or acts in place; nothing is counted as an achievement.
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type HostedTableSummary } from '../../../lib/api';
import { MY_SEATS_KEY, type MySeat } from '../../../lib/mySeatsTypes';
import { fetchMySeats } from '../../../lib/mySeatsApi';
import { MY_FAVOURITES_KEY } from '../../../lib/favouritesTypes';
import { ADD_CHEST_TEA_PATH, tasteChestTeaPath, type CellarItem } from '../../../lib/teaChestTypes';
import type { AttentionItem } from '../../../lib/api';
import type { CustomerTasting } from '../../../types';
import type { TeaMasterReadiness } from '../../readiness/teaMasterReadiness';
import type { PayAccessTable } from '../../profile/types';
import { PayAccessRequestRow } from '../../profile/PayAccessPanel';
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
import { LedgerBlock, LedgerDoors, LedgerGo, LedgerGroup, LedgerRow, LedgerTeas, LedgerTile, dayMark, dayWords } from './ledgerParts';

const TodayList = React.lazy(() => import('../../../admin/components/today/TodayList').then(m => ({ default: m.TodayList })));
// The owner's Today (what /admin/dashboard was): its own chunk, the chart in a further one.
const ShopWaiting = React.lazy(() => import('../../../admin/components/today/ShopToday').then(m => ({ default: m.ShopWaiting })));
const ShopFolds = React.lazy(() => import('../../../admin/components/today/ShopToday').then(m => ({ default: m.ShopFolds })));
const ToastProvider = React.lazy(() => import('../../../admin/components/Toast').then(m => ({ default: m.ToastProvider })));

/** Group names, placeholders until Adrian names them (2026-12-02). */
export const LEDGER_GROUPS = { site: 'The site', shop: 'Your shop', hosting: 'Hosting', yours: 'Your table' } as const;

export interface LedgerViewProps {
  user: { name?: string; email: string } | null;
  avatarDataUrl: string | null;
  onAvatarClick: () => void;
  hasManageRoom: boolean;
  manageEntryPath: string;
  manageRooms?: ReadonlyArray<{ id: string; label: string; path: string }>;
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
    staleTime: 60_000,
    retry: false,
  });
  const chest = useQuery({ queryKey: ['cellar'], queryFn: () => api.cellar.list(), enabled: signedIn, staleTime: 60_000, retry: false });
  const { data: rates } = useRates();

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

  const toPay = openOrders.filter(order => ['awaiting_payment', 'part_paid'].includes(normalizeJourney(order.journey)?.stage ?? '')).length;
  const lead = ledgerLead({ siteProblems: isPlatformOwner ? siteProblemCount : 0, waiting: attentionItems, asking, toPay, nextSeat: nextSeats[0] ?? null });

  // ── What needs you ──────────────────────────────────────────────────────
  const site = isPlatformOwner ? (
    <LedgerGroup name={LEDGER_GROUPS.site} key="site">
      {siteProblemCount > 0 && (
        <LedgerBlock id="site-problems" label="To fix">
          <ul className="m-0 list-none p-0">
            <LedgerRow tile={<LedgerTile mark={['!']} />} title={siteProblemCount === 1 ? 'One site problem' : cap(`${daysWord(siteProblemCount)} site problems`)} meta="Seen in the last two weeks" to="/account/fixes" end={<LedgerGo to="/account/fixes" gold>Fix</LedgerGo>} />
          </ul>
        </LedgerBlock>
      )}
      <LedgerBlock id="site-doors" label="Doors">
        <LedgerDoors doors={[
          ...(canReadAtlas ? [{ label: 'Tea atlas', to: ATLAS_ROOT }] : []),
          { label: 'Library', to: '/account/docs' },
          // While a problem waits, "To fix" above is the door.
          ...(siteProblemCount === 0 ? [{ label: 'Fixes', to: '/account/fixes' }] : []),
        ]} />
      </LedgerBlock>
    </LedgerGroup>
  ) : null;

  const shop = isSeller ? (
    <LedgerGroup name={LEDGER_GROUPS.shop} key="shop">
      {invoicesTable && (
        <LedgerBlock id="money" label="Invoices" to={`${SENT_PATH}?kind=invoice`}>
          <InvoicesSection table={invoicesTable} inPlace openOnly onLeave={() => {}} />
        </LedgerBlock>
      )}
      {(isOwnerTier || shopWaiting.length > 0) && (
        <LedgerBlock id="asked-for" label="Waiting on you">
          <React.Suspense fallback={<p className="py-3 font-body text-ui-13 italic text-tea-text-sec">Opening…</p>}>
            <ToastProvider>
              {isOwnerTier
                ? <ShopWaiting items={shopWaiting} open={openRow} setOpen={setOpenRow} />
                : <TodayList items={shopWaiting} toCount={[]} stock={[]} products={[]} open={openRow} setOpen={setOpenRow} />}
            </ToastProvider>
          </React.Suspense>
        </LedgerBlock>
      )}
      {isOwnerTier && (
        <LedgerBlock id="the-shop" label="The shop">
          <React.Suspense fallback={<p className="py-3 font-body text-ui-13 italic text-tea-text-sec">Opening…</p>}>
            <ShopFolds />
          </React.Suspense>
        </LedgerBlock>
      )}
      {hasManageRoom && (
        <LedgerBlock id="manage" label="Manage">
          <LedgerDoors doors={manageRooms.length > 0 ? manageRooms.map(room => ({ label: room.label, to: room.path })) : [{ label: 'Open Manage', to: manageEntryPath }]} />
        </LedgerBlock>
      )}
    </LedgerGroup>
  ) : null;

  const hosting = isHost ? (
    <LedgerGroup name={LEDGER_GROUPS.hosting} key="hosting">
      {setupNext && readiness && (
        <LedgerBlock id="setting-up" label="Setting up">
          <ul className="m-0 list-none p-0">
            <LedgerRow tile={<LedgerTile mark={['·']} />} title={setupNext.label} note={setupNext.detail} to={setupNext.route} end={<LedgerGo to={setupNext.route} gold>Begin</LedgerGo>} />
          </ul>
        </LedgerBlock>
      )}
      {(myTables.length > 0 || mayHost) && (
        <LedgerBlock id="your-tables" label="Your tables">
          <ul className="m-0 list-none p-0">
            {myTables.map(table => {
              const path = tablePath(table.id);
              return (
                <React.Fragment key={table.id}>
                  <LedgerRow
                    tile={<LedgerTile mark={dayMark(table.event_date, table.timezone)} />}
                    title={table.title}
                    meta={[dayWords(table.event_date, table.timezone), table.area_hint].filter(Boolean).join(' · ')}
                    amount={`${table.guests.confirmed} of ${table.seats} seats taken`}
                    to={path}
                    end={<LedgerGo to={path}>Open</LedgerGo>}
                  />
                  {table.guests.requested > 0 && (
                    <LedgerRow
                      under
                      tile={<LedgerTile small mark={[String(table.guests.requested)]} />}
                      title={table.guests.requested === 1 ? 'One person asks for a seat' : cap(`${daysWord(table.guests.requested)} people ask for a seat`)}
                      to={guestsPath(table.id)}
                      end={<LedgerGo to={guestsPath(table.id)} gold>Answer</LedgerGo>}
                    />
                  )}
                </React.Fragment>
              );
            })}
            {mayHost && myTables.length === 0 && (
              <LedgerRow tile={<LedgerTile mark={['+']} />} title="Host a table" meta="Free to host, and your record is yours." to={HOST_TABLE_PATH} end={<LedgerGo to={HOST_TABLE_PATH}>Begin</LedgerGo>} />
            )}
          </ul>
        </LedgerBlock>
      )}
      {pendingPay.length > 0 && (
        <LedgerBlock id="pay-requests" label="Pay requests">
          <ul className="m-0 list-none divide-y divide-tea-border p-0">
            {pendingPay.map(grant => (
              <PayAccessRequestRow key={grant.id} grant={grant} busy={payAccessBusy} onApprove={() => onApprovePayAccess?.(grant.id)} onDecline={() => onDeclinePayAccess?.(grant.id)} />
            ))}
          </ul>
        </LedgerBlock>
      )}
      {teaCredit && (
        <LedgerBlock id="tea-credit" label="Tea credit">
          <ul className="m-0 list-none p-0">
            <LedgerRow
              tile={<LedgerTile mark={['·']} />}
              title={teaCredit.available > 0 ? 'Ready to use on tea' : 'From the tables you host'}
              meta="Credit in tea, from the tables you host"
              amount={teaCredit.available > 0 ? formatCredit(teaCredit.available, teaCredit.currency) : null}
              to={TEA_CREDIT_PATH}
              end={<LedgerGo to={TEA_CREDIT_PATH}>Open</LedgerGo>}
            />
          </ul>
        </LedgerBlock>
      )}
    </LedgerGroup>
  ) : null;

  const needs = [site, shop, hosting].filter(Boolean);

  // ── What is yours ───────────────────────────────────────────────────────
  const yours = (
    <LedgerGroup name={LEDGER_GROUPS.yours} key="yours">
      <YourPlace signedIn={signedIn} hasTea={(chest.data?.items?.length ?? 0) > 0} />
      {nextSeats.length > 0 && (
        <LedgerBlock id="next-seat" label="Your next seat">
          <ul className="m-0 list-none p-0">
            {nextSeats.slice(0, 2).map(seat => (
              <LedgerRow
                key={seat.id}
                testId="ledger-next-seat"
                tile={<LedgerTile photo={seat.photo} mark={dayMark(seat.event_date, seat.timezone)} />}
                title={seat.title}
                meta={[dayWords(seat.event_date, seat.timezone), seat.area].filter(Boolean).join(' · ')}
                note={[seat.host ? `Hosted by ${seat.host}.` : null, seatWords(seat)].filter(Boolean).join(' ')}
                to={`/event/${encodeURIComponent(seat.slug)}`}
                end={<LedgerGo to={`/event/${encodeURIComponent(seat.slug)}`} gold>Open pass</LedgerGo>}
              />
            ))}
          </ul>
        </LedgerBlock>
      )}
      {openOrders.length > 0 && (
        <LedgerBlock id="orders" label="Your orders" to="/account/orders">
          <ul className="m-0 list-none p-0">
            {openOrders.map(order => {
              const path = `/account/orders/${encodeURIComponent(order.id)}`;
              return (
                <LedgerRow
                  key={order.id}
                  tile={<LedgerTile mark={dayMark(order.created_at)} />}
                  title={`Order ${order.invoice_number}`}
                  meta={order.line_items_count > 0 ? `${order.line_items_count} ${order.line_items_count === 1 ? 'tea' : 'teas'}` : null}
                  note={null}
                  amount={formatOrderAmount(order.total_amount_usd, order.currency, rates ?? [])}
                  to={path}
                  end={<span className="flex items-center gap-2"><OrderJourneyStatus journey={normalizeJourney(order.journey)} variant="inline" /><LedgerGo to={path}>Open</LedgerGo></span>}
                />
              );
            })}
          </ul>
        </LedgerBlock>
      )}
      {pastSeats.length > 0 && (
        <LedgerBlock id="your-sits" label="Your sits" to="/account/sits">
          <ul className="m-0 list-none p-0">
            {pastSeats.slice(0, 4).map(seat => (
              <LedgerRow
                key={seat.id}
                tile={<LedgerTile photo={seat.photo} mark={dayMark(seat.event_date, seat.timezone)} />}
                title={seat.title}
                meta={[dayWords(seat.event_date, seat.timezone), seat.host ? `with ${seat.host}` : null, seat.area].filter(Boolean).join(' · ')}
                to={`/event/${encodeURIComponent(seat.slug)}`}
                end={<LedgerGo to={`/event/${encodeURIComponent(seat.slug)}`}>Open</LedgerGo>}
              />
            ))}
          </ul>
        </LedgerBlock>
      )}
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
          <LedgerTeas wide={needs.length === 0} teas={keptTeas.slice(0, 8).map(tea => ({ id: tea.id, name: tea.name, meta: tea.type, photo: tea.image_url, to: tea.path }))} />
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
      {dispositionName === null && (
        <LedgerBlock id="discover" label="Find your tea">
          <ul className="m-0 list-none p-0">
            <LedgerRow tile={<LedgerTile mark={['?']} />} title="A few questions, and a first tea to try" to="/discover" end={<LedgerGo to="/discover">Begin</LedgerGo>} />
          </ul>
        </LedgerBlock>
      )}
    </LedgerGroup>
  );

  const foot = (
    <footer className="mt-8 border-t border-tea-border pt-2" data-block="foot">
      <LedgerDoors doors={[
        ...(membershipsCount > 1 ? [{ label: 'All your tables', onClick: onOpenLocationSwitcher }] : []),
        { label: 'Settings', to: '/account/settings' },
        { label: 'Sign out', onClick: onSignOut },
      ]} />
    </footer>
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

  // A short list of things waiting takes the narrow column, so neither side stands empty.
  const heavy = isSeller || (isPlatformOwner && siteProblemCount > 0);

  return (
    <div className="mx-auto w-full max-w-[76rem] pb-12 lg:px-10" data-testid="your-table-ledger">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-tea-border px-4 pb-4 pt-8 lg:px-0 lg:pt-12">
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
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="m-0 font-display text-ui-36 font-normal leading-none tracking-[0.01em] text-tea-text lg:text-ui-40">{displayName}</p>
          {lead && <p className="m-0 font-display text-ui-22 italic leading-tight text-tea-gold-lt" data-testid="ledger-lead">{lead}</p>}
        </div>
      </header>

      <nav className="border-b border-tea-border px-4 lg:px-0" aria-label="Add to your table" data-block="add">
        <LedgerDoors label="Add" doors={addDoors} />
      </nav>

      {needs.length > 0 ? (
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-x-10">
          <div className={`bg-tea-surface px-4 pb-6 pt-1 lg:px-6 ${heavy ? 'lg:col-span-7' : 'lg:col-span-5'}`} data-column="needs">
            {needs}
          </div>
          <div className={`px-4 pb-6 pt-1 lg:px-0 ${heavy ? 'lg:col-span-5' : 'lg:col-span-7'}`} data-column="yours">
            {yours}
            {foot}
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-3xl px-4 pb-6 pt-1 lg:px-0" data-column="yours">
          {yours}
          {foot}
        </div>
      )}
    </div>
  );
};
