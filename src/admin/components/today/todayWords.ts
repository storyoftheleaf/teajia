import type { AttentionItem } from '../../../lib/attentionTypes';
import { formatUsd } from '../../../components/shared/paymentClaimDomain';
import { sentInvoicePath } from '../../../lib/sentPaths';

/**
 * The one action an order on Your Table carries, the question it asks first
 * and what it says once done, by kind. Pure, so the words are tested without
 * the page. What a row says of itself is in Your Table's `ledger/piles.ts`.
 */

/** True for an order held only because a line has no price. */
export const needsPrice = (item: AttentionItem) => item.kind === 'unpriced' && !!item.no_price;

/** True for a shop order whose postage is quoted before it is accepted: both happen on the order itself. */
export const needsQuote = (item: AttentionItem) => item.kind === 'unpriced' && !item.no_price && !!item.needs_quote;

/** Where that order's shipping is set. */
export const quotePath = (item: AttentionItem) => sentInvoicePath(item.invoice_id ?? item.id);

/** True for a paid order whose stock has not been taken yet: that comes before sending. */
export const needsStock = (item: AttentionItem) => item.kind === 'unsent' && item.stock_taken === false;

/** The one action a kind carries, as the word on its button. */
export function actionLabel(item: AttentionItem): string {
  if (item.kind === 'claim') return 'Received';
  if (item.kind === 'unsent') return needsStock(item) ? 'Take stock' : 'Mark sent';
  if (item.kind === 'request') return item.note ? 'Answered' : 'Make order';
  if (item.kind === 'unpriced') return needsPrice(item) ? 'Set price' : needsQuote(item) ? 'Set shipping' : 'Accept';
  return 'Refund';
}

/** The question a one-way move asks before it goes through. */
export function askFor(item: AttentionItem): { question: string; yes: string } | null {
  const order = item.invoice_number ?? 'this order';
  if (item.kind === 'claim') {
    const sum = item.amount_usd != null ? formatUsd(item.amount_usd) : 'the money';
    return { question: `Did ${sum} arrive${item.method ? ` by ${item.method}` : ''}?`, yes: 'Yes, received' };
  }
  if (needsStock(item)) return { question: `Take the teas for ${order} from stock?`, yes: 'Yes, take them' };
  if (item.kind === 'unsent') return { question: `Is ${order} on its way to ${item.person ?? 'them'}?`, yes: 'Yes, sent' };
  if (item.kind === 'unpriced' && !needsPrice(item) && !needsQuote(item)) return { question: `Accept ${order} as an order?`, yes: 'Yes, accept' };
  return null;
}

/** What the row says once its action has gone through. */
export function doneWords(item: AttentionItem, made?: string): string {
  if (item.kind === 'claim') return item.amount_usd != null ? `${formatUsd(item.amount_usd)} received` : 'Payment confirmed';
  if (item.kind === 'unsent') return 'Marked sent';
  if (item.note) return 'Answered';
  if (item.kind === 'request') return made ? `Order ${made} made, ready to price and send` : 'Order made';
  if (item.kind === 'unpriced') return needsPrice(item) ? 'Saved' : 'Accepted';
  return 'Refund recorded';
}
