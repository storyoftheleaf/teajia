/**
 * Addresses into Everything sent (`/admin/sent`), the one list of what a shop
 * has sent. `delete` opens the invoice with its delete question already asked;
 * `paid` is the list of paid invoices.
 */
export function sentInvoicePath(invoiceId: string, step?: 'delete'): string {
  const key = encodeURIComponent(`invoice:${invoiceId}`);
  return step === 'delete' ? `/admin/sent?send=${key}&remove=${key}` : `/admin/sent?send=${key}`;
}

export const SENT_PATH = '/admin/sent';
export const SENT_PAID_PATH = '/admin/sent?kind=invoice&paid=1';
