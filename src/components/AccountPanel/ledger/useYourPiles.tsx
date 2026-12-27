// Everything that waits on the person, sorted into Your Table's piles, each
// row with its buttons and, once opened, what it is and what they do. It only
// gathers and answers: PileDesk draws the piles.
import React from 'react';
import { Link } from 'react-router-dom';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type HostedTableSummary } from '../../../lib/api';
import { seatsTakenWord } from '../../../lib/seatsWord';
import type { HostedTableDetail, HostedTableGuest } from '../../../lib/hostingApi';
import type { AttentionItem } from '../../../lib/attentionTypes';
import type { MyNeedsYou } from '../../../lib/myNeedsYouTypes';
import type { WaitingSummaryRow } from '../../../../shared/needsYou/kinds';
import { MY_NEEDS_YOU_KEY } from '../../../lib/myNeedsYouTypes';
import { markBuyerWordsSeen, markMovedSeen, markTaggedSeen } from '../../../lib/myNeedsYouApi';
import { sentInvoicePath } from '../../../lib/sentPaths';
import { recapPath } from '../../../lib/publicSitConnections';
import { yourTablePlaceOpen } from '../../../lib/yourTablePlace';
import { HOST_TABLE_PATH } from '../../../hooks/useMayHost';
import type { TeaMasterReadiness } from '../../readiness/teaMasterReadiness';
import type { PayAccessTable } from '../../profile/types';
import { guestWhatsApp, hostTableQueryKey, seatWhatsApp } from '../../host/hostTableParts';
import type { InvoicesTable } from '../invoicesWaiting';
import { daysWord } from '../primitives';
import { RecordQuestionAsk } from './RecordQuestions';
import { heldUntil, movedWhen } from './ledgerTimes';
import { LedgerTile, dayMark, dayWords } from './ledgerParts';
import { capital, firstName, itemKey, ordersOf, type PileId } from './piles';
import type { Pile, PileRow } from './PileDesk';
import { errorWords, type OrderMoves } from './useOrderMoves';

/** The person's own order that waits for their payment. */
export interface PayOrder { id: string; number: string; since: string; partial: boolean; total: string; teas: number }

export interface YourPilesInput {
  signedIn: boolean;
  email?: string;
  /** The host's tables still to come, soonest first. */
  tables: HostedTableSummary[];
  tablePath: (id: string) => string;
  guestsPath: (id: string) => string;
  teasPath: (id: string) => string;
  needs?: MyNeedsYou;
  payOrders: PayOrder[];
  attentionItems: AttentionItem[] | null;
  /** Curate's Waiting; its "Tasted, want it?" is a thing only the owner can say. */
  curate: WaitingSummaryRow[];
  invoicesTable: InvoicesTable | null;
  payAccess: PayAccessTable | null;
  payAccessBusy: boolean;
  onApprovePayAccess?: (grantId: string) => void;
  onDeclinePayAccess?: (grantId: string) => void;
  readiness: TeaMasterReadiness | null;
  siteProblems: number;
  moves: OrderMoves;
}

type Answered = { row: PileRow; pile: PileId; words: string };

const tableTile = (at: { event_date: string; timezone: string | null }) => <LedgerTile mark={dayMark(at.event_date, at.timezone)} />;
const count = (n: number) => capital(daysWord(n));
const byWait = (a: PileRow, b: PileRow) => (a.order?.waiting_since ?? a.since ?? '').localeCompare(b.order?.waiting_since ?? b.since ?? '');

/** A table's own line, above the people asking at it. */
function TableLine({ table, to }: { table: HostedTableSummary; to: string }) {
  return (
    <li className="border-t border-tea-border first:border-t-0">
      <Link to={to} className="flex min-h-16 items-center gap-3 py-2 hover:text-tea-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold">
        {tableTile(table)}
        <span className="min-w-0 flex-1">
          <span className="block break-words font-display text-ui-20 font-medium leading-tight text-tea-text">{table.title}</span>
          <span className="block font-body text-ui-14 italic leading-snug text-tea-text-sec">{dayWords(table.event_date, table.timezone)} · {seatsTakenWord(table.seats_taken ?? table.guests.confirmed, table.seats)}</span>
        </span>
      </Link>
    </li>
  );
}

export function useYourPiles(input: YourPilesInput): { piles: Pile[]; tidy: () => void } {
  const { signedIn, email, tables, tablePath, guestsPath, teasPath, needs, payOrders, attentionItems, curate, invoicesTable, payAccess, payAccessBusy, onApprovePayAccess, onDeclinePayAccess, readiness, siteProblems, moves } = input;
  const queryClient = useQueryClient();
  // A yes or a no given here stays on its row, dimmed, until the pile is left.
  const [answered, setAnswered] = React.useState<ReadonlyMap<string, Answered>>(new Map());
  const [busy, setBusy] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState<{ key: string; words: string } | null>(null);

  const spaceAsksKey = ['space-asks', email] as const;
  const spaceAsks = useQuery({ queryKey: spaceAsksKey, queryFn: () => api.hosting.spaceAsks(), enabled: signedIn && yourTablePlaceOpen(), staleTime: 60_000, retry: false });
  // The people asking, by name: the list itself only counts them.
  const seatTables = tables.filter(table => table.guests.requested > 0 || [...answered.keys()].some(key => key.startsWith(`seat-${table.id}-`)));
  const details = useQueries({ queries: seatTables.map(table => ({
    queryKey: [...hostTableQueryKey(table.id)], queryFn: (): Promise<HostedTableDetail> => api.tables.get(table.id), staleTime: 15_000, retry: false,
  })) });

  const answer = async (pile: PileId, row: PileRow, words: string, act: () => Promise<unknown>, refresh: ReadonlyArray<readonly unknown[]>) => {
    if (busy) return;
    setBusy(row.key);
    setFailed(null);
    try {
      await act();
      setAnswered(current => new Map(current).set(row.key, { row, pile, words }));
      for (const queryKey of refresh) void queryClient.invalidateQueries({ queryKey: [...queryKey] });
    } catch (failure) {
      setFailed({ key: row.key, words: errorWords(failure) });
    } finally {
      setBusy(null);
    }
  };
  /** The row as it stands: its answer once given, or why it did not go through. */
  const stand = (row: PileRow): PileRow => {
    const said = answered.get(row.key);
    if (said) return { ...row, line: said.words, more: `${said.words}.`, actions: row.actions?.filter(action => action.href), dim: true };
    return { ...row, failed: failed?.key === row.key ? failed.words : null, actions: row.actions?.filter(action => !action.href) };
  };
  /** Rows answered here that the reads no longer hold. */
  const kept = (pile: PileId, rows: PileRow[]) => [...answered.values()].filter(said => said.pile === pile && !said.row.inset && !rows.some(row => row.key === said.row.key)).map(said => stand(said.row));
  const yesNo = (pile: PileId, row: PileRow, yes: () => Promise<unknown>, no: (() => Promise<unknown>) | null, said: [string, string], refresh: ReadonlyArray<readonly unknown[]>): PileRow => ({
    ...row,
    actions: [
      ...(no ? [{ label: 'No', onClick: () => void answer(pile, row, said[1], no, refresh), disabled: busy === row.key }] : []),
      { label: 'Yes', onClick: () => void answer(pile, row, said[0], yes, refresh), disabled: busy === row.key, primary: true },
      ...(row.actions ?? []),
    ],
  });

  // ── For you ─────────────────────────────────────────────────────────────
  const seen = (mark: Promise<unknown>) => { void mark.then(() => queryClient.invalidateQueries({ queryKey: MY_NEEDS_YOU_KEY })).catch(() => undefined); };
  const you: PileRow[] = [
    ...(needs?.seat_offers ?? []).map(offer => {
      const pass = `/event/${encodeURIComponent(offer.slug)}`;
      const held = heldUntil(offer.until, offer.timezone);
      return {
        key: `offer-${offer.id}`, testId: 'ledger-ask-seat-offer', title: offer.title, line: `Held till ${held}`,
        tile: <LedgerTile photo={offer.photo} mark={dayMark(offer.event_date, offer.timezone)} />,
        actions: [{ label: 'Claim', to: pass, primary: true }],
        more: `A seat opened at this table on ${dayWords(offer.event_date, offer.timezone)}, and it is held for you until ${held}. Claim opens the invitation, where you take it.`,
      };
    }),
    // A table the person holds a seat at moved to a new day or hour (worker/src/tableMoved.ts): shown until they look.
    ...(needs?.table_moves ?? []).map(moved => ({
      key: `moved-${moved.id}`, testId: 'ledger-ask-moved', title: moved.title, line: movedWhen(moved.event_date, moved.timezone), tile: tableTile(moved),
      actions: [{ label: 'See', to: `/event/${encodeURIComponent(moved.slug)}`, onClick: () => seen(markMovedSeen(moved.id)), primary: true }],
      more: 'You have a seat at this table, and the host changed its day or hour. See opens the invitation with the new time.',
    })),
    ...(needs?.tagged ?? []).map(photo => ({
      key: `tagged-${photo.id}`, testId: 'ledger-ask-tagged', title: `${photo.by} put you in a photo`, line: photo.title, tile: tableTile(photo),
      actions: [{ label: 'Look', to: recapPath(photo.slug), onClick: () => seen(markTaggedSeen(photo.id)), primary: true }],
      more: `${photo.by} shared a photo from ${photo.title} and named you in it. Look opens the page it is on.`,
    })),
    ...payOrders.map(order => ({
      key: `pay-${order.id}`, testId: 'ledger-ask-pay', title: order.partial ? `${order.number} · Part paid` : `Order ${order.number}`,
      line: !order.partial && order.teas > 0 ? `${order.teas} ${order.teas === 1 ? 'tea' : 'teas'}` : null,
      amount: order.partial ? `Total ${order.total}` : order.total, tile: <LedgerTile mark={dayMark(order.since)} />,
      actions: [{ label: 'Pay', to: `/account/orders/${encodeURIComponent(order.id)}`, primary: true }],
      more: `Your order from ${dayWords(order.since)}. ${order.partial ? 'Part of it is paid. ' : ''}Pay opens the order, with its teas and the ways to pay.`,
    })),
  ];

  // ── The shop's orders ───────────────────────────────────────────────────
  const items = moves.hold(attentionItems ?? []);
  const orderRows = (pile: PileId): PileRow[] => ordersOf(items, pile).map(order => ({ key: itemKey(order), order }));

  const replies: PileRow[] = [
    ...orderRows('replies'),
    ...(needs?.connect_asks ?? []).map(asked => yesNo('replies', {
      key: `connect-${asked.id}`, testId: 'ledger-ask-connect', title: asked.name, line: 'Asks to connect', since: asked.since,
      more: `${firstName(asked.name)} would like the two of you to be connected on Teajia. Yes connects you. Leave it and nothing happens.`,
    }, () => api.connections.acceptInvite(asked.id), null, ['You are connected', ''], [MY_NEEDS_YOU_KEY])),
    ...(payAccess?.pending ?? []).map(grant => ({
      key: `payaccess-${grant.id}`, testId: 'pay-access-request', title: grant.user_name || 'Someone', line: 'Asks to see how to pay', since: grant.requested_at,
      more: `${firstName(grant.user_name || 'They')} wants to see your payment details. Yes shows them from now on. No keeps them private.`,
      actions: [
        { label: 'No', onClick: () => onDeclinePayAccess?.(grant.id), disabled: payAccessBusy },
        { label: 'Yes', onClick: () => onApprovePayAccess?.(grant.id), disabled: payAccessBusy, primary: true },
      ],
    })),
    // What a buyer wrote about teas on their invoice's page, until the owner looks.
    ...(needs?.buyer_words ?? []).map(said => ({
      key: `words-${said.invoice_id}`, testId: 'ledger-ask-buyer-words', title: said.name ?? 'A buyer', line: `Wrote about ${said.count === 1 ? 'a tea' : `${daysWord(said.count)} teas`}`, since: said.since,
      actions: [{ label: 'Read', to: sentInvoicePath(said.invoice_id), onClick: () => seen(markBuyerWordsSeen(said.invoice_id)), primary: true }],
      more: `${said.name ? firstName(said.name) : 'The buyer'} left a few words about ${said.count === 1 ? 'a tea' : 'the teas'} on ${said.invoice_number ? `the page of ${said.invoice_number}` : 'their invoice’s page'}. Read opens the invoice, with what they wrote.`,
    })),
    ...(needs?.restock ?? []).map(tea => ({
      key: `restock-${tea.product_id}`, testId: 'ledger-ask-restock', title: tea.name, line: tea.count === 1 ? 'One person asks for it back' : `${count(tea.count)} ask for it back`, since: tea.since,
      actions: [{ label: 'Answer', to: '/admin/tasting-notes', primary: true }],
      more: `This tea ran out, and ${tea.count === 1 ? 'someone' : `${daysWord(tea.count)} people`} asked you to bring it back. Answer opens the list of who asked.`,
    })),
    ...(needs?.article_offers ?? []).map(offer => ({
      key: `article-${offer.id}`, testId: 'ledger-ask-article', title: offer.by || 'An article', line: `Offers an article, ${offer.title}`, since: offer.since,
      actions: [{ label: 'Read', to: '/admin/magazine?offerReview=inbox', primary: true }],
      more: `${offer.by || 'Someone'} wrote “${offer.title}” and offers it for Teajia’s pages. Read opens it, and you decide there whether it goes in.`,
    })),
  ];
  replies.push(...kept('replies', replies));
  replies.sort(byWait);

  // ── Tables, soonest first, each with the people asking ──────────────────
  const teaRow = (table: MyNeedsYou['tea_asks'][number], inset: boolean): PileRow => ({
    key: `teas-${table.table_id}`, testId: 'ledger-ask-teas', inset, tile: inset ? undefined : tableTile(table),
    title: table.count === 1 ? 'A guest asks for a tea' : `Guests ask for ${daysWord(table.count)} teas`, line: inset ? null : table.title,
    actions: [{ label: 'Answer', to: teasPath(table.table_id), primary: true }],
    more: `${table.count === 1 ? 'Someone coming would like' : 'People coming would like'} a certain tea at ${table.title}. Answer opens the table’s teas, where you say yes or no.`,
  });
  const seatRow = (table: HostedTableDetail['table'], guest: HostedTableGuest): PileRow => {
    const key = `seat-${table.id}-${guest.id}`;
    const who = firstName(guest.full_name);
    const seated = `${who} has a seat`;
    const message = answered.get(key)?.words === seated ? seatWhatsApp(guest, table) : guestWhatsApp(guest);
    const words = [guest.plus_one ? `Would bring ${daysWord(guest.plus_one)} more.` : '', guest.note ? `“${guest.note}”` : '', guest.asked_again_note ? `Asked again: “${guest.asked_again_note}”` : ''].filter(Boolean).join(' ');
    return stand(yesNo('tables', {
      key, testId: 'ledger-ask-seat', inset: true, title: guest.full_name,
      line: guest.asked_again ? 'Asks once more for a seat' : 'Asks for a seat',
      more: `${words ? `${words} ` : ''}Yes gives ${who} a seat at ${table.title}, on ${dayWords(table.event_date, table.timezone)}. No closes the ask.${message ? ' Then Message opens WhatsApp to tell them.' : ''}`,
      go: { label: 'All the guests', to: guestsPath(table.id) },
      actions: message ? [{ label: 'Message', href: message }] : [],
    }, () => api.tables.sayYes(table.id, guest.id), () => api.tables.sayNo(table.id, guest.id), [seated, `${who} was told no`], [hostTableQueryKey(table.id), ['me-tables']]));
  };
  const tableRows: PileRow[] = [];
  const teaAsks = needs?.tea_asks ?? [];
  for (const table of tables) {
    const at = seatTables.indexOf(table);
    const detail = at < 0 ? undefined : details[at]?.data;
    const guests = detail?.guests;
    const teas = teaAsks.find(ask => ask.table_id === table.id);
    const rows: PileRow[] = detail && Array.isArray(guests)
      ? guests.filter(guest => guest.status === 'requested' || answered.has(`seat-${table.id}-${guest.id}`)).map(guest => seatRow(detail.table, guest))
      : [];
    if (at >= 0 && rows.length === 0 && table.guests.requested > 0) rows.push({
      key: `ask-${table.id}`, testId: 'ledger-ask-seat', inset: true, count: table.guests.requested,
      title: table.guests.requested === 1 ? 'One asks for a seat' : `${count(table.guests.requested)} ask for a seat`,
      actions: [{ label: 'Answer', to: guestsPath(table.id), primary: true }],
      more: `Answer opens the guests of ${table.title}, where you say yes or no to each.`,
    });
    if (teas) rows.push(teaRow(teas, true));
    if (rows.length > 0) tableRows.push({ key: `table-${table.id}`, count: 0, node: <TableLine table={table} to={tablePath(table.id)} /> }, ...rows);
  }
  tableRows.push(
    ...teaAsks.filter(ask => !tables.some(table => table.id === ask.table_id)).map(ask => teaRow(ask, false)),
    ...(spaceAsks.data?.asks ?? []).map(ask => yesNo('tables', {
      key: `space-${ask.id}`, testId: 'ledger-ask-space', tile: <LedgerTile mark={dayMark(ask.date, ask.timezone)} />,
      title: `${ask.host} asks to pour`, line: `${ask.space}, ${dayWords(ask.date, ask.timezone)}`,
      more: `${firstName(ask.host)} would like to host a table at ${ask.space}. Yes lets the table go ahead there. No, and it cannot be held there.`,
    }, () => api.hosting.answerSpaceAsk(ask.id, 'yes'), () => api.hosting.answerSpaceAsk(ask.id, 'no'), ['You said yes', 'You said no'], [spaceAsksKey])),
  );
  const after = (id: string) => `${HOST_TABLE_PATH}/${encodeURIComponent(id)}?part=after`;
  tableRows.push(
    ...(needs?.who_came ?? []).map(table => ({
      key: `came-${table.table_id}`, testId: 'ledger-ask-who-came', tile: tableTile(table), title: table.title, line: 'Has ended, save who came',
      actions: [{ label: 'Save', to: after(table.table_id), primary: true }],
      more: `This table is over, with ${table.count} ${table.count === 1 ? 'guest' : 'guests'} on the list. Save who came, and each of them keeps it among the tables they sat at.`,
    })),
    ...(needs?.guest_photos ?? []).map(table => ({
      key: `photos-${table.table_id}`, testId: 'ledger-ask-photos', tile: tableTile(table), title: table.title, line: table.count === 1 ? 'A guest photo' : `${count(table.count)} guest photos`,
      actions: [{ label: 'Look', to: after(table.table_id), primary: true }],
      more: `${table.count === 1 ? 'A guest shared a photo' : 'Guests shared photos'} from this table. Look opens them, and you choose which ones go on its page.`,
    })),
  );
  tableRows.push(...kept('tables', tableRows));

  // ── To settle: small things only this person can say ────────────────────
  const decide = curate.find(row => row.id === 'decide');
  const setup = readiness && !readiness.isComplete ? readiness.nextStep : null;
  const settle: PileRow[] = [
    ...(needs?.questions ?? []).map(asked => ({ key: `question-${asked.id}`, count: asked.answer ? 0 : 1, node: <RecordQuestionAsk asked={asked} /> })),
    ...(decide && (decide.count ?? decide.names.length) > 0 ? [{
      key: 'decide', testId: 'ledger-ask-decide', title: (decide.count ?? decide.names.length) === 1 && decide.names[0] ? decide.names[0] : `${count(decide.count ?? decide.names.length)} teas you tasted`,
      line: 'Do you want it for the shop?', actions: [{ label: 'Choose', to: '/admin/stock?view=needs', primary: true }],
      more: `You tasted ${decide.names.slice(0, 3).join(', ') || 'these'}${decide.more ? ' and more' : ''} and have not said yes or no. Choose opens them in Stock.`,
    }] : []),
    ...(siteProblems > 0 ? [{
      key: 'site', testId: 'ledger-ask-site', title: siteProblems === 1 ? 'One site problem' : `${count(siteProblems)} site problems`, line: 'Seen in the last two weeks',
      actions: [{ label: 'Fix', to: '/account/fixes', primary: true }],
      more: 'Something on the site went wrong for someone. Fix opens the list, with what happened and what has been done about it.',
    }] : []),
    ...(setup ? [{
      key: 'setup', testId: 'ledger-ask-setup', title: setup.label, line: setup.detail, actions: [{ label: 'Begin', to: setup.route, primary: true }],
      more: `${setup.detail} Begin opens the place to do it.`,
    }] : []),
  ];

  const nextTable = tables[0] ? dayWords(tables[0].event_date, tables[0].timezone) : null;
  const seats = tableRows.reduce((sum, row) => sum + (row.testId === 'ledger-ask-seat' && !row.dim ? row.count ?? 1 : 0), 0);
  // Said to be paid is worked through above; the rest is still to come. When
  // the waiting list could not be read, those are kept here instead.
  const later = (invoicesTable?.waiting ?? []).filter(invoice => invoice.bali
    ? !items.some(item => item.bali && item.invoice_id === invoice.id)
    : !invoice.claimed || attentionItems === null);
  const shop = attentionItems !== null || invoicesTable !== null;
  const forYou: Pile = { id: 'you', rows: you };
  const work: Pile[] = [
    { id: 'money', rows: orderRows('money'), later },
    { id: 'parcels', rows: orderRows('parcels') },
    { id: 'replies', rows: replies.map(row => (row.order ? row : stand(row))) },
    { id: 'tables', rows: tableRows.map(row => (row.node ? row : stand(row))), seats, nextTable },
    { id: 'settle', rows: settle },
  ];
  return {
    piles: (shop ? [...work, forYou] : [forYou, ...work]).filter(pile => pile.rows.length > 0 || (pile.later?.length ?? 0) > 0),
    tidy: () => { moves.tidy(); setAnswered(new Map()); setFailed(null); },
  };
}
