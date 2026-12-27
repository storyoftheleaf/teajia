import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from '@phosphor-icons/react/dist/csr/Check';
import { api, type InvoicePaymentRecord } from '../../lib/api';
import { formatRupiah } from '../../lib/baliOrder';
import { sendsApi } from '../../lib/sendsApi';
import { relativeTime } from '../../lib/incidentWords';
import { useAppStore } from '../../lib/store';
import { useStepParam } from '../../hooks/useStepParam';
import { Button } from '../shared/Button';
import { MarkPaidButton } from '../shared/MarkPaidButton';
import { SENT_PAID_PATH, SENT_PATH, sentInvoicePath } from '../../lib/sentPaths';
import { formatUsd } from '../shared/paymentClaimDomain';
import {
  localInvoice, openedNote, owedAmount, owedTotal, sentNote, standingNote, waitingInvoicePath,
  type InvoiceOpens, type InvoicesTable, type WaitingInvoice,
} from './invoicesWaiting';

const InvoiceInPlace = React.lazy(() => import('./InvoiceInPlace'));

/** How many waiting invoices the table lists before handing over to Sales. */
const SHOWN = 6;

const EYEBROW = 'font-sans text-ui-11 text-tea-text-dim uppercase tracking-[0.18em]';

/** The one report a row can settle by itself; two or more open the invoice instead. */
function soleClaim(rows: InvoicePaymentRecord[] | undefined): InvoicePaymentRecord | null {
  const claims = (rows ?? []).filter(row => row.status === 'claimed');
  return claims.length === 1 ? claims[0] : null;
}

/** What the buyer said they sent, in one line. */
export function claimLine(claim: InvoicePaymentRecord | null): string {
  if (!claim) return 'says they have paid';
  return [
    `says they sent ${formatUsd(claim.amount_usd)}`,
    claim.method_label ? `by ${claim.method_label}` : '',
    claim.reference ? `ref ${claim.reference}` : '',
  ].filter(Boolean).join(' · ');
}

/** The sum at the head of the section, in words. */
export function owedWords(waiting: WaitingInvoice[]): { amount: string | null; line: string } {
  const owed = owedTotal(waiting);
  if (owed.invoices === 0) return { amount: null, line: 'Nothing owed.' };
  const across = owed.invoices === 1 ? 'still to come, on one invoice' : `still to come, across ${owed.invoices} invoices`;
  const said = owed.claimed === 0 ? '' : owed.claimed === 1 ? '. One says it is paid' : `. ${owed.claimed} say they are paid`;
  return { amount: owedAmount(owed, formatUsd), line: `${across}${said}.` };
}

export interface InvoicesSectionViewProps {
  table: InvoicesTable;
  /** What each sent link did, by invoice id. Missing while unread. */
  opens?: Map<string, InvoiceOpens>;
  /** The single waiting report on an invoice, by invoice id, once read. */
  claims?: Map<string, InvoicePaymentRecord>;
  openId?: string;
  /** The invoice whose "has it arrived?" question is showing. */
  askingId?: string | null;
  busyId?: string | null;
  error?: { id: string; message: string } | null;
  /** False where a row cannot open in place (the overlay): it goes to Sales. */
  inPlace?: boolean;
  now?: number;
  onToggle: (invoice: WaitingInvoice) => void;
  onAsk: (id: string | null) => void;
  onConfirm: (invoice: WaitingInvoice, claim: InvoicePaymentRecord) => void;
  onGo: (path: string) => void;
  /** After Mark paid on a row: the reads that hold the row refresh. */
  onPaid?: (invoice: WaitingInvoice) => void;
  renderOpen?: (invoice: WaitingInvoice) => React.ReactNode;
}

/**
 * Invoices in Your Table: what is still to come, who says they have paid, and
 * whether each sent link was opened. A report is settled on its row in two
 * taps; a row opens in place to record a payment, share the pay link or see
 * what happened to it. Nothing here sends anything by itself.
 */
export const InvoicesSectionView: React.FC<InvoicesSectionViewProps> = ({
  table, opens, claims, openId = '', askingId = null, busyId = null, error = null,
  inPlace = true, now, onToggle, onAsk, onConfirm, onGo, onPaid, renderOpen,
}) => {
  const { waiting, received } = table;
  const head = owedWords(waiting);
  const shown = waiting.slice(0, SHOWN);
  return (
    <section className="mb-10" aria-label="Invoices" data-testid="table-invoices">
      <div className={`${EYEBROW} mb-2`}>Invoices</div>
      <p className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        {head.amount && <span className="num font-display text-ui-28 leading-none text-tea-text" data-testid="table-invoices-owed">{head.amount}</span>}
        <span className="font-body text-ui-13 italic text-tea-text-sec">{head.line}</span>
      </p>

      {shown.length > 0 && (
        <ul className="border-t border-tea-border divide-y divide-tea-border">
          {shown.map(invoice => {
            const bali = invoice.bali && localInvoice(invoice.bali, invoice.payment);
            const open = !bali && inPlace && openId === invoice.id;
            const claim = claims?.get(invoice.id) ?? null;
            const asking = askingId === invoice.id && !!claim;
            const facts = [
              invoice.invoice_number,
              sentNote(invoice.created_at, now),
              standingNote(invoice),
              bali ? 'Open in Sales' : invoice.draft ? '' : openedNote(opens?.get(invoice.id), now),
            ].filter(Boolean).join(' · ');
            return (
              <li key={invoice.id} data-testid={`table-invoice-${invoice.id}`} className="animate-in fade-in duration-300">
                <button
                  type="button"
                  onClick={() => bali ? onGo(sentInvoicePath(invoice.id)) : onToggle(invoice)}
                  aria-expanded={inPlace && !bali ? open : undefined}
                  className="flex w-full min-h-tap items-start gap-3 px-1 py-3 text-left hover:bg-tea-accent-sub transition-colors"
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${invoice.claimed ? 'bg-tea-gold' : 'bg-tea-text-sec'}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-display text-ui-17 leading-snug text-tea-text">{invoice.customer_name || invoice.invoice_number || 'Invoice'}</span>
                      <span className="num shrink-0 text-ui-15 text-tea-text">{bali ? formatRupiah(bali.total_idr ?? bali.subtotal_idr) : formatUsd(invoice.outstanding_usd)}</span>
                    </span>
                    <span className="mt-0.5 block text-ui-12 leading-snug text-tea-text-sec">{facts}</span>
                    {invoice.claimed && !bali && <span className="mt-0.5 block break-words text-ui-12 leading-snug text-tea-gold">{claimLine(claim)}</span>}
                  </span>
                </button>

                {!bali && invoice.claimed && inPlace && !open && (
                  <div className="flex flex-wrap items-center gap-2 pb-3 pl-5">
                    {asking && claim ? (
                      <>
                        <span className="mr-auto text-ui-13 text-tea-text">Has {formatUsd(claim.amount_usd)} arrived?</span>
                        <Button variant="quiet" onClick={() => onAsk(null)} disabled={busyId === invoice.id}>Not yet</Button>
                        <Button onClick={() => onConfirm(invoice, claim)} loading={busyId === invoice.id} data-testid="table-invoice-received">Yes, received</Button>
                      </>
                    ) : (
                      /* Left, while "Yes, received" sits right: a double tap cannot reach the yes. */
                      <Button variant="secondary" onClick={() => (claim ? onAsk(invoice.id) : onToggle(invoice))} data-testid="table-invoice-confirm">Confirm received</Button>
                    )}
                    {error?.id === invoice.id && <p role="alert" className="basis-full text-ui-12 text-tea-text-sec">{error.message}</p>}
                  </div>
                )}

                {!bali && !invoice.claimed && !open && (
                  <div className="flex flex-wrap items-center justify-end gap-2 pb-3 pl-5">
                    {!invoice.part_paid && (
                      <Button variant="quiet" size="sm" onClick={() => onGo(sentInvoicePath(invoice.id, 'delete'))} data-testid="table-invoice-delete">Delete</Button>
                    )}
                    <MarkPaidButton invoiceId={invoice.id} variant="quiet" onPaid={() => onPaid?.(invoice)} />
                  </div>
                )}

                {open && renderOpen?.(invoice)}
              </li>
            );
          })}
        </ul>
      )}

      {received.length > 0 && (
        <ul className="border-t border-tea-border" aria-label="Received" data-testid="table-invoices-received">
          {received.map(invoice => (
            <li key={invoice.id} className="animate-in fade-in duration-700">
              <button
                type="button"
                onClick={() => onGo(invoice.bali ? sentInvoicePath(invoice.id) : waitingInvoicePath(invoice.id))}
                className="flex w-full min-h-tap items-center gap-2.5 px-1 py-2 text-left text-ui-13 text-tea-text-sec hover:bg-tea-accent-sub hover:text-tea-text transition-colors"
                style={{ WebkitTapHighlightColor: 'transparent' }}
              >
                <Check size={13} weight="bold" className="-ml-0.5 shrink-0 text-tea-gold" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{invoice.customer_name || invoice.invoice_number} · received {relativeTime(invoice.paid_at, now)}</span>
                <span className="num shrink-0">{invoice.bali ? formatRupiah(invoice.bali.paid_idr) : formatUsd(invoice.paid_usd)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={() => onGo(SENT_PAID_PATH)}
        className="flex w-full min-h-tap items-center border-t border-tea-border px-1 text-left font-display text-ui-15 text-tea-text hover:bg-tea-accent-sub transition-colors"
        style={{ WebkitTapHighlightColor: 'transparent' }}
        data-testid="table-invoices-paid"
      >
        Paid invoices
      </button>
      <button
        type="button"
        onClick={() => onGo(SENT_PATH)}
        className="flex w-full min-h-tap items-center border-y border-tea-border px-1 text-left font-display text-ui-15 text-tea-text hover:bg-tea-accent-sub transition-colors"
        style={{ WebkitTapHighlightColor: 'transparent' }}
        data-testid="table-invoices-all"
      >
        {waiting.length > SHOWN ? `All invoices, ${waiting.length} waiting` : 'All invoices'}
      </button>
    </section>
  );
};

/**
 * The section with its reads and writes. `inPlace` is the page (`/account`),
 * where an open invoice is a step in the address (`?invoice=<id>`); over
 * another page a row goes to Sales as before.
 */
export const InvoicesSection: React.FC<{ table: InvoicesTable; inPlace: boolean; onLeave: () => void }> = ({ table, inPlace, onLeave }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accountId = useAppStore(state => state.activeAccountId);
  const [openParam, setOpenParam] = useStepParam('invoice');
  const openId = inPlace ? openParam : '';
  const [askingId, setAskingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<{ id: string; message: string } | null>(null);
  const shown = table.waiting.slice(0, SHOWN);

  const opensQuery = useQuery({
    queryKey: ['panel-invoice-opens', accountId],
    enabled: shown.length > 0,
    staleTime: 1000 * 60 * 2,
    queryFn: async () => new Map<string, InvoiceOpens>((await sendsApi.list({ kind: 'invoice', limit: 200 })).sends.map(send => [send.id, send])),
  });

  // The same read, under the same key, as the payments part that opens in place.
  const claimed = inPlace ? shown.filter(invoice => !invoice.bali && invoice.claimed) : [];
  const claimQueries = useQueries({
    queries: claimed.map(invoice => ({
      queryKey: ['invoice-payments', invoice.id],
      queryFn: () => api.invoices.getPayments(invoice.id),
      staleTime: 30_000,
      retry: false,
    })),
  });
  const claims = new Map<string, InvoicePaymentRecord>();
  claimed.forEach((invoice, index) => {
    const claim = soleClaim(claimQueries[index]?.data);
    if (claim) claims.set(invoice.id, claim);
  });

  const settle = (invoiceId: string) => {
    for (const key of [['panel-invoice-counts'], ['panel-attention'], ['invoice-payments', invoiceId], ['send-record', 'invoice', invoiceId], ['orders'], ['invoices-pending-summary'], ['invoices-claims-summary']]) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
  };

  const confirm = useMutation({
    mutationFn: ({ claim }: { invoice: WaitingInvoice; claim: InvoicePaymentRecord }) => api.invoicePayments.confirm(claim.id),
    onMutate: () => setError(null),
    onSuccess: (_result, { invoice }) => { setAskingId(null); settle(invoice.id); },
    onError: (failure: unknown, { invoice }) => setError({
      id: invoice.id,
      message: failure instanceof Error && failure.message ? failure.message : 'That could not be confirmed. Try again.',
    }),
  });

  const go = (path: string) => { onLeave(); navigate(path); };

  return (
    <InvoicesSectionView
      table={table}
      opens={opensQuery.data}
      claims={claims}
      openId={openId}
      askingId={askingId}
      busyId={confirm.isPending ? confirm.variables?.invoice.id ?? null : null}
      error={error}
      inPlace={inPlace}
      onToggle={invoice => {
        if (!inPlace) { go(waitingInvoicePath(invoice.id)); return; }
        setAskingId(null);
        setOpenParam(openId === invoice.id ? null : invoice.id);
      }}
      onAsk={setAskingId}
      onConfirm={(invoice, claim) => confirm.mutate({ invoice, claim })}
      onGo={go}
      onPaid={invoice => settle(invoice.id)}
      renderOpen={invoice => (
        <React.Suspense fallback={<p className="pb-4 pl-5 text-ui-12 text-tea-text-sec">Opening…</p>}>
          <InvoiceInPlace invoice={invoice} onChanged={() => settle(invoice.id)} onClose={() => setOpenParam(null)} onGo={go} />
        </React.Suspense>
      )}
    />
  );
};
