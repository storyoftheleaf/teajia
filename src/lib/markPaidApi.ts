import { API_URL, authedFetch, type InvoicePaymentOutcome } from './api';

type MarkPaidOutcome = InvoicePaymentOutcome & { success: true; changed: boolean };

/**
 * Mark paid, the seller's one tap: settles what an invoice still owes (the
 * buyer's fitting reports confirmed, the rest recorded). The same request id
 * sent again changes nothing. Used by `MarkPaidButton` and Record a sale (`QuickInvoiceModal`).
 */
export function markInvoicePaid(invoiceId: string, requestId: string): Promise<MarkPaidOutcome> {
  return authedFetch(`${API_URL}/api/invoices/${encodeURIComponent(invoiceId)}/mark-paid`, {
    method: 'POST', body: JSON.stringify({ request_id: requestId }), retryTimeouts: true,
  });
}

/** The same settle from the seller's own pay link, in the invoice's own account. */
export function markPayLinkInvoicePaid(slug: string, token: string, requestId: string): Promise<MarkPaidOutcome> {
  return authedFetch(`${API_URL}/api/public/people/${encodeURIComponent(slug)}/pay-access/mark-paid`, {
    method: 'POST', body: JSON.stringify({ token, request_id: requestId }), retryTimeouts: true,
  });
}
