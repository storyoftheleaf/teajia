import { parseLedgerTime, relativeTime } from '../../lib/incidentWords';
import type { SendSummary } from '../types';

/** ok: done; warn: waiting on someone; gold: something to look at; quiet: nothing yet. */
export type SendTone = 'ok' | 'warn' | 'gold' | 'quiet';
/** `part` says which fact the words carry, so the index can set each in its own place. */
export interface SendState { label: string; variant: SendTone; part: 'gone' | 'pay' | 'opened' | 'looked' | 'orders' }

export const keyOf = (send: SendSummary) => `${send.kind}:${send.id}`;

export function sentDay(value: string | null, year = false): string {
  const at = parseLedgerTime(value);
  if (at === null) return '';
  return new Date(at).toLocaleDateString('en-US', year ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' });
}

/** The states of a send: opened or not, paid or not, ordered, taken down. */
export function sendStates(send: SendSummary): SendState[] {
  const states: SendState[] = [];
  if (!send.live) {
    states.push({ label: send.kind === 'invoice' ? 'Voided' : 'Link taken down', variant: 'quiet', part: 'gone' });
    return states;
  }
  if (send.kind === 'invoice') {
    if (send.payment_status === 'paid') states.push({ label: 'Paid', variant: 'ok', part: 'pay' });
    else if (send.payment_reported) states.push({ label: 'Payment reported, check it', variant: 'gold', part: 'pay' });
    else if (send.payment_status === 'partial') states.push({ label: 'Part paid', variant: 'warn', part: 'pay' });
    else states.push({ label: 'Not paid yet', variant: 'warn', part: 'pay' });
  }
  if (send.opened_times > 0) {
    states.push({ label: `Opened ${send.opened_times === 1 ? 'once' : `${send.opened_times}×`} · ${relativeTime(send.last_opened_at)}`, variant: 'ok', part: 'opened' });
  } else {
    states.push({ label: 'Not opened yet', variant: 'quiet', part: 'opened' });
  }
  if (send.teas_opened > 0) states.push({ label: `${send.teas_opened} ${send.teas_opened === 1 ? 'tea' : 'teas'} looked at`, variant: 'gold', part: 'looked' });
  if (send.kind === 'collection' && send.orders > 0) states.push({ label: `${send.orders} ${send.orders === 1 ? 'order' : 'orders'}`, variant: 'ok', part: 'orders' });
  return states;
}

/** A money state that still waits on the seller: not paid, part paid, or a payment to check. */
export const waitsOnSeller = (state: SendState) => state.part === 'pay' && state.variant !== 'ok';

/** The note on a send nobody has opened since recording began, when an older count exists. */
export function earlierViews(send: SendSummary): string | null {
  if (!send.live || send.opened_times > 0 || send.counted_before <= 0) return null;
  return `${send.counted_before} earlier ${send.counted_before === 1 ? 'view' : 'views'} before recording began, yours included`;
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

/** Whether this send can be taken away from here without touching money already moved. */
export function canRemove(send: SendSummary): boolean {
  if (!send.live) return false;
  if (send.kind === 'collection') return true;
  return send.payment_status !== 'paid' && send.payment_status !== 'partial' && !send.payment_reported && send.status !== 'Filled';
}
