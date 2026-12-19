import { describe, expect, it } from 'vitest';
import { lastOrderTeas } from './HomeWelcomeBack';
import type { BoughtTea } from '../../lib/myBoughtTeas';

const tea = (id: string, at: string, invoices: string[]): BoughtTea => ({
  product_id: id, account_id: 'a', quantity: 100, last_quantity: 50, unit: 'g',
  last_bought_at: at, invoice_numbers: invoices,
  tea: { product_id: id, name: id } as BoughtTea['tea'],
});

describe('lastOrderTeas', () => {
  it('keeps only the teas whose newest invoice is the newest of all', () => {
    const teas = [
      tea('red', '2026-11-12 10:00:00', ['TJB-00009', 'TJB-00002']),
      tea('oolong', '2026-11-12 10:00:00', ['TJB-00009']),
      tea('green', '2026-10-01 10:00:00', ['TJB-00004']),
    ];
    expect(lastOrderTeas(teas).map(t => t.product_id)).toEqual(['red', 'oolong']);
  });

  it('shows nothing to someone who has bought nothing', () => {
    expect(lastOrderTeas([])).toEqual([]);
  });
});
