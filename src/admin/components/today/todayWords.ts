import type { AttentionItem } from '../../../lib/attentionTypes';
import { formatUsd } from '../../../components/shared/paymentClaimDomain';

/**
 * What a Today row says and which one action it carries, by kind. Pure, so the
 * words are tested without the page.
 */

export type TodayKind = AttentionItem['kind'];

/** The word on the row's tile. */
export const KIND_WORD: Record<TodayKind, string> = { claim: 'Paid?', unsent: 'Send', request: 'Asks', unpriced: 'Price', refund: 'Refund' };
/** The shop ground the tile takes, so each kind keeps one quiet colour. */
export const KIND_GROUND: Record<TodayKind, string> = { claim: 'Oolong', unsent: 'Green', request: 'White', unpriced: 'Black', refund: 'Dark' };

/** "$64" for a whole sum, "$64.50" otherwise: short enough for a button. */
export const shortUsd = (n: number) => (Number.isInteger(n) ? `$${n}` : formatUsd(n));

/** How long it has waited, as the tile's caption: "2 h", "1 day", "3 days". */
export function waited(since: string, now = Date.now()): string {
  const hours = Math.round((now - new Date(since).getTime()) / 3_600_000);
  if (!Number.isFinite(hours)) return '';
  if (hours < 20) return `${Math.max(hours, 1)} h`;
  const days = Math.round(hours / 24);
  return days <= 1 ? '1 day' : `${days} days`;
}

const teaList = (item: AttentionItem) => (item.teas ?? []).join(', ');

/** True for an order held only because a line has no price. */
export const needsPrice = (item: AttentionItem) => item.kind === 'unpriced' && !!item.no_price;

/** True for a paid order whose stock has not been taken yet: that comes before sending. */
export const needsStock = (item: AttentionItem) => item.kind === 'unsent' && item.stock_taken === false;

/** The second line of a row: what the person said or what the order holds. */
export function noteFor(item: AttentionItem): string {
  const teas = teaList(item);
  const amount = item.amount_usd != null ? formatUsd(item.amount_usd) : '';
  if (item.kind === 'claim') return [`says they sent ${amount}`, item.method ? `by ${item.method}` : ''].filter(Boolean).join(' · ');
  if (item.kind === 'unsent') return [amount ? `${amount} received` : 'Paid', needsStock(item) ? 'stock not yet taken' : '', teas].filter(Boolean).join(' · ');
  if (item.kind === 'request') return teas ? `asks for ${teas}` : 'sent an order request';
  if (item.kind === 'unpriced') return needsPrice(item) ? (teas ? `${teas} · a line has no price` : 'a line has no price') : (teas ? `${teas} · still a draft` : 'still a draft');
  if (item.kind === 'refund') return amount ? `${amount} to refund` : 'a refund is due';
  return item.label;
}

/** The one action a kind carries, as the word on its button. */
export function actionLabel(item: AttentionItem): string {
  if (item.kind === 'claim') return item.amount_usd != null ? `Confirm ${shortUsd(item.amount_usd)}` : 'Confirm';
  if (item.kind === 'unsent') return needsStock(item) ? 'Take stock' : 'Mark sent';
  if (item.kind === 'request') return 'Make order';
  if (item.kind === 'unpriced') return needsPrice(item) ? 'Set price' : 'Accept';
  return 'Refund';
}

/** The question a one-way move asks under its row before it goes through. */
export function askFor(item: AttentionItem): { question: string; yes: string } | null {
  const order = item.invoice_number ?? 'this order';
  if (item.kind === 'claim') {
    const sum = item.amount_usd != null ? formatUsd(item.amount_usd) : 'the money';
    return { question: `Did ${sum} arrive${item.method ? ` by ${item.method}` : ''}?`, yes: 'Yes, received' };
  }
  if (needsStock(item)) return { question: `Take the teas for ${order} from stock?`, yes: 'Yes, take them' };
  if (item.kind === 'unsent') return { question: `Is ${order} on its way to ${item.person ?? 'them'}?`, yes: 'Yes, sent' };
  if (item.kind === 'unpriced' && !needsPrice(item)) return { question: `Accept ${order} as an order?`, yes: 'Yes, accept' };
  return null;
}

/** What the row says once its action has gone through. */
export function doneWords(item: AttentionItem, made?: string): string {
  if (item.kind === 'claim') return item.amount_usd != null ? `${formatUsd(item.amount_usd)} received` : 'Payment confirmed';
  if (item.kind === 'unsent') return 'Marked sent';
  if (item.kind === 'request') return made ? `Order ${made} made, ready to price and send` : 'Order made';
  if (item.kind === 'unpriced') return needsPrice(item) ? 'Saved' : 'Accepted';
  return 'Refund recorded';
}
