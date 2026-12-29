// A row of Your Table, opened to say more (Adrian, 2026-12-24: "I need to be
// able to click any of the things to find out more"): what it is, what its
// button does, and for an order its teas, its sum and the invoice itself.
// Beside the list on a laptop, under its row on a phone.
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { X } from '@phosphor-icons/react/dist/csr/X';
import { api, type InvoicePayment } from '../../../lib/api';
import type { AttentionItem } from '../../../lib/attentionTypes';
import { mediaUrl } from '../../../lib/mediaUrl';
import { sentInvoicePath } from '../../../lib/sentPaths';
import { actionLabel, askFor, doneWords, needsPrice, needsQuote, quotePath } from '../../../admin/components/today/todayWords';
import { ToastProvider, useToast } from '../../../admin/components/Toast';
import { Button } from '../../shared/Button';
import { MarkPaidButton } from '../../shared/MarkPaidButton';
import { WriteToBuyer } from '../../shared/WriteToBuyer';
import { localInvoice, localStanding, waitingInvoiceOf, type WaitingInvoice } from '../invoicesWaiting';
import { LEDGER_LABEL } from './ledgerParts';
import { errorWords, type OrderMoves } from './useOrderMoves';
import { capital, firstName, itemKey, orderMeaning, sumWords } from './piles';

const InvoiceInPlace = React.lazy(() => import('../InvoiceInPlace'));
const OrderRefund = React.lazy(() => import('../../../admin/components/OrderRefund').then(m => ({ default: m.OrderRefund })));
const EditOrderModal = React.lazy(() => import('../../../admin/components/EditOrderModal').then(m => ({ default: m.EditOrderModal })));

const QUIET_LINE = 'm-0 font-body text-ui-14 italic text-tea-text-sec';

interface OrderLineRow { id: string; given_name?: string | null; product_name?: string | null; custom_name?: string | null; image_url?: string | null; quantity: number; quantity_unit?: string | null; price_at_sale: number | null }

/** The one question before a move that cannot be undone, or why it did not go through. */
export function Question({ question, yes, busy, onNo, onYes }: { question: string; yes: string; busy: boolean; onNo: () => void; onYes: () => void }) {
  // Opening under the last row on a phone, it would sit behind the bar.
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div ref={box} className="flex scroll-mb-40 flex-wrap items-center justify-end gap-2 pb-3" data-testid="ledger-question">
      <span className="flex-1 basis-60 font-body text-ui-14 italic text-tea-text">{question}</span>
      <span className="flex items-center gap-2">
        <Button className="btn-words" variant="secondary" size="sm" onClick={onNo} disabled={busy}>Not yet</Button>
        <Button className="btn-words" size="sm" loading={busy} onClick={onYes}>{yes}</Button>
      </span>
    </div>
  );
}

/** The frame every opened row shares: where it sits, a close, its name and what it means. */
export function Opened({ label, title, more, onClose, children, framed }: {
  label: string; title: string; more: string; onClose: () => void; children?: React.ReactNode;
  /** Beside the list, in its own frame; else under its row, which already says the name. */
  framed: boolean;
}) {
  return (
    <article className={framed ? 'border border-tea-border bg-tea-surface px-5 pb-5 pt-3' : 'pb-4 pt-1'} data-testid="ledger-opened" aria-label={title}>
      <div className="flex min-h-tap items-center justify-between gap-3">
        <span className={LEDGER_LABEL}>{label}</span>
        <button type="button" className="btn-icon tap-target -mr-2" aria-label="Close" onClick={onClose}><X size={16} /></button>
      </div>
      {framed && <h3 className="m-0 break-words font-display text-ui-32 font-medium leading-none text-tea-text">{title}</h3>}
      <p className={`m-0 font-body text-ui-15 leading-relaxed text-tea-text-sec ${framed ? 'mt-2' : ''}`}>{more}</p>
      {children}
    </article>
  );
}

function Lines({ invoiceId }: { invoiceId: string }) {
  const lines = useQuery({ queryKey: ['invoice-row', invoiceId, 'lines'], queryFn: async () => await api.invoices.getItems(invoiceId) as OrderLineRow[], staleTime: 60_000, retry: false });
  if (lines.isError) return <p className={`${QUIET_LINE} mt-4`}>The teas on this order couldn’t load. <button type="button" className="btn-quiet btn-sm" onClick={() => void lines.refetch()}>Try again</button></p>;
  if (!Array.isArray(lines.data)) return <p className={`${QUIET_LINE} mt-4`}>Opening…</p>;
  return (
    <ul className="m-0 mt-4 list-none border-t border-tea-border p-0">
      {lines.data.map(line => {
        const grams = line.quantity_unit !== 'unit';
        const name = line.given_name || line.product_name || line.custom_name || 'Item';
        return (
          <li key={line.id} className="flex items-center gap-3 border-b border-tea-border py-2.5">
            {line.image_url
              ? <img src={mediaUrl(line.image_url)} alt="" loading="lazy" className="h-14 w-14 shrink-0 object-cover" />
              : <span className="flex h-14 w-14 shrink-0 items-center justify-center bg-tea-accent-sub font-display text-ui-20 text-tea-text-sec" aria-hidden="true">{name.charAt(0)}</span>}
            <span className="min-w-0 flex-1">
              <span className="block break-words font-body text-ui-15 leading-snug text-tea-text">{name}</span>
              <span className="mt-0.5 block font-sans text-ui-13 text-tea-text-dim">{line.quantity} {grams ? 'g' : line.quantity === 1 ? 'piece' : 'pieces'}</span>
            </span>
            <span className="num shrink-0 font-body text-ui-15 text-tea-text-sec">{line.price_at_sale ? sumWords(line.quantity * line.price_at_sale) : 'no price'}</span>
          </li>
        );
      })}
    </ul>
  );
}

function EditOrder({ row, onClose, onSaved }: { row: Record<string, unknown>; onClose: () => void; onSaved: () => void }) {
  const { showToast } = useToast();
  return <EditOrderModal isOpen invoice={row} showToast={showToast as (msg: string, type?: string) => void} onClose={onClose} onSuccess={onSaved} />;
}

const SUM_WORDS: Record<AttentionItem['kind'], string> = { claim: 'Says they sent', unsent: 'Received', refund: 'To send back', request: 'In all', unpriced: 'In all' };

export type OrderFace = 'open' | 'paper' | 'edit';

/** An order opened: who, what it means, the teas, the sum and its one next step. An invoice still to come opens the same way. */
export function OpenedOrder({ item, invoice, label, moves, face, setFace, onClose, next, framed }: {
  item?: AttentionItem;
  invoice?: WaitingInvoice;
  label: string;
  moves: OrderMoves;
  /** The order itself, its whole invoice, or the edit form over the page; a step in the address. */
  face: OrderFace;
  setFace: (face: OrderFace) => void;
  onClose: () => void;
  next?: { name: string; go: () => void } | null;
  framed: boolean;
}) {
  const navigate = useNavigate();
  const [asking, setAsking] = React.useState(false);
  const invoiceId = invoice?.id ?? item?.invoice_id ?? (item?.bali ? item.id : null);
  const row = useQuery({
    queryKey: ['invoice-row', invoiceId],
    enabled: Boolean(invoiceId) && !item?.bali && !invoice?.bali && face !== 'open',
    retry: false,
    queryFn: async () => {
      const found = (await api.invoices.list(200)).find(candidate => candidate.id === invoiceId);
      if (!found) throw new Error('That order could not be read here. Open it in Sales.');
      return found as Record<string, unknown> & { id: string; payment: InvoicePayment };
    },
  });
  const key = item ? itemKey(item) : '';
  const finished = item ? moves.done.get(key) : undefined;
  const busy = moves.busy.has(key);
  const failed = moves.failed.get(key) ?? (row.isError ? errorWords(row.error) : null);
  const title = capital(item?.person ?? invoice?.customer_name ?? invoice?.invoice_number ?? 'Order');
  const number = item?.invoice_number ?? item?.reference ?? invoice?.invoice_number ?? '';
  // A saved paper/edit address can still land here even when the row now opens in Sales.
  const bali = item?.bali ?? invoice?.bali ?? row.data?.payment?.bali;
  if (bali && invoiceId) return (
    <Opened label={[label, number].filter(Boolean).join(' · ')} title={title} onClose={onClose} framed={framed}
      more={item?.kind === 'refund' ? 'Refund due' : localStanding(localInvoice(bali), !!invoice?.claimed || item?.kind === 'claim')}>
      <Button className="mt-4" onClick={() => navigate(sentInvoicePath(invoiceId))}>Open in Sales</Button>
    </Opened>
  );
  const amount = item ? item.amount_usd : invoice?.outstanding_usd;
  const more = finished ? `${finished.words}.` : item ? orderMeaning(item) : invoiceMeaning(invoice!);
  const ask = item ? askFor(item) : null;

  const press = () => {
    if (!item) return;
    if (needsPrice(item)) setFace('edit');
    else if (needsQuote(item)) navigate(quotePath(item));
    else if (ask) setAsking(true);
    else void moves.run(item);
  };
  const paper = face === 'paper' && row.data?.payment ? waitingInvoiceOf(row.data) : null;

  return (
    <Opened label={[label, number].filter(Boolean).join(' · ')} title={title} more={more} onClose={onClose} framed={framed}>
      {face === 'paper'
        ? (
          <div className="mt-3 border-t border-tea-border pt-3">
            {paper
              ? (
                <React.Suspense fallback={<p className={QUIET_LINE}>Opening…</p>}>
                  <InvoiceInPlace invoice={paper} onChanged={moves.settle} onClose={() => setFace('open')} onGo={path => navigate(path)} onEdit={() => setFace('edit')} />
                </React.Suspense>
              )
              : !failed && <p className={QUIET_LINE}>Opening…</p>}
          </div>
        )
        : (
          <>
            {invoiceId ? <Lines invoiceId={invoiceId} /> : (item?.teas ?? []).length > 0 && (
              <ul className="m-0 mt-4 list-none border-t border-tea-border p-0">
                {(item?.teas ?? []).map((tea, index) => <li key={`${tea}-${index}`} className="border-b border-tea-border py-2.5 font-body text-ui-15 text-tea-text">{tea}</li>)}
              </ul>
            )}
            {item?.message && <p className="m-0 mt-3 whitespace-pre-line break-words font-body text-ui-15 italic leading-relaxed text-tea-text">“{item.message}”</p>}
            {amount != null && (
              <p className="m-0 flex items-baseline justify-between gap-3 pt-3">
                <span className="font-sans text-ui-13 text-tea-text-sec">{item ? SUM_WORDS[item.kind] : 'Still to come'}</span>
                <span className="num font-display text-ui-26 font-medium text-tea-gold-lt">{sumWords(amount)}</span>
              </p>
            )}
            {item?.kind === 'refund' && !finished && (
              <div className="mt-3">
                <React.Suspense fallback={null}>
                  <OrderRefund invoiceId={item.invoice_id ?? item.id} due={Number(item.amount_usd || 0)} refunded={Number(item.refunded_usd || 0)}
                    onChanged={() => { moves.markDone(item, doneWords(item)); moves.settle(); }} />
                </React.Suspense>
              </div>
            )}
            {item && item.kind !== 'refund' && !finished && (asking && ask
              ? <div className="mt-4"><Question question={ask.question} yes={ask.yes} busy={busy} onNo={() => setAsking(false)} onYes={() => void moves.run(item).then(() => setAsking(false))} /></div>
              : <Button size="lg" fullWidth className="mt-4" loading={busy} onClick={press}>{actionLabel(item)}</Button>)}
            {invoice && <div className="mt-4"><MarkPaidButton invoiceId={invoice.id} variant="primary" onPaid={moves.settle} /></div>}
          </>
        )}
      {failed && <p role="alert" className="m-0 mt-3 font-sans text-ui-13 text-tea-text">{failed}</p>}
      {face !== 'paper' && (
        <div className="-mx-2 mt-2 flex flex-wrap items-center">
          <WriteToBuyer name={firstName(title)} whatsapp={item?.whatsapp ?? invoice?.customer_whatsapp} email={item?.email ?? invoice?.buyer_email} orderRef={number} />
          {invoiceId && <Button variant="quiet" onClick={() => setFace('paper')}>The invoice</Button>}
          {invoice && !invoice.part_paid && <Button variant="quiet" onClick={() => navigate(sentInvoicePath(invoice.id, 'delete'))}>Delete</Button>}
          {item?.kind === 'request' && !finished && (
            <Button variant="quiet" onClick={() => { void api.inquiries.updateStatus(item.id, 'closed').then(() => { moves.markDone(item, 'Closed'); moves.settle(); }).catch(failure => moves.fail(item, failure)); }}>Close request</Button>
          )}
          {next && <Button variant="quiet" onClick={next.go}>Next, {next.name}</Button>}
        </div>
      )}
      {face === 'edit' && row.data && (
        <React.Suspense fallback={null}>
          <ToastProvider>
            <EditOrder row={row.data} onClose={() => setFace('open')} onSaved={() => { if (item && needsPrice(item)) moves.markDone(item, doneWords(item)); moves.settle(); }} />
          </ToastProvider>
        </React.Suspense>
      )}
    </Opened>
  );
}

function invoiceMeaning(invoice: WaitingInvoice): string {
  const who = firstName(invoice.customer_name || 'They');
  if (invoice.claimed) return `${who} says this has been sent. Mark paid once you see it in your account.`;
  if (invoice.draft) return 'This is still a draft, so nothing is owed on it yet.';
  return `${who} has not said this is paid yet. Mark paid settles all of it, and the order moves to Parcels.`;
}

/** Anything that is not an order, opened: what it is, its buttons, and the page it lives on. */
export function OpenedAsk({ label, title, more, go, onClose, framed, children }: {
  label: string; title: string; more: string; go?: { label: string; to: string } | null; onClose: () => void; framed: boolean; children?: React.ReactNode;
}) {
  return (
    <Opened label={label} title={title} more={more} onClose={onClose} framed={framed}>
      {(children || go) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {children}
          {go && <Link to={go.to} className={`btn-quiet ${children ? '' : '-ml-2'}`}>{go.label}</Link>}
        </div>
      )}
    </Opened>
  );
}
