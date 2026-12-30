// What waits on the person, one pile at a time (Adrian chose look A,
// 2026-12-24: "once we get a massive amount of orders, it just looks like a
// huge list of things to do"). On a laptop: the piles down the left, the
// chosen one in the middle, whatever is opened beside it. On a phone: the
// piles, then a pile as its own step. A light day is shown whole, with no
// pile to choose. Which pile, which row and choosing several are steps in the
// address, so Back walks them. It decides nothing about who sees what:
// LedgerView sorts the piles and hands them over.
import React from 'react';
import { HandCoins } from '@phosphor-icons/react/dist/csr/HandCoins';
import { BoxArrowUp } from '@phosphor-icons/react/dist/csr/BoxArrowUp';
import { ChatCircleDots } from '@phosphor-icons/react/dist/csr/ChatCircleDots';
import { Question as QuestionMark } from '@phosphor-icons/react/dist/csr/Question';
import { EnvelopeSimple } from '@phosphor-icons/react/dist/csr/EnvelopeSimple';
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight';
import { Link, useNavigate } from 'react-router-dom';
import type { AttentionItem } from '../../../lib/attentionTypes';
import { formatRupiah } from '../../../lib/baliOrder';
import { sentInvoicePath } from '../../../lib/sentPaths';
import { useIsWide } from '../../../hooks/useIsWide';
import { useStepParam } from '../../../hooks/useStepParam';
import { actionLabel, askFor, needsPrice, needsQuote, needsStock, quotePath } from '../../../admin/components/today/todayWords';
import { TeaCup } from '../../TeaCupIcon';
import { Button } from '../../shared/Button';
import { MarkPaidButton } from '../../shared/MarkPaidButton';
import { localInvoice, localStanding, openedNote, owedAmount, owedTotal, standingNote, type WaitingInvoice } from '../invoicesWaiting';
import { daysWord } from '../primitives';
import { LEDGER_LABEL, LedgerAsk, QuietAsks, type LedgerActionDef } from './ledgerParts';
import { OpenedAsk, OpenedOrder, Question, type OrderFace } from './OpenedRow';
import { Storey } from './QuickStarts';
import { useShopSends } from './SinceYesterday';
import type { OrderMoves } from './useOrderMoves';
import { PILE_TITLES, SHORT_PILE, capital, daysWaited, itemKey, orderLine, pileWords, sumWords, totalUsd, waitWords, type PileId } from './piles';

export interface PileRow {
  key: string;
  /** How many things this row stands for; 0 for a table's own line. */
  count?: number;
  testId?: string;
  /** An order: its words, buttons and details come from its kind. */
  order?: AttentionItem;
  /** Draws itself: a table's line, a question with its own answers. */
  node?: React.ReactNode;
  title?: string;
  line?: string | null;
  tile?: React.ReactNode;
  since?: string | null;
  amount?: string | null;
  actions?: LedgerActionDef[];
  /** In whole sentences, what this is and what its button does. */
  more?: string;
  go?: { label: string; to: string };
  inset?: boolean;
  dim?: boolean;
  /** Why its button did not go through. */
  failed?: string | null;
}

export interface Pile {
  id: PileId;
  rows: PileRow[];
  /** Money in: invoices nobody has said they paid yet, folded under the pile. */
  later?: WaitingInvoice[];
  seats?: number;
  nextTable?: string | null;
}

const ICONS: Record<PileId, React.ComponentType<{ size?: number | string; className?: string }>> = {
  you: p => <EnvelopeSimple weight="light" {...p} />, money: p => <HandCoins weight="light" {...p} />, parcels: p => <BoxArrowUp weight="light" {...p} />,
  replies: p => <ChatCircleDots weight="light" {...p} />, tables: p => <TeaCup strokeWidth={1.15} {...p} />, settle: p => <QuestionMark weight="light" {...p} />,
};

const isDone = (row: PileRow, moves: OrderMoves) => row.dim || (row.order ? moves.done.has(itemKey(row.order)) : false);
export const pileCount = (pile: Pile, moves: OrderMoves) => pile.rows.reduce((sum, row) => sum + (isDone(row, moves) ? 0 : row.count ?? 1), 0);
const oldest = (pile: Pile, moves: OrderMoves) => Math.max(0, ...pile.rows.filter(row => !isDone(row, moves)).map(row => daysWaited(row.order?.waiting_since ?? row.since) ?? 0));

/** Can be chosen with others: a payment said to be sent, a parcel whose teas are already taken. */
const choosable = (row: PileRow, moves: OrderMoves) => Boolean(row.order && !row.order.bali && !isDone(row, moves) && (row.order.kind === 'claim' || (row.order.kind === 'unsent' && !needsStock(row.order))));

export function PileDesk({ piles, moves, whole, chosen, choosePile, aside, shelf }: {
  piles: Pile[];
  moves: OrderMoves;
  /** A light day: every pile shown, none to choose. */
  whole: boolean;
  /** The pile being worked through; on a phone `null` shows the piles themselves. */
  chosen: PileId | null;
  choosePile: (pile: PileId | null) => void;
  /** Beside the list while nothing is opened: what happened, the shelf, what is coming. */
  aside?: React.ReactNode;
  /** A part of the shelf opened in the pile's place. */
  shelf?: React.ReactNode;
}) {
  const navigate = useNavigate();
  const wide = useIsWide();
  const three = useIsWide(1180);
  // An opened row, "paper:" for its whole invoice, "edit:" for its edit form.
  const [openParam, setOpenParam] = useStepParam('row');
  const [mode, openKey] = openParam.includes(':') ? openParam.split(':') : ['open', openParam];
  const face = mode as OrderFace;
  const [picking, setPicking] = useStepParam('pick');
  const [later, setLater] = useStepParam('later');
  const [asking, setAsking] = React.useState<string | null>(null); // history: not a step
  const [ticked, setTicked] = React.useState<ReadonlySet<string>>(new Set()); // history: not a step
  const [running, setRunning] = React.useState(false); // history: not a step
  const [missed, setMissed] = React.useState(0); // history: not a step

  const pile = piles.find(candidate => candidate.id === chosen) ?? null;
  const laterShown = later === '1' && piles.some(candidate => (candidate.later?.length ?? 0) > 0);
  const opens = useShopSends(laterShown);

  const open = (key: string | null) => { setAsking(null); setOpenParam(key); };
  const toggle = (key: string) => open(openKey === key ? null : key);
  const setFace = (key: string) => (next: OrderFace) => setOpenParam(next === 'open' ? key : `${next}:${key}`);
  const choosing = picking === '1' && pile && pile.rows.some(row => row.order) ? pile : null;
  const chosenRows = choosing ? choosing.rows.filter(row => ticked.has(row.key) && choosable(row, moves)) : [];

  // ── One row ─────────────────────────────────────────────────────────────
  const press = (row: PileRow, item: AttentionItem) => {
    if (needsPrice(item)) setOpenParam(`edit:${row.key}`);
    else if (needsQuote(item)) navigate(quotePath(item));
    else if (item.kind === 'refund') toggle(row.key);
    else if (askFor(item)) setAsking(asking === row.key ? null : row.key);
    else void moves.run(item);
  };

  const details = (from: Pile, row: PileRow, framed: boolean) => {
    const at = from.rows.indexOf(row);
    const following = from.rows.slice(at + 1).find(candidate => candidate.order && !isDone(candidate, moves));
    const label = PILE_TITLES[from.id];
    if (row.order) return (
      <OpenedOrder key={row.key} item={row.order} label={label} moves={moves} face={face} setFace={setFace(row.key)} onClose={() => open(null)} framed={framed}
        next={following ? { name: following.order?.person ?? 'the next one', go: () => open(following.key) } : null} />
    );
    return (
      <OpenedAsk label={label} title={row.title ?? ''} more={row.more ?? ''} go={row.go} onClose={() => open(null)} framed={framed}>
        {framed && row.actions?.map(action => (action.href
          ? <a key={action.label} href={action.href} target="_blank" rel="noopener noreferrer" className="btn-secondary">{action.label}</a>
          : action.to
          ? <Link key={action.label} to={action.to} onClick={action.onClick} className={action.primary ? 'btn-primary' : 'btn-secondary'}>{action.label}</Link>
          : <Button key={action.label} variant={action.primary ? 'primary' : 'secondary'} disabled={action.disabled} onClick={action.onClick}>{action.label}</Button>
        ))}
      </OpenedAsk>
    );
  };

  const drawRow = (from: Pile, row: PileRow) => {
    if (row.node) return <React.Fragment key={row.key}>{row.node}</React.Fragment>;
    const item = row.order;
    if (item?.bali) {
      const bali = localInvoice(item.bali);
      const to = quotePath(item);
      const amount = item.kind === 'claim' ? item.bali.total_idr : item.kind === 'refund' ? bali.paid_idr : bali.total_idr;
      const total = amount == null ? null : formatRupiah(amount);
      return <LedgerAsk key={row.key} testId={`today-${itemKey(item)}`} title={capital(item.person ?? item.label)}
        note={item.kind === 'refund' ? 'Refund due' : needsStock(item) ? 'Check stock' : localStanding(bali, item.kind === 'claim')}
        amount={wide ? total : null} meta={wide ? null : total} onOpen={() => navigate(to)}
        actions={[{ label: 'Open in Sales', to, primary: true }]} />;
    }
    const settled = item ? moves.done.get(itemKey(item)) : undefined;
    const waited = daysWaited(item?.waiting_since ?? row.since);
    const line = settled?.words ?? (item ? capital(orderLine(item)) : row.line);
    // The parcels' own line already says when it was paid; a phone has no column for the days.
    const daysApart = waited != null && from.id !== 'parcels' && !settled;
    const isOpen = openKey === row.key;
    const question = item && !settled && asking === row.key ? askFor(item) : null;
    const failure = item ? (isOpen ? undefined : moves.failed.get(itemKey(item))) : row.failed;
    const said = daysApart && !wide && from.id !== 'tables' && from.id !== 'you' ? [line, waitWords(waited)].filter(Boolean).join(', ') : line;
    return (
      <LedgerAsk key={row.key} testId={row.testId ?? (item ? `today-${itemKey(item)}` : undefined)} tile={row.tile}
        title={item ? capital(item.person ?? item.label) : row.title ?? ''} note={said}
        days={daysApart && from.id !== 'tables' ? waitWords(waited) : null}
        amount={item ? (item.amount_usd != null && (wide || item.kind !== 'unsent') ? sumWords(item.amount_usd) : null) : row.amount}
        actions={settled ? [] : item
          ? [{ label: actionLabel(item), onClick: () => press(row, item), primary: true, disabled: moves.busy.has(itemKey(item)) }]
          : row.actions ?? []}
        tick={choosing ? (choosable(row, moves) ? { on: ticked.has(row.key), toggle: () => setTicked(current => { const next = new Set(current); if (!next.delete(row.key)) next.add(row.key); return next; }) } : null) : undefined}
        onOpen={() => toggle(row.key)} open={isOpen} dim={Boolean(settled) || row.dim} inset={row.inset}
        below={<>
          {question && item && <Question question={question.question} yes={question.yes} busy={moves.busy.has(itemKey(item))} onNo={() => setAsking(null)} onYes={() => void moves.run(item).then(() => setAsking(null))} />}
          {failure && <p role="alert" className="m-0 pb-3 font-sans text-ui-13 text-tea-text">{failure}</p>}
          {isOpen && !three && details(from, row, false)}
        </>} />
    );
  };

  /** Only the first row of a long pile leads with the bright button. */
  const drawRows = (from: Pile) => {
    const long = from.rows.length > SHORT_PILE;
    return from.rows.map((row, index) => <QuietAsks.Provider key={row.key} value={long && index > 0}>{drawRow(from, row)}</QuietAsks.Provider>);
  };

  const drawLater = (from: Pile) => {
    const waiting = from.later ?? [];
    if (waiting.length === 0) return null;
    const total = owedAmount(owedTotal(waiting), sumWords);
    return (
      <div className="border-t border-tea-border" data-block="money">
        <div className="flex min-h-14 items-center justify-between gap-3">
          <span className="font-sans text-ui-13 text-tea-text-sec" data-testid="ledger-later">Still to come: {waiting.length} {waiting.length === 1 ? 'invoice' : 'invoices'}{total && `, ${total}`}</span>
          <Button variant="quiet" className="-mr-2" onClick={() => setLater(laterShown ? null : '1')} aria-expanded={laterShown}>{laterShown ? 'Hide' : 'Show'}</Button>
        </div>
        {laterShown && (
          <ul className="m-0 list-none border-t border-tea-border p-0">
            {waiting.map(invoice => {
              const key = `later-${invoice.id}`;
              const waited = daysWaited(invoice.created_at);
              if (invoice.bali) {
                const bali = localInvoice(invoice.bali, invoice.payment);
                const to = sentInvoicePath(invoice.id);
                const total = bali.total_idr == null ? null : formatRupiah(bali.total_idr);
                return <LedgerAsk key={key} testId={`table-invoice-${invoice.id}`} title={invoice.customer_name || invoice.invoice_number}
                  note={standingNote(invoice)} amount={wide ? total : null} meta={wide ? null : total}
                  actions={[{ label: 'Open in Sales', to }]} onOpen={() => navigate(to)} />;
              }
              const line = [invoice.invoice_number, standingNote(invoice), invoice.draft ? '' : openedNote(opens.data?.find(send => send.id === invoice.id))].filter(Boolean).join(', ');
              return (
                <LedgerAsk key={key} testId={`table-invoice-${invoice.id}`} title={invoice.customer_name || invoice.invoice_number || 'Invoice'} note={line}
                  days={waited == null ? null : waitWords(waited)} amount={sumWords(invoice.outstanding_usd)} actions={[]}
                  end={<MarkPaidButton invoiceId={invoice.id} onPaid={moves.settle} />} onOpen={() => toggle(key)} open={openKey === key}
                  below={openKey === key && !three
                    ? <OpenedOrder key={key} invoice={invoice} label="Still to come" moves={moves} face={face} setFace={setFace(key)} onClose={() => open(null)} framed={false} />
                    : null} />
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  // ── Choosing several ────────────────────────────────────────────────────
  const canChoose = (from: Pile) => (from.id === 'money' || from.id === 'parcels') && from.rows.filter(row => choosable(row, moves)).length > SHORT_PILE;
  const orders = chosenRows.map(row => row.order!).filter(Boolean);
  const several = orders.length === 1 ? '' : `All ${daysWord(orders.length)} `;
  const yesWords = capital(`${several}${choosing?.id === 'parcels' ? 'sent' : 'received'}`);
  const goAll = async () => {
    setRunning(true);
    const left = await moves.runAll(orders);
    setRunning(false);
    setMissed(left);
    setTicked(new Set());
    if (left === 0) setPicking(null);
  };
  const review = choosing && (
    <div className="border border-tea-border bg-tea-surface px-5 pb-5 pt-4" data-testid="ledger-review">
      <span className={LEDGER_LABEL}>{PILE_TITLES[choosing.id]}</span>
      <h3 className="m-0 mb-3 mt-1 font-display text-ui-32 font-medium leading-none text-tea-text">
        {orders.length === 0 ? 'Choose from the list' : `${capital(daysWord(orders.length))} ${choosing.id === 'parcels' ? (orders.length === 1 ? 'parcel' : 'parcels') : orders.length === 1 ? 'payment' : 'payments'}`}
      </h3>
      {orders.length > 0 && (
        <ul className="m-0 list-none p-0">
          {orders.map(order => (
            <li key={itemKey(order)} className="flex items-baseline gap-3 border-t border-tea-border py-2.5">
              <span className="min-w-0 flex-1 break-words font-display text-ui-20 font-medium leading-tight text-tea-text">{order.person}</span>
              <span className="font-sans text-ui-13 text-tea-text-sec">{choosing.id === 'parcels' ? order.invoice_number : order.method}</span>
              {order.amount_usd != null && <span className="num font-display text-ui-20 text-tea-gold-lt">{sumWords(order.amount_usd)}</span>}
            </li>
          ))}
          <li className="flex items-baseline justify-between border-t border-tea-border pt-3">
            <span className="font-sans text-ui-13 text-tea-text-sec">In all</span>
            <span className="num font-display text-ui-26 font-medium text-tea-gold-lt">{sumWords(totalUsd(orders))}</span>
          </li>
        </ul>
      )}
      <div className="mt-4 flex gap-2.5">
        <Button variant="secondary" size="lg" disabled={running} onClick={() => setPicking(null)}>Not yet</Button>
        <Button size="lg" className="flex-1" loading={running} disabled={orders.length === 0} onClick={() => void goAll()}>{yesWords}</Button>
      </div>
    </div>
  );

  // ── A pile, whole ───────────────────────────────────────────────────────
  const words = (from: Pile) => pileWords(from.id, {
    orders: from.rows.filter(row => row.order && !isDone(row, moves)).map(row => row.order!), count: pileCount(from, moves), seats: from.seats, nextTable: from.nextTable,
  });
  const drawPile = (from: Pile) => {
    const Icon = ICONS[from.id];
    const count = pileCount(from, moves);
    return (
      <section data-pile={from.id} aria-label={PILE_TITLES[from.id]}>
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 pb-3">
          <h2 className="m-0 flex items-center gap-3 font-display text-ui-30 font-medium leading-none text-tea-text"><Icon size={26} className="shrink-0 text-tea-gold-lt" />{PILE_TITLES[from.id]}</h2>
          {choosing
            ? <span className="-mr-2 flex">
                <Button variant="quiet" onClick={() => setTicked(new Set(from.rows.filter(row => choosable(row, moves)).map(row => row.key)))}>All</Button>
                <Button variant="quiet" onClick={() => setTicked(new Set())}>None</Button>
              </span>
            : canChoose(from) && <Button variant="quiet" className="-mr-2" onClick={() => { setTicked(new Set()); setMissed(0); setAsking(null); setPicking('1', { drop: ['row'] }); }}>Choose several</Button>}
          <p className="m-0 mt-1 min-h-5 font-sans text-ui-13 text-tea-text-sec">
            {choosing ? `${orders.length} chosen${orders.length ? `, ${sumWords(totalUsd(orders))}` : ''}` : count > 0 ? words(from).words : 'Nothing left here.'}
          </p>
        </div>
        {missed > 0 && <p role="alert" className="m-0 pb-3 font-sans text-ui-13 text-tea-text">{missed === 1 ? 'One did not go through. It is still in the list.' : `${capital(daysWord(missed))} did not go through. They are still in the list.`}</p>}
        {choosing && wide && !three && <div className="pb-4">{review}</div>}
        {from.rows.length > 0 && <ul className="m-0 list-none border-t border-tea-border p-0">{drawRows(from)}</ul>}
        {drawLater(from)}
      </section>
    );
  };
  const drawGroup = (from: Pile) => {
    const Icon = ICONS[from.id];
    return (
      <section key={from.id} data-pile={from.id} aria-label={PILE_TITLES[from.id]} className="pt-4 first:pt-0">
        <h2 className={`${LEDGER_LABEL} m-0 flex items-center gap-2.5 pb-2`}><Icon size={18} className="shrink-0" />{PILE_TITLES[from.id]}</h2>
        {from.rows.length > 0 && <ul className="m-0 list-none border-t border-tea-border p-0">{drawRows(from)}</ul>}
        {drawLater(from)}
      </section>
    );
  };

  /** The piles themselves: a rail on a laptop, the day's lines on a phone. */
  const drawLine = (from: Pile) => {
    const Icon = ICONS[from.id];
    const count = pileCount(from, moves);
    const days = oldest(from, moves);
    const { short } = words(from);
    const on = wide && !shelf && from.id === chosen;
    const under = from.id === 'settle' || from.id === 'tables' || from.id === 'you' ? short : days > 0 ? (wide ? `oldest ${waitWords(days)}` : `${short} · oldest ${waitWords(days)}`) : short;
    return (
      <button key={from.id} type="button" onClick={() => choosePile(from.id)} aria-current={on || undefined} data-testid={`ledger-pile-${from.id}`}
        className={`grid w-full grid-cols-[24px_1fr_auto_14px] items-center gap-x-3 lg:gap-x-2 min-[1400px]:gap-x-3 border-t border-tea-border text-left first:border-t-0 hover:bg-tea-accent-sub focus-visible:outline focus-visible:outline-2 focus-visible:outline-tea-gold lg:grid-cols-[24px_1fr_auto] ${wide ? `min-h-16 px-2 py-2.5 min-[1400px]:px-3 ${on ? 'bg-tea-accent-sub outline outline-1 -outline-offset-1 outline-tea-border' : ''}` : 'min-h-16 py-3.5'}`}>
        <Icon size={22} className="text-tea-gold-lt" />
        <span className="min-w-0">
          <span className="block font-display text-ui-22 font-medium leading-tight text-tea-text">{PILE_TITLES[from.id]}</span>
          <span className={`mt-0.5 block text-tea-text-sec ${wide ? 'whitespace-nowrap font-sans text-ui-13' : 'font-body text-ui-14 italic'}`}>{wide ? under : capital(under)}</span>
        </span>
        <span className="num font-display text-ui-28 leading-none text-tea-text">{count > 0 ? count : ''}</span>
        {!wide && <CaretRight size={14} className="text-tea-text-dim" />}
      </button>
    );
  };

  const openRow = openKey ? piles.flatMap(from => from.rows.map(row => ({ from, row }))).find(({ row }) => row.key === openKey && !row.node) : undefined;
  const openLater = openKey.startsWith('later-') ? piles.flatMap(from => from.later ?? []).find(invoice => `later-${invoice.id}` === openKey) : undefined;
  const beside = choosing ? review
    : openRow ? details(openRow.from, openRow.row, true)
    : openLater ? <OpenedOrder key={openKey} invoice={openLater} label="Still to come" moves={moves} face={face} setFace={setFace(openKey)} onClose={() => open(null)} framed />
    : null;

  // ── Phone ───────────────────────────────────────────────────────────────
  if (!wide) {
    if (shelf || pile) return (
      <div data-column="needs">
        <Button variant="quiet" className="-ml-2 mb-1 mt-3" icon={<CaretLeft size={16} weight="light" />} onClick={() => choosePile(null)}>Today</Button>
        {shelf ?? drawPile(pile!)}
        {choosing && (
          <Storey label="Chosen" testId="ledger-choose-bar">
            <div className="flex h-full items-center gap-3 px-4">
              <Button variant="quiet" className="-ml-2" disabled={running} onClick={() => setPicking(null)}>Not yet</Button>
              <span className="min-w-0 flex-1 text-right font-sans text-ui-13 leading-tight text-tea-text">{orders.length} chosen{orders.length > 0 && `, ${sumWords(totalUsd(orders))}`}</span>
              <Button loading={running} disabled={orders.length === 0} onClick={() => void goAll()}>{yesWords}</Button>
            </div>
          </Storey>
        )}
      </div>
    );
    if (piles.length === 0) return aside ? <div>{aside}</div> : null;
    return (
      <div>
        <div data-column="needs">
          {piles.map(from => (!whole && pileCount(from, moves) > SHORT_PILE)
            ? <nav key={from.id} aria-label={PILE_TITLES[from.id]} className="border-t border-tea-border first:border-t-0">{drawLine(from)}</nav>
            : <div key={from.id} className="border-t border-tea-border py-4 first:border-t-0">{drawGroup(from)}</div>)}
        </div>
        {aside}
      </div>
    );
  }

  // ── Laptop ──────────────────────────────────────────────────────────────
  const showRail = !whole && piles.length > 0;
  const middle = shelf
    ? <>{!showRail && <Button variant="quiet" className="-ml-2 mb-2" icon={<CaretLeft size={16} weight="light" />} onClick={() => choosePile(null)}>Today</Button>}{shelf}</>
    : whole ? piles.map(drawGroup) : pile && drawPile(pile);
  const side = three ? beside ?? aside : aside;
  const columns = showRail
    ? three && side ? 'grid-cols-[212px_minmax(0,1fr)_300px] gap-x-6 min-[1400px]:grid-cols-[250px_minmax(0,1fr)_372px] min-[1400px]:gap-x-11' : 'grid-cols-[220px_minmax(0,1fr)] gap-x-9'
    : side ? 'grid-cols-[minmax(0,1fr)_320px] gap-x-10 min-[1400px]:grid-cols-[minmax(0,1fr)_400px] min-[1400px]:gap-x-[72px]' : 'grid-cols-1';
  return (
    <div className={`grid items-start ${columns}`}>
      {showRail && <nav aria-label="Your piles">{piles.map(drawLine)}</nav>}
      {(piles.length > 0 || shelf) && <div className="min-w-0" data-column="needs">{middle}</div>}
      {side && <aside className={`min-w-0 ${showRail && !three ? 'col-start-2 pt-8' : ''}`}>{side}</aside>}
    </div>
  );
}
