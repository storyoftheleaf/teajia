import { API_URL, authedFetch } from './api';

/**
 * "Keep" on an invoice's pay page: the invoice joins my orders and every tea on it joins my Favourites.
 * `opened` is the same keep made by itself when a signed-in buyer opens the link.
 */
export function keepPayInvoice(slug: string, token: string, opened = false): Promise<{ ok: true; invoice_id: string; already: boolean; teas: Array<{ product_id: string; name: string }>; not_kept: string[]; /** The first name on the invoice, when it became the account's name. */ name?: string }> {
  return authedFetch(`${API_URL}/api/public/people/${encodeURIComponent(slug)}/pay-access/keep`, {
    method: 'POST',
    body: JSON.stringify(opened ? { token, opened: true } : { token }),
  });
}

/** The shop's own view of an invoice's pay sheet offers a percent off; 0 takes it off. */
export function setPayInvoiceDiscount(slug: string, token: string, percent: number): Promise<{ ok: true; percent: number; discount_usd: number; total_usd: number }> {
  return authedFetch(`${API_URL}/api/public/people/${encodeURIComponent(slug)}/pay-access/discount`, {
    method: 'POST',
    body: JSON.stringify({ token, percent }),
  });
}
