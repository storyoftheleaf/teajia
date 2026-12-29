// Your Table's piles (Adrian chose "One pile at a time", 2026-12-24): what
// waits on the person, sorted into a few kinds of work, each worked through on
// its own. Pure, so the sorting and its words are tested without the page.
// Every name here is a PLACEHOLDER until Adrian names them.
import type { AttentionItem } from '../../../lib/attentionTypes';
import { formatRupiah } from '../../../lib/baliOrder';
import { serverStampDate } from '../../../lib/serverStamp';
import { formatUsd } from '../../shared/paymentClaimDomain';
import { firstName as givenName } from '../../people/profileFormat';
import { needsPrice, needsQuote, needsStock } from '../../../admin/components/today/todayWords';
import { daysWord } from '../primitives';

export type PileId = 'you' | 'money' | 'parcels' | 'replies' | 'tables' | 'settle';

export const PILE_TITLES: Record<PileId, string> = {
  you: 'For you', money: 'Money in', parcels: 'Parcels', replies: 'Replies', tables: 'Tables', settle: 'To settle',
};

/** Up to this many waiting things are shown whole; above it, one pile at a time. */
export const WHOLE_DAY = 8;
/** A pile longer than this offers "Choose several", and only its first row keeps the bright button. */
export const SHORT_PILE = 3;

const ORDER_PILE: Record<AttentionItem['kind'], PileId> = {
  claim: 'money', refund: 'money', unsent: 'parcels', request: 'replies', unpriced: 'replies',
};
const pileOf = (item: Pick<AttentionItem, 'kind'>): PileId => ORDER_PILE[item.kind];
export const itemKey = (item: Pick<AttentionItem, 'kind' | 'id'>) => `${item.kind}-${item.id}`;

const DAY_MS = 86_400_000;

/** Whole days waited; null when the stamp cannot be read. */
export function daysWaited(since: string | null | undefined, now = Date.now()): number | null {
  const at = serverStampDate(since);
  return at ? Math.max(0, Math.floor((now - at.getTime()) / DAY_MS)) : null;
}

/** "today", "one day", "six days". */
export function waitWords(days: number): string {
  return days === 0 ? 'today' : days === 1 ? 'one day' : `${daysWord(days)} days`;
}
const agoWords = (days: number) => (days === 0 ? 'today' : days === 1 ? 'yesterday' : `${daysWord(days)} days ago`);

/** "$920", "$2,094.50": whole sums without their cents. */
export const sumWords = (usd: number): string => formatUsd(usd).replace(/\.00$/, '');
export const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
/** The worker says "a customer" for an order with no name on it. */
export const firstName = (name: string) => (name === 'a customer' ? 'The customer' : givenName(name));

const teasCount = (n: number) => `${daysWord(n)} ${n === 1 ? 'tea' : 'teas'}`;

/** The one italic line under a name: what they said, or what the order holds. */
export function orderLine(item: AttentionItem, now = Date.now()): string {
  const teas = item.teas ?? [];
  const waited = daysWaited(item.waiting_since, now) ?? 0;
  if (item.kind === 'claim') return `says it is paid${item.method ? `, ${item.method}` : ''}`;
  if (item.kind === 'refund') return 'a refund is due';
  if (item.kind === 'unsent') {
    return [teas.length > 0 && !needsStock(item) ? teasCount(teas.length) : '', `paid ${agoWords(waited)}`, needsStock(item) ? 'stock not taken' : ''].filter(Boolean).join(', ');
  }
  if (item.note) return 'wrote about Teajia’s help';
  if (item.kind === 'request') {
    if (teas.length === 0) return 'sent an order request';
    return teas.length === 1 ? `asks for ${teas[0]}` : `asks for ${teas[0]} and ${daysWord(teas.length - 1)} more`;
  }
  if (needsQuote(item)) return 'needs a shipping price';
  return needsPrice(item) ? 'an order with a line unpriced' : 'a draft to accept as an order';
}

/** An opened row in whole sentences: what this is, and what its button does (Adrian, 2026-12-24: "I need to be able to click any of the things to find out more"). */
export function orderMeaning(item: AttentionItem, now = Date.now()): string {
  const who = firstName(item.person ?? 'They');
  const waited = daysWaited(item.waiting_since, now) ?? 0;
  const sum = item.amount_usd != null ? sumWords(item.amount_usd) : 'the money';
  if (item.kind === 'claim') return `${who} pressed “I’ve sent payment” ${agoWords(waited)}${item.method ? `, by ${item.method}` : ''}. Look for ${sum} in your account. Received marks it paid, and the order moves to Parcels.`;
  if (item.kind === 'refund') return `This order was cancelled after it was paid, so ${sum} goes back to ${who}. Send it yourself, then record it here.`;
  if (needsStock(item)) return `${who} paid ${agoWords(waited)}, but the teas have not come out of your stock count. Take stock does that, then the parcel can be marked sent.`;
  if (item.kind === 'unsent') return `${who} paid ${agoWords(waited)} and the parcel has not gone. Mark sent once it is on its way.`;
  if (item.note) return `${who} wrote to Teajia ${agoWords(waited)}. Write back, then Answered takes this off your list.`;
  if (item.kind === 'request') return `${who} asked for these teas from the shop ${agoWords(waited)}. Make order turns the request into an order you can price and send.`;
  if (needsQuote(item)) return `${who} ordered from the shop and waits for the shipping price. Set shipping opens the order: save the price there, then accept it, and they can pay.`;
  return needsPrice(item)
    ? 'One of the teas on this order has no price, so it cannot be paid. Set price opens the order to fill it in.'
    : 'This began as a request and is still a draft. Accept makes it an order they can pay.';
}

/** The orders of one pile, longest waiting first; a refund after the payments. */
export function ordersOf(items: AttentionItem[], pile: PileId): AttentionItem[] {
  return items
    .filter(item => pileOf(item) === pile)
    .sort((a, b) => Number(a.kind === 'refund') - Number(b.kind === 'refund') || a.waiting_since.localeCompare(b.waiting_since));
}

export const totalUsd = (items: ReadonlyArray<{ amount_usd?: number | null }>) =>
  Math.round(items.reduce((sum, item) => sum + (item.amount_usd ?? 0), 0) * 100) / 100;

/** What a pile says of itself: `words` under its title, `short` on its line. */
export function pileWords(pile: PileId, { orders, count, seats = 0, nextTable = null }: {
  orders: AttentionItem[]; count: number; seats?: number; nextTable?: string | null;
}): { words: string; short: string } {
  if (pile === 'money') {
    const claims = orders.filter(item => item.kind === 'claim');
    const refunds = orders.length - claims.length;
    const dollars = claims.filter(item => !item.bali);
    const transfers = claims.flatMap(item => item.bali?.total_idr == null ? [] : [item.bali.total_idr]);
    const said = [
      dollars.length ? sumWords(totalUsd(dollars)) : '',
      transfers.length ? formatRupiah(transfers.reduce((sum, amount) => sum + amount, 0)) : '',
    ].filter(Boolean).join(' · ');
    return {
      words: [
        claims.length ? `${claims.length} ${claims.length === 1 ? 'says it is paid' : 'say they have paid'}${said && `, ${said}`}` : '',
        refunds ? `${refunds} ${refunds === 1 ? 'refund' : 'refunds'}` : '',
      ].filter(Boolean).join(' · '),
      short: claims.length ? `${said || claims.length} said paid` : refunds === 1 ? 'a refund' : refunds > 1 ? 'refunds' : 'still to come',
    };
  }
  if (pile === 'parcels') return { words: `${count} paid and waiting to go`, short: 'to pack' };
  if (pile === 'replies') return { words: `${count} ${count === 1 ? 'waits' : 'wait'} for a word`, short: 'waiting for a word' };
  if (pile === 'tables') return {
    words: seats > 0 ? `${seats} ${seats === 1 ? 'asks' : 'ask'} for a seat` : `${count} at your tables`,
    short: nextTable ? `next ${nextTable}` : 'at your tables',
  };
  if (pile === 'settle') return { words: 'Small things only you can say', short: 'only you can say' };
  return { words: `${count} for you`, short: 'yours to answer' };
}

/** "57 wait on you", the header's few words; nothing on a clear day. */
export const waitingWords = (total: number) => (total === 0 ? '' : total === 1 ? 'one waits on you' : `${total} wait on you`);
