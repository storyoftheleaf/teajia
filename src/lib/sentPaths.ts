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

/** Collections, a tab of Sales for someone who both sells and publishes. */
export const COLLECTIONS_TAB_PATH = '/admin/activity?tab=collections';

export const COLLECTION_SHOWS = ['all', 'draft', 'active', 'archived', 'inbound'] as const;
export type CollectionShow = typeof COLLECTION_SHOWS[number];

/** Which collections an address asks for. The page's older links said `tab=draft` and `list=inbound`. */
export function collectionShow(params: URLSearchParams): CollectionShow {
  const asked = [params.get('show'), params.get('list'), params.get('tab')];
  return COLLECTION_SHOWS.find(show => asked.includes(show)) ?? 'all';
}

/** Where a link to the old Collections page (`/admin/collections?...`) opens in Sales. */
export function salesPathFromCollections(search: string): string {
  const old = new URLSearchParams(search);
  const show = collectionShow(old);
  return `${COLLECTIONS_TAB_PATH}${show === 'all' ? '' : `&show=${show}`}${old.get('new') === '1' ? '&new=1' : ''}`;
}
