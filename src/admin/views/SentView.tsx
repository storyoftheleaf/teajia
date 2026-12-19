import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api } from '../../lib/api';
import { sendsApi } from '../../lib/sendsApi';
import { useStepParam } from '../../hooks/useStepParam';
import { SendSheet } from '../components/SendSheet';
import { SendNextMove } from '../components/SendNextMove';
import { SentIndexRow } from '../components/SentIndexRow';
import { canRemove, copiesOf, keyOf, sendStates } from '../components/sendStates';
import { CAPS, NOTE, usd } from '../components/sendType';
import { useToast } from '../components/Toast';
import type { SendSummary } from '../types';
import { Button } from '../../components/shared/Button';
import { CapsTabs } from '../../components/shared/CapsTabs';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';

export { canRemove, copiesOf, sendStates };
export type { SendState, SendTone } from '../components/sendStates';

/**
 * Everything the shop has sent out, newest first: every invoice and every
 * collection link (Adrian, 2026-11-28: "the list for all the teas going out...
 * this has to not just live for me"). Each seller sees their own account's.
 *
 * The book and the sheet (Adrian, 2026-11-29, choosing among three: "Option C
 * is great"): a slim index on the left, one row a send, and the chosen send
 * written out beside it as the invoice itself reads (SendSheet), with what can
 * be done with it at its foot. On a phone the sheet opens under its row. The
 * open send is a step in the address.
 *
 * The look is the shop's: its tile, the name in the display face, notes in
 * italic, labels in small spaced capitals, figures in the numeral face,
 * hairlines. A state is words, and one that waits on the seller is upright
 * gold capitals where a settled one is an italic sentence, so they differ by
 * shape and not by colour alone.
 */
const KINDS = [
  { id: '', label: 'All' },
  { id: 'invoice', label: 'Invoices' },
  { id: 'collection', label: 'Collection links' },
] as const;

export const stillOwed = (send: SendSummary) => send.live && send.kind === 'invoice' && send.payment_status !== 'paid';

/**
 * The list as shown: removed ones only when asked, only what is still owed
 * when asked, and a buyer who says they paid at the top (they are waiting on
 * you). Otherwise newest first, as the worker sends it.
 */
export const paidInvoice = (send: SendSummary) => send.live && send.kind === 'invoice' && send.payment_status === 'paid';

export function sentList(all: SendSummary[], { showRemoved, owedOnly, paidOnly = false }: { showRemoved: boolean; owedOnly: boolean; paidOnly?: boolean }): SendSummary[] {
  const reported = (send: SendSummary) => Number(send.payment_reported && stillOwed(send));
  return (showRemoved ? all : all.filter(send => send.live))
    .filter(send => !owedOnly || stillOwed(send))
    .filter(send => !paidOnly || paidInvoice(send))
    .map((send, index) => ({ send, index }))
    .sort((a, b) => reported(b.send) - reported(a.send) || a.index - b.index)
    .map(row => row.send);
}

const SentView: React.FC = () => {
  const [kind, setKind] = useStepParam('kind');
  const [q, setQ] = useStepParam('q');
  const [shown, setShown] = useStepParam('shown');
  const [open, setOpen] = useStepParam('send');
  const [removing, setRemoving] = useStepParam('remove');
  const [owedOnly, setOwedOnly] = useStepParam('owed');
  const [paidOnly, setPaidOnly] = useStepParam('paid');
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['sends', kind, q],
    queryFn: () => sendsApi.list({ kind: kind === 'invoice' || kind === 'collection' ? kind : undefined, q: q || undefined, limit: 200 }),
    staleTime: 30_000,
  });
  const all = Array.isArray(data?.sends) ? data.sends : [];
  const showRemoved = shown === 'all';
  const sends = sentList(all, { showRemoved, owedOnly: owedOnly === '1', paidOnly: paidOnly === '1' });
  const hiddenCount = all.length - all.filter(send => send.live).length;
  const copies = React.useMemo(() => copiesOf(all), [all]);

  const live = all.filter(send => send.live);
  const openedCount = live.filter(send => send.opened_times > 0).length;
  const unpaid = live.filter(stillOwed);
  const owed = unpaid.reduce((sum, send) => sum + (send.total_usd ?? 0), 0);
  const paidCount = live.filter(paidInvoice).length;
  const totals = [
    { label: 'Sent', value: String(live.length) },
    { label: 'Opened', value: String(openedCount) },
    { label: 'Paid', value: String(paidCount) },
    { label: `Waiting on ${unpaid.length}`, value: usd(owed) },
  ];

  // Beside the list a sheet is always written out: the opened send, or the newest until one is opened.
  const beside = sends.find(send => keyOf(send) === open) ?? sends[0] ?? null;

  // Only what can still be removed: an address cannot void a paid invoice.
  const target = all.find(send => keyOf(send) === removing && canRemove(send)) ?? null;
  const remove = async () => {
    if (!target) return;
    try {
      if (target.kind === 'collection') {
        await api.collections.unpublish(target.collection_id ?? '', target.id);
        showToast(`The link for ${target.title} is taken down.`, 'success');
      } else {
        if (target.status !== 'Void') await api.rpc.cancelInvoice(target.id);
        await api.invoices.delete(target.id);
        queryClient.invalidateQueries({ queryKey: ['products'] });
        showToast(`${target.title} is deleted.`, 'success');
      }
      queryClient.invalidateQueries({ queryKey: ['sends'] });
      queryClient.invalidateQueries({ queryKey: ['send-record', target.kind, target.id] });
    } catch (err) {
      showToast(`Could not remove ${target.title}${err instanceof Error && err.message ? `: ${err.message}` : '.'}`, 'error');
    }
    setRemoving(null);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-nav md:px-6 lg:pb-16">
      <header className="flex min-w-0 flex-col gap-0.5 pb-3 pt-6 lg:flex-row lg:items-baseline lg:gap-4">
        <h1 className="font-display text-ui-26 font-normal leading-tight tracking-[0.02em] text-tea-text lg:text-ui-32">Everything sent</h1>
        <p className={`${NOTE} text-ui-13`}>Every invoice and collection link, and what each person did with it.</p>
      </header>

      {live.length > 0 && (
        <dl className="flex flex-wrap items-baseline gap-x-8 gap-y-1 border-t border-tea-border py-3">
          {totals.map(total => (
            <div key={total.label} className="flex items-baseline gap-2.5">
              <dt className={`${CAPS} text-tea-text-sec`}>{total.label}</dt>
              <dd className="num text-ui-17 font-medium tabular-nums text-tea-text">{total.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap items-center gap-x-5 border-y border-tea-border">
        <CapsTabs
          tabs={KINDS}
          active={kind === 'invoice' || kind === 'collection' ? kind : ''}
          onChange={id => setKind(id || null, { refine: true })} // history: refine
          ariaLabel="What to show"
        />
        <label className="flex min-h-tap min-w-[10rem] flex-1 items-center gap-2 sm:ml-auto sm:max-w-[250px]">
          <Search aria-hidden className="h-3.5 w-3.5 shrink-0 text-tea-text-sec" />
          <input
            type="search"
            value={q}
            onChange={event => setQ(event.target.value || null, { refine: true })} // history: refine
            placeholder="Who it went to"
            aria-label="Who it went to"
            className="w-full min-w-0 flex-1 appearance-none !border-0 bg-transparent font-body text-ui-14 text-tea-text outline-none placeholder:text-tea-text-sec focus:!shadow-none focus:!outline-none"
          />
        </label>
        {(unpaid.length > 0 || owedOnly === '1') && (
          <Button
            variant="plain"
            type="button"
            aria-pressed={owedOnly === '1'}
            onClick={() => setOwedOnly(owedOnly === '1' ? null : '1', { refine: true })} // history: refine
            className={`flex min-h-tap shrink-0 items-center ${CAPS} transition-colors hover:text-tea-text ${owedOnly === '1' ? 'text-tea-text' : 'text-tea-text-sec'}`}
          >
            Still owed ({unpaid.length})
          </Button>
        )}
        {(paidCount > 0 || paidOnly === '1') && (
          <Button
            variant="plain"
            type="button"
            aria-pressed={paidOnly === '1'}
            onClick={() => setPaidOnly(paidOnly === '1' ? null : '1', { refine: true })} // history: refine
            className={`flex min-h-tap shrink-0 items-center ${CAPS} transition-colors hover:text-tea-text ${paidOnly === '1' ? 'text-tea-text' : 'text-tea-text-sec'}`}
            data-testid="sent-paid-only"
          >
            Paid ({paidCount})
          </Button>
        )}
        {hiddenCount > 0 && (
          <Button
            variant="plain"
            type="button"
            aria-pressed={showRemoved}
            onClick={() => setShown(showRemoved ? null : 'all', { refine: true })} // history: refine
            className={`flex min-h-tap shrink-0 items-center ${CAPS} text-tea-text-sec transition-colors hover:text-tea-text`}
          >
            {showRemoved ? 'Hide removed' : `Show removed (${hiddenCount})`}
          </Button>
        )}
      </div>

      {isLoading && <p className={`${NOTE} pt-6 text-ui-13`}>Loading…</p>}
      {isError && <p className={`${NOTE} pt-6 text-ui-13`}>The list could not be read just now.</p>}
      {!isLoading && !isError && sends.length === 0 && <p className={`${NOTE} pt-6 text-ui-13`}>Nothing sent yet.</p>}

      {sends.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
          <ul className="mt-6 self-start overflow-hidden rounded-md border border-tea-border">
            {sends.map(send => {
              const key = keyOf(send);
              const isOpen = open === key;
              return (
                <SentIndexRow
                  key={key}
                  send={send}
                  isOpen={isOpen}
                  isShown={beside === send}
                  isCopy={copies.has(key)}
                  onToggle={() => setOpen(isOpen ? null : key)}
                >
                  {isOpen && (
                    <SendSheet send={send} isCopy={copies.has(key)} onRemove={() => setRemoving(key)} nextMove={stillOwed(send) ? <SendNextMove send={send} /> : undefined} className="mx-3 mb-4 mt-1 lg:hidden" />
                  )}
                </SentIndexRow>
              );
            })}
          </ul>
          {beside && (
            <div className="hidden lg:block">
              <SendSheet
                key={keyOf(beside)}
                send={beside}
                isCopy={copies.has(keyOf(beside))}
                onRemove={() => setRemoving(keyOf(beside))}
                nextMove={stillOwed(beside) ? <SendNextMove send={beside} /> : undefined}
                className="sticky top-6 mt-6"
              />
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(target)}
        title={target?.kind === 'invoice' ? `Delete ${target?.title}?` : `Take down ${target?.title}?`}
        message={target?.kind === 'invoice'
          ? `${target?.title} for ${target?.to || 'this person'} is voided and leaves this list (Show removed still finds it). Its pay link stops working and any stock it held comes back.`
          : `The link sent to ${target?.to || 'this person'} stops opening. The collection itself stays, and you can send it again.`}
        confirmText={target?.kind === 'invoice' ? 'Delete it' : 'Take it down'}
        confirmVariant="danger"
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
};

export default SentView;
