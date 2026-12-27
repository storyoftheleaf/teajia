import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { InvoicePaymentRecord } from '../../lib/api';
import type { BaliOrder } from '../../lib/baliOrder';
import { claimLine, InvoicesSectionView, owedWords, type InvoicesSectionViewProps } from './InvoicesSection';
import InvoiceInPlace from './InvoiceInPlace';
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
  it('sends local drafts and reports to Sales without any dollar actions, even with an old open address', () => {
    const bali: BaliOrder = {
      method: 'gosend', revision: 2, rate: 16_000, state: 'quoted', deadline: '2099-01-01T09:00:00Z',
      subtotal_idr: 200_000, fare_idr: 40_001, total_idr: 240_001, paid_idr: 0,
    };
    const local = invoicesTable([
      { id: 'a', status: 'Draft', payment: pay(0), bali: { ...bali, state: 'requested', total_idr: null } },
      { id: 'b', status: 'Pending', payment: { ...pay(15, 0, 1), bali } },
      { id: 'c', status: 'Pending', payment: pay(15), bali: { ...bali, deadline: '2020-01-01T09:00:00Z' } },
      { id: 'd', status: 'Filled', payment: pay(0, 15), payment_date: '2026-11-27', bali: { ...bali, state: 'paid', paid_idr: 240_001 } },
    ], NOW);
    expect(owedWords(local.waiting).amount).toBe('Rp240.001');
    expect(owedWords([...table.waiting, ...local.waiting]).amount).toBe('$272.35 · Rp240.001');
    const html = render({ table: local, openId: 'a', askingId: 'b', claims: new Map([['b', claim]]), renderOpen: () => <p>legacy editor</p> });
    expect(html).toContain('GoSend · check fare');
    expect(html).toContain('GoSend · check transfer');
    expect(html).toContain('GoSend · hold expired');
    expect(html).toContain('table-invoices-received');
    expect(html).toContain('Open in Sales');
    expect(html).not.toMatch(/\$|legacy editor|Mark paid|Delete|Confirm received|Yes, received/);
    const paper = renderToStaticMarkup(<InvoiceInPlace invoice={local.waiting[0]} onChanged={() => {}} onClose={() => {}} onGo={() => {}} />);
    expect(paper).toContain('Open in Sales');
    expect(paper).not.toMatch(/Edit invoice|Mark paid|\$/);
  });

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
