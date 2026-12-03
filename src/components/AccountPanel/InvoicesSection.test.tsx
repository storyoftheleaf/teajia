import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { InvoicePaymentRecord } from '../../lib/api';
import { claimLine, InvoicesSectionView, owedWords, type InvoicesSectionViewProps } from './InvoicesSection';
import { invoicesTable } from './invoicesWaiting';

const NOW = Date.parse('2026-11-28T12:00:00Z');
const pay = (outstanding: number, paid = 0, claims = 0) => ({
  recipient_slug: null, recipient_name: null, pay_url: null, has_methods: true,
  total_usd: outstanding + paid, paid_usd: paid, outstanding_usd: outstanding, claims_pending: claims,
});
const table = invoicesTable([
  { id: 'a', invoice_number: 'TJB-1', customer_name: 'Ana', status: 'Pending', created_at: '2026-11-01', payment: pay(10) },
  { id: 'b', invoice_number: 'TJB-2', customer_name: 'Tiya', status: 'Pending', created_at: '2026-11-27 04:00:00', payment: pay(262.35, 0, 1) },
  { id: 'c', invoice_number: 'TJB-3', customer_name: 'Marco', status: 'Filled', created_at: '2026-10-01', payment_date: '2026-11-26 12:00:00', payment: pay(0, 80) },
], NOW);
const claim = { id: 'p1', invoice_id: 'b', amount_usd: 262.35, method_label: 'Wise', reference: '8841', status: 'claimed', claimed_by: 'customer' } as InvoicePaymentRecord;

const render = (props: Partial<InvoicesSectionViewProps> = {}) => renderToStaticMarkup(
  <InvoicesSectionView table={table} now={NOW} onToggle={() => {}} onAsk={() => {}} onConfirm={() => {}} onGo={() => {}} {...props} />,
);

describe('Invoices in Your Table', () => {
  it('leads with what is still to come and who says they paid', () => {
    expect(owedWords(table.waiting)).toEqual({ amount: '$272.35', line: 'still to come, across 2 invoices. One says it is paid.' });
    expect(owedWords([])).toEqual({ amount: null, line: 'Nothing owed.' });
    const html = render({ opens: new Map([['a', { id: 'a', opened_times: 0, last_opened_at: null }]]) });
    expect(html).toContain('$272.35');
    expect(html).toContain('TJB-1 · 28 days ago · not opened yet');
    expect(html).toContain('Marco · received 2 days ago');
  });

  it('puts the report and its Confirm on the row, then asks once before it counts', () => {
    expect(claimLine(claim)).toBe('says they sent $262.35 · by Wise · ref 8841');
    expect(claimLine(null)).toBe('says they have paid');
    const claims = new Map([['b', claim]]);
    expect(render({ claims })).toContain('Confirm received');
    const asking = render({ claims, askingId: 'b' });
    expect(asking).toContain('Has $262.35 arrived?');
    expect(asking).toContain('Yes, received');
    expect(asking).not.toContain('Confirm received');
  });

  it('opens an invoice in place on the page, and offers no Confirm where it cannot', () => {
    const open = render({ openId: 'a', renderOpen: invoice => <div>open {invoice.invoice_number}</div> });
    expect(open).toContain('open TJB-1');
    const overlay = render({ inPlace: false, openId: 'a', claims: new Map([['b', claim]]), renderOpen: () => <div>open</div> });
    expect(overlay).not.toContain('Confirm received');
    expect(overlay).not.toContain('<div>open</div>');
  });
});

describe('Invoices on the Ledger', () => {
  it('shows only what is still open, and leaves the rest to Sales Sent', () => {
    const html = render({ openOnly: true });
    expect(html).toContain('Ana');
    expect(html).toContain('Tiya');
    expect(html).not.toContain('Marco · received');
    expect(html).not.toContain('Paid invoices');
    expect(html).not.toContain('All invoices');
  });
});
