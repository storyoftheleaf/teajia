import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ currency: 'HKD', rates: [{ currency: 'IDR', rateToUSD: 18000 }] as { currency: string; rateToUSD: number }[] }));
vi.mock('../../admin/hooks/useRates', () => ({ useRates: () => ({ data: state.rates }) }));
vi.mock('../../lib/store', () => ({ useAppStore: (select: (value: { currency: string }) => unknown) => select({ currency: state.currency }) }));

import { useShopPrice } from './shopPrice';
import { ShopCurrencyPicker } from './ShopCurrencyPicker';

function Quote() {
  const price = useShopPrice();
  return <p>{`${price.total(30)} in ${price.code}`}</p>;
}

describe('a chosen currency the shop holds no rate for', () => {
  it('prints dollars and names them dollars, so an order never says HKD over dollar figures', () => {
    state.currency = 'HKD';
    expect(renderToStaticMarkup(<Quote />)).toBe('<p>$30 in USD</p>');
    const picker = renderToStaticMarkup(<ShopCurrencyPicker />);
    expect(picker).toContain('>USD</span>');
    expect(picker).toContain('<option value="USD" selected="">USD</option>');
    expect(picker).not.toContain('HKD');
  });

  it('still names the chosen currency when the shop holds its rate', () => {
    state.currency = 'IDR';
    expect(renderToStaticMarkup(<Quote />)).toBe('<p>Rp540k in IDR</p>');
    expect(renderToStaticMarkup(<ShopCurrencyPicker />)).toContain('>IDR</span>');
  });

  it('deduplicates exchange aliases and offers no missing or invalid rate', () => {
    state.currency = 'Yuan';
    const original = state.rates;
    try {
      state.rates = [{ currency: 'CNY', rateToUSD: 7 }, { currency: 'Yuan', rateToUSD: 7 },
        { currency: 'AUD', rateToUSD: 0 }, { currency: 'UNK', rateToUSD: 1 }];
      const picker = renderToStaticMarkup(<ShopCurrencyPicker />);
      expect(picker.match(/<option /g)).toHaveLength(2);
      expect(picker).toContain('<option value="Yuan" selected="">Yuan</option>');
    } finally {
      state.rates = original;
    }
  });
});
