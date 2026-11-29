import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check, ChevronDown, Copy, ExternalLink, Leaf, MessageCircle, Pencil, Receipt, Search, Trash2,
} from 'lucide-react';
import { api } from '../../lib/api';
import { buildWhatsAppUrl } from '../../lib/whatsapp';
import { payLinkWhatsAppHref } from '../components/OrderPayLink';
import { sendsApi } from '../../lib/sendsApi';
import { parseLedgerTime, relativeTime } from '../../lib/incidentWords';
import { useStepParam } from '../../hooks/useStepParam';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { SendRecordPanel } from '../components/SendRecordPanel';
import { SendNextMove } from '../components/SendNextMove';
import { useToast } from '../components/Toast';
import { Button } from '../../components/shared/Button';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import type { SendSummary } from '../types';

/**
 * Everything the shop has sent out, newest first: every invoice and every
 * collection link (Adrian, 2026-11-28: "the list for all the teas going out...
 * this has to not just live for me"). Each seller sees their own account's.
 *
 * Each send is a card that says at a glance whether it was opened and paid,
 * and carries what can be done with it: copy the link to forward, open it,
 * edit it, or take a copy or an unneeded one away. A card opens the full
 * record (SendRecordPanel) as a step in the address.
 *
 * The look is the shop's and the invoice's (Adrian, 2026-11-29: "it needs to
 * feel like it was built by the same designer"): the name in the display face
 * and the kind in small capitals as on a shop row, figures in the numeral
 * face, hairlines, and a state said in words behind a small dot, never a
 * coloured pill. The dot still tells states apart ("the one color thing does
 * not actually work"): see STATE_DOT.
 */
const KINDS = [
  { id: '', label: 'All' },
  { id: 'invoice', label: 'Invoices' },
  { id: 'collection', label: 'Collection links' },
] as const;

function day(value: string | null): string {
  const at = parseLedgerTime(value);
  return at === null ? '' : new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const usd = (n: number) => `$${n.toFixed(2)}`;
const keyOf = (send: SendSummary) => `${send.kind}:${send.id}`;

/** ok: done; warn: waiting on someone; gold: something to look at; quiet: nothing yet. */
export type SendTone = 'ok' | 'warn' | 'gold' | 'quiet';
export interface SendState { label: string; variant: SendTone }

/** The marks on a card: opened or not, paid or not, ordered, taken down. */
export function sendStates(send: SendSummary): SendState[] {
  const states: SendState[] = [];
  if (!send.live) {
    states.push({ label: send.kind === 'invoice' ? 'Voided' : 'Link taken down', variant: 'quiet' });
    return states;
  }
  if (send.kind === 'invoice') {
    if (send.payment_status === 'paid') states.push({ label: 'Paid', variant: 'ok' });
    else if (send.payment_reported) states.push({ label: 'Payment reported, check it', variant: 'gold' });
    else if (send.payment_status === 'partial') states.push({ label: 'Part paid', variant: 'warn' });
    else states.push({ label: 'Not paid yet', variant: 'warn' });
  }
  if (send.opened_times > 0) {
    states.push({ label: `Opened ${send.opened_times === 1 ? 'once' : `${send.opened_times}×`} · ${relativeTime(send.last_opened_at)}`, variant: 'ok' });
  } else {
    states.push({ label: 'Not opened yet', variant: 'quiet' });
  }
  if (send.teas_opened > 0) states.push({ label: `${send.teas_opened} ${send.teas_opened === 1 ? 'tea' : 'teas'} looked at`, variant: 'gold' });
  if (send.kind === 'collection' && send.orders > 0) states.push({ label: `${send.orders} ${send.orders === 1 ? 'order' : 'orders'}`, variant: 'ok' });
  return states;
}

/**
 * Sends that look like copies of a newer one: the same kind, title, person and
 * number of teas. The newest stays plain; the older ones are marked, so a
 * doubled send is easy to take away.
 */
export function copiesOf(sends: SendSummary[]): Set<string> {
  const seen = new Set<string>();
  const copies = new Set<string>();
  // sends arrive newest first
  for (const send of sends) {
    if (!send.live) continue;
    const key = [send.kind, send.title.trim().toLowerCase(), (send.to ?? '').trim().toLowerCase(), send.teas].join('|');
    if (seen.has(key)) copies.add(keyOf(send));
    else seen.add(key);
  }
  return copies;
}

export const stillOwed = (send: SendSummary) => send.live && send.kind === 'invoice' && send.payment_status !== 'paid';

/**
 * The list as shown: removed ones only when asked, only what is still owed
 * when asked, and a buyer who says they paid at the top (they are waiting on
 * you). Otherwise newest first, as the worker sends it.
 */
export function sentList(all: SendSummary[], { showRemoved, owedOnly }: { showRemoved: boolean; owedOnly: boolean }): SendSummary[] {
  const reported = (send: SendSummary) => Number(send.payment_reported && stillOwed(send));
  return (showRemoved ? all : all.filter(send => send.live))
    .filter(send => !owedOnly || stillOwed(send))
    .map((send, index) => ({ send, index }))
    .sort((a, b) => reported(b.send) - reported(a.send) || a.index - b.index)
    .map(row => row.send);
}

/** Whether this send can be taken away from here without touching money already moved. */
export function canRemove(send: SendSummary): boolean {
  if (!send.live) return false;
  if (send.kind === 'collection') return true;
  return send.payment_status !== 'paid' && send.payment_status !== 'partial' && !send.payment_reported && send.status !== 'Filled';
}

/**
 * The dot in front of a state's words. Filled means something happened, an
 * open ring means it has not yet; gold means it wants the seller, the text
 * colour means it is settled.
 */
const STATE_DOT: Record<SendTone, string> = {
  ok: 'bg-tea-text/70',
  gold: 'bg-tea-gold',
  warn: 'ring-1 ring-inset ring-tea-gold',
  quiet: 'ring-1 ring-inset ring-tea-text-sec/70',
};

const StateMark: React.FC<{ state: SendState }> = ({ state }) => (
  <span className={`inline-flex items-center gap-2 ${state.variant === 'quiet' ? 'text-tea-text-sec' : 'text-tea-text'}`}>
    <span aria-hidden className={`h-2 w-2 flex-shrink-0 rounded-full ${STATE_DOT[state.variant]}`} />
    {state.label}
  </span>
);

const Tile: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="bg-tea-surface px-4 py-3 min-w-0">
    <span className="label-caps block truncate">{label}</span>
    <span className="num block text-ui-20 leading-tight text-tea-text mt-1">{value}</span>
  </div>
);

const SendCard: React.FC<{
  send: SendSummary;
  isOpen: boolean;
  isCopy: boolean;
  onToggle: () => void;
  onRemove: () => void;
}> = ({ send, isOpen, isCopy, onToggle, onRemove }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const shareFor = async (): Promise<{ url: string | null; whatsapp: string | null }> => {
    if (send.link) return { url: send.link, whatsapp: null };
    const share = await api.invoices.mintPayLink(send.id);
    return { url: share?.url ?? null, whatsapp: share?.customer_whatsapp ?? null };
  };
  const linkFor = async () => (await shareFor()).url;
  const copyLink = async () => {
    try {
      const url = await linkFor();
      if (!url) throw new Error('This one has no link to send');
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showToast(`Link for ${send.title} copied.`, 'success');
    } catch (err) {
      showToast(err instanceof Error && err.message ? err.message : 'The link could not be copied.', 'error');
    }
  };
  const openLink = async () => {
    // Open the tab first so a pop-up blocker allows it, then point it at the link.
    const tab = window.open('', '_blank');
    try {
      const url = await linkFor();
      if (!url) throw new Error('This one has no link to open');
      if (tab) tab.location.href = url; else window.location.href = url;
    } catch (err) {
      tab?.close();
      showToast(err instanceof Error && err.message ? err.message : 'The link could not be opened.', 'error');
    }
  };
  const whatsApp = async () => {
    const tab = window.open('', '_blank');
    try {
      const { url, whatsapp } = await shareFor();
      if (!url) throw new Error('This one has no link to send');
      const href = send.kind === 'invoice'
        ? payLinkWhatsAppHref(url, send.title, whatsapp)
        : buildWhatsAppUrl(whatsapp ?? '', url);
      if (tab) tab.location.href = href; else window.location.href = href;
    } catch (err) {
      tab?.close();
      showToast(err instanceof Error && err.message ? err.message : 'WhatsApp could not be opened.', 'error');
    }
  };
  const edit = () => navigate(send.kind === 'invoice'
    ? `/admin/activity?tab=orders&edit=${encodeURIComponent(send.id)}`
    : `/admin/collections/${encodeURIComponent(send.collection_id ?? '')}`);

  const isInvoice = send.kind === 'invoice';
  const states = sendStates(send);
  const earlier = send.opened_times === 0 && send.counted_before > 0;
  return (
    <li
      data-testid="sent-card"
      className={`rounded-xl border border-tea-border bg-tea-surface ${send.live ? '' : 'opacity-60'}`}
    >
      <Button
        variant="plain"
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full rounded-xl text-left px-4 md:px-5 py-4 flex items-start gap-3 md:gap-4 transition-colors hover:bg-tea-text/5 focus:outline-none focus-visible:ring-1 focus-visible:ring-tea-gold/30"
      >
        <span className="mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-md border border-tea-border bg-tea-bg text-tea-text-sec">
          {isInvoice ? <Receipt size={18} strokeWidth={1.5} aria-hidden /> : <Leaf size={18} strokeWidth={1.5} aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="min-w-0 font-display text-ui-20 font-medium leading-tight text-tea-text">{send.to || 'Open link'}</span>
            {send.total_usd != null && <span className="num text-ui-17 text-tea-text">{usd(send.total_usd)}</span>}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 font-sans text-ui-12 tracking-[0.02em] text-tea-text-sec">
            <span className="uppercase">{isInvoice ? 'Invoice' : 'Collection link'}</span>
            <span aria-hidden>·</span>
            <span>{send.title}</span>
            <span aria-hidden>·</span>
            <span>{send.teas} {send.teas === 1 ? 'tea' : 'teas'}</span>
            <span aria-hidden>·</span>
            <span>{day(send.sent_at)}</span>
          </span>
          <span className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-ui-13">
            {states.map(state => <StateMark key={state.label} state={state} />)}
            {isCopy && (
              <span className="inline-flex items-center gap-2 text-tea-text">
                <Copy size={12} aria-hidden className="text-tea-gold" /> Looks like a copy
              </span>
            )}
          </span>
          {earlier && (
            <span className="mt-1 block text-ui-12 text-tea-text-sec">
              {send.counted_before} earlier {send.counted_before === 1 ? 'view' : 'views'} before recording began, yours included
            </span>
          )}
        </span>
        <ChevronDown size={16} aria-hidden className={`mt-1.5 flex-shrink-0 text-tea-text-sec transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </Button>

      <SendNextMove send={send} />

      {send.live && (
        <div className="flex flex-wrap items-center gap-1 border-t border-tea-border px-2 md:px-3 py-1.5">
          <Button variant="quiet" size="sm" type="button" onClick={copyLink} icon={copied ? <Check size={15} /> : <Copy size={15} />}>
            {copied ? 'Copied' : 'Copy link'}
          </Button>
          <Button variant="quiet" size="sm" type="button" onClick={whatsApp} icon={<MessageCircle size={15} />}>WhatsApp</Button>
          <Button variant="quiet" size="sm" type="button" onClick={openLink} icon={<ExternalLink size={15} />}>Open</Button>
          <Button variant="quiet" size="sm" type="button" onClick={edit} icon={<Pencil size={15} />}>Edit</Button>
          {canRemove(send) && (
            <Button variant="quiet" size="sm" type="button" onClick={onRemove} icon={<Trash2 size={15} />} className="ml-auto">
              Remove
            </Button>
          )}
        </div>
      )}

      {isOpen && <SendRecordPanel kind={send.kind} id={send.id} className="mx-4 md:mx-5 mb-4 md:mb-5" />}
    </li>
  );
};

const SentView: React.FC = () => {
  const [kind, setKind] = useStepParam('kind');
  const [q, setQ] = useStepParam('q');
  const [shown, setShown] = useStepParam('shown');
  const [open, setOpen] = useStepParam('send');
  const [removing, setRemoving] = useStepParam('remove');
  const [owedOnly, setOwedOnly] = useStepParam('owed');
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['sends', kind, q],
    queryFn: () => sendsApi.list({ kind: kind === 'invoice' || kind === 'collection' ? kind : undefined, q: q || undefined, limit: 200 }),
    staleTime: 30_000,
  });
  const all = Array.isArray(data?.sends) ? data.sends : [];
  const showRemoved = shown === 'all';
  const sends = sentList(all, { showRemoved, owedOnly: owedOnly === '1' });
  const hiddenCount = all.length - all.filter(send => send.live).length;
  const copies = React.useMemo(() => copiesOf(all), [all]);

  const live = all.filter(send => send.live);
  const openedCount = live.filter(send => send.opened_times > 0).length;
  const unpaid = live.filter(stillOwed);
  const owed = unpaid.reduce((sum, send) => sum + (send.total_usd ?? 0), 0);
  const paidCount = live.filter(send => send.kind === 'invoice' && send.payment_status === 'paid').length;

  const target = all.find(send => keyOf(send) === removing) ?? null;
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
        showToast(`${target.title} is voided and off the list.`, 'success');
      }
      queryClient.invalidateQueries({ queryKey: ['sends'] });
      queryClient.invalidateQueries({ queryKey: ['send-record', target.kind, target.id] });
    } catch (err) {
      showToast(`Could not remove ${target.title}${err instanceof Error && err.message ? `: ${err.message}` : '.'}`, 'error');
    }
    setRemoving(null);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8 space-y-6 pb-nav">
      <header className="space-y-1">
        <h1 className={T.h1}>Everything sent</h1>
        <p className={`${T.bodyLight} text-tea-text-sec`}>Every invoice and collection link, and what each person did with it.</p>
      </header>

      {live.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px overflow-hidden rounded-xl border border-tea-border bg-tea-border">
          <Tile label="Sent" value={String(live.length)} />
          <Tile label="Opened" value={String(openedCount)} />
          <Tile label="Paid" value={String(paidCount)} />
          <Tile label={`Waiting on ${unpaid.length}`} value={usd(owed)} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="mode-switch" role="group" aria-label="What to show">
          {KINDS.map(k => (
            <Button
              variant="quiet"
              size="sm"
              key={k.id}
              type="button"
              aria-pressed={kind === k.id}
              onClick={() => setKind(k.id || null, { refine: true })} // history: refine
            >
              {k.label}
            </Button>
          ))}
        </div>
        <label className="relative flex-1 min-w-[12rem]">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tea-text-sec" />
          <input
            type="search"
            value={q}
            onChange={event => setQ(event.target.value || null, { refine: true })} // history: refine
            placeholder="Who it went to"
            aria-label="Who it went to"
            className="min-h-tap w-full rounded-md border border-tea-border bg-tea-surface pl-9 pr-3 text-ui-13 text-tea-text placeholder:text-tea-text-sec focus:border-tea-gold focus:outline-none transition-colors"
          />
        </label>
        {unpaid.length > 0 && (
          <Button
            variant="chip"
            type="button"
            aria-pressed={owedOnly === '1'}
            data-testid="sent-still-owed"
            onClick={() => setOwedOnly(owedOnly === '1' ? null : '1', { refine: true })} // history: refine
          >
            Still owed ({unpaid.length})
          </Button>
        )}
        {hiddenCount > 0 && (
          <Button
            variant="chip"
            type="button"
            aria-pressed={showRemoved}
            onClick={() => setShown(showRemoved ? null : 'all', { refine: true })} // history: refine
          >
            {showRemoved ? 'Hide removed' : `Show removed (${hiddenCount})`}
          </Button>
        )}
      </div>

      {isLoading && <p className="text-ui-13 text-tea-text-sec">Loading…</p>}
      {isError && <p className="text-ui-13 text-tea-text-sec">The list could not be read just now.</p>}
      {!isLoading && !isError && sends.length === 0 && <p className="text-ui-13 text-tea-text-sec">Nothing sent yet.</p>}

      <ul className="space-y-3">
        {sends.map(send => {
          const key = keyOf(send);
          return (
            <SendCard
              key={key}
              send={send}
              isOpen={open === key}
              isCopy={copies.has(key)}
              onToggle={() => setOpen(open === key ? null : key)}
              onRemove={() => setRemoving(key)}
            />
          );
        })}
      </ul>

      <ConfirmDialog
        isOpen={Boolean(target)}
        title={target?.kind === 'invoice' ? `Void ${target?.title}?` : `Take down ${target?.title}?`}
        message={target?.kind === 'invoice'
          ? `${target?.title} for ${target?.to || 'this person'} is voided and leaves this list. Its pay link stops working and any stock it held comes back.`
          : `The link sent to ${target?.to || 'this person'} stops opening. The collection itself stays, and you can send it again.`}
        confirmText={target?.kind === 'invoice' ? 'Void it' : 'Take it down'}
        confirmVariant="danger"
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
};

export default SentView;
