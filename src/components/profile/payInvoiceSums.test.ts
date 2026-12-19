import { describe, expect, it } from 'vitest';
import { invoiceSumLines, invoiceSums } from './payInvoiceSums';

describe('the sums on an invoice pay sheet', () => {
  it('adds shipping into the total, so the total is the amount asked', () => {
    const lines = invoiceSumLines({
      linesUsd: 14.98, discountUsd: 0, outstandingUsd: 27.48,
      sums: invoiceSums({ shipping_usd: 12.5, total_usd: 27.48, paid_usd: 0, credit_usd: 0 }),
    });
    expect(lines).toEqual({ shippingUsd: 12.5, totalUsd: 27.48, paidUsd: null, creditUsd: null, toPayUsd: null });
  });

  it('shows what has been paid and what is still to pay, adding up to the total', () => {
    const lines = invoiceSumLines({
      linesUsd: 20, discountUsd: 5.02, outstandingUsd: 17.48,
      sums: invoiceSums({ shipping_usd: 12.5, total_usd: 27.48, paid_usd: 10, credit_usd: 0 }),
    });
    expect(lines).toEqual({ shippingUsd: 12.5, totalUsd: 27.48, paidUsd: 10, creditUsd: null, toPayUsd: 17.48 });
    expect(lines.totalUsd - lines.paidUsd!).toBeCloseTo(lines.toPayUsd!);
  });

  it('reads an answer without the sums as the teas alone, never as free shipping paid in full', () => {
    expect(invoiceSums({ shipping_usd: '12.5', paid_usd: null })).toEqual({});
    expect(invoiceSumLines({ linesUsd: 14.98, discountUsd: 0, sums: invoiceSums({}) }))
      .toEqual({ shippingUsd: null, totalUsd: 14.98, paidUsd: null, creditUsd: null, toPayUsd: null });
  });
});
