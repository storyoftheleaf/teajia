import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const freight = vi.hoisted(() => ({ forms: [] as unknown[] }));
vi.mock('../../admin/hooks/useAdminData', () => ({
  useRates: () => ({ data: [{ currency: 'USD', rateToUSD: 1 }] }),
  useShopFreightDefault: () => ({ perKgUsd: 100, defaultServiceId: 'boat' }),
  useNewTeaFreight: (form: unknown) => { freight.forms.push(form); return { perKgUsd: 2, defaultServiceId: 'boat' }; },
}));

import { RetailPricePreview } from './CapturePricing';

describe('the shelf price shown while a tea is being entered', () => {
  it('uses the freight a new tea travels by, not the plain shop rate', () => {
    // $10 for 100 g: 0.10 a gram, three times that, plus $2 a kilo by boat (0.002), rounded up.
    const html = renderToStaticMarkup(<RetailPricePreview costAmount={10} grams={100} currency="USD" form="Cake" />);
    expect(html).toContain('$0.31/g on the shelf');
    expect(html).toContain('$2.0/kg freight');
    expect(freight.forms).toEqual(['Cake']);
  });
});
