import { describe, expect, it } from 'vitest';
import {
  editInvoicePath, invoicesReceived, invoicesTable, invoicesWaiting, openedNote, owedTotal, sentNote, standingNote, waitingInvoicePath,
} from './invoicesWaiting';

const pay = (outstanding: number, paid = 0, claims = 0) => ({
  recipient_slug: null, recipient_name: null, pay_url: null, has_methods: true,
  total_usd: outstanding + paid, paid_usd: paid, outstanding_usd: outstanding, claims_pending: claims,
});
const NOW = Date.parse('2026-11-28T12:00:00Z');

const ROWS = [
  { id: 'a', invoice_number: 'TJB-1', customer_name: 'Ana', status: 'Pending', created_at: '2026-11-01', payment: pay(10) },
  { id: 'b', invoice_number: 'TJB-2', customer_name: 'Tiya', customer_whatsapp: ' +66 80 000 ', status: 'Pending', created_at: '2026-11-27', payment: pay(262.35, 0, 1) },
  { id: 'c', invoice_number: 'TJB-3', customer_name: 'Paid', status: 'Filled', created_at: '2026-10-01', payment_date: '2026-11-26 09:00:00', payment: pay(0, 50) },
  { id: 'd', invoice_number: 'TJB-4', customer_name: 'Void', status: 'Void', created_at: '2026-10-01', payment: pay(5) },
  { id: 'e', invoice_number: 'TJB-5', customer_name: 'Half', status: 'Filled', created_at: '2026-10-15', payment: pay(5, 5) },
  { id: 'f', invoice_number: 'TJB-6', customer_name: 'Draft', status: 'Draft', created_at: '2026-11-20', payment: pay(40) },
  { id: 'g', invoice_number: 'TJB-7', customer_name: 'Long ago', status: 'Filled', created_at: '2026-09-01', payment_date: '2026-09-02', payment: pay(0, 90) },
  { id: 'h', invoice_number: 'TJB-8', customer_name: 'No charge', status: 'Filled', created_at: '2026-11-27', payment_date: '2026-11-27', payment: pay(0, 0) },
];

describe('invoices waiting in Your Table', () => {
  it('keeps what is owed, a claimed payment first, then the oldest', () => {
    const rows = invoicesWaiting(ROWS);
    expect(rows.map(row => row.id)).toEqual(['b', 'e', 'a', 'f']);
    expect(rows.map(standingNote)).toEqual(['', 'part paid', '', 'draft']);
    expect(rows[0].customer_whatsapp).toBe('+66 80 000');
    expect(waitingInvoicePath('b')).toBe('/admin/activity?invoice=b');
    expect(editInvoicePath('b')).toBe('/admin/activity?edit=b');
  });

  it('adds up what is owed without the drafts', () => {
    expect(owedTotal(invoicesWaiting(ROWS))).toEqual({ usd: 277.35, invoices: 3, claimed: 1 });
    expect(owedTotal([])).toEqual({ usd: 0, invoices: 0, claimed: 0 });
  });

  it('shows money that arrived this week, and nothing older or never paid', () => {
    expect(invoicesReceived(ROWS, NOW).map(row => row.id)).toEqual(['c']);
    expect(invoicesTable(ROWS, NOW).received[0]).toMatchObject({ customer_name: 'Paid', paid_usd: 50 });
  });

  it('says whether the sent link was opened, and nothing before it knows', () => {
    expect(openedNote(undefined, NOW)).toBe('');
    expect(openedNote({ id: 'a', opened_times: 0, last_opened_at: null }, NOW)).toBe('not opened yet');
    expect(openedNote({ id: 'a', opened_times: 2, last_opened_at: '2026-11-26 12:00:00' }, NOW)).toBe('opened 2 days ago');
    expect(sentNote('2026-11-28 08:00:00', NOW)).toBe('today');
    expect(sentNote('2026-11-25 12:00:00', NOW)).toBe('3 days ago');
  });
});
