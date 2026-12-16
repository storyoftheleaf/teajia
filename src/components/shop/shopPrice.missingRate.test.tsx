import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ currency: 'HKD', rates: [{ currency: 'IDR', rateToUSD: 18000 }] as { currency: string; rateToUSD: number }[] }));
vi.mock('../../admin/hooks/useRates', () => ({ useRates: () => ({ data: state.rates }) }));
vi.mock('../../lib/store', () => ({ useAppStore: (select: (value: { currency: string }) => unknown) => select({ currency: state.currency }) }));

import { useShopPrice } from './shopPrice';

function Quote() {
  const price = useShopPrice();
  return <p>{`${price.total(30)} in ${price.code}`}</p>;
}

describe('a chosen currency the shop holds no rate for', () => {
  it('prints dollars and names them dollars, so an order never says HKD over dollar figures', () => {
    state.currency = 'HKD';
    expect(renderToStaticMarkup(<Quote />)).toBe('<p>$30 in USD</p>');
  });

  it('still names the chosen currency when the shop holds its rate', () => {
    state.currency = 'IDR';
    expect(renderToStaticMarkup(<Quote />)).toBe('<p>Rp540k in IDR</p>');
  });
});
