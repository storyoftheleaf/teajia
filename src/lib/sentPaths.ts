/**
 * Addresses into Sales, the one list of the orders and links a shop has sent.
 * `delete` opens the invoice with its delete question already asked.
 */
const SALES = '/admin/activity?tab=orders';

export function sentInvoicePath(invoiceId: string, step?: 'delete'): string {
  return `${SALES}&invoice=${encodeURIComponent(invoiceId)}${step === 'delete' ? `&remove=${encodeURIComponent(invoiceId)}` : ''}`;
}

export const SENT_PATH = SALES;
export const SENT_PAID_PATH = `${SALES}&show=paid`;

/** Where an old link to Everything sent (`/admin/sent?...`) now opens: the same invoice, link or list in Sales. */
export function salesPathFromSent(search: string): string {
  const old = new URLSearchParams(search);
  const [kind, ...rest] = (old.get('send') ?? '').split(':');
  const id = rest.join(':');
  const next = new URLSearchParams({ tab: 'orders' });
  if (kind === 'invoice' && id) {
    next.set('invoice', id);
    if (old.has('remove')) next.set('remove', id);
  } else if (kind === 'collection' || old.get('kind') === 'collection') {
    next.set('show', 'links');
    if (id) next.set('send', `collection:${id}`);
    if (old.has('remove')) next.set('remove', `collection:${id}`);
    if (old.get('shown') === 'all') next.set('shown', 'all');
  } else if (old.get('owed') === '1') next.set('show', 'unpaid');
  else if (old.get('paid') === '1') next.set('show', 'paid');
  const q = old.get('q');
  if (q) next.set('search', q);
  return `/admin/activity?${next}`;
}
