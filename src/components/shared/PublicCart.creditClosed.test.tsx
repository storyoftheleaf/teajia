import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CartItem } from '../../types';

// Launch 5: with HOST_CREDIT_OPEN off, checkout renders exactly as it did
// before tea credit, even for a signed-in host whose credit is already in the
// cache. Only the switch opens the choice.

const state = vi.hoisted(() => ({ open: false, currency: 'USD' as 'IDR' | 'USD', rates: [] as { currency: string; rateToUSD: number }[] }));
vi.mock('../../lib/hostCredit', () => ({ hostCreditOpen: () => state.open }));
vi.mock('../../admin/hooks/useRates', () => ({ useRates: () => ({ data: state.rates }) }));
vi.mock('../../admin/hooks/useAdminData', () => ({ useRates: () => ({ data: [] }) }));
vi.mock('../../lib/api', async importOriginal => ({
  ...(await importOriginal<typeof import('../../lib/api')>()),
  currentSignInToken: () => 'session',
}));
// A server render reads a zustand store's first state; hand it the signed-in host.
vi.mock('../../lib/store', async importOriginal => {
  const original = await importOriginal<typeof import('../../lib/store')>();
  const useAppStore = Object.assign(
    (select: (value: ReturnType<typeof original.useAppStore.getState>) => unknown) =>
      select({ ...original.useAppStore.getState(), currency: state.currency, activeUserId: 'host' }),
    original.useAppStore,
  );
  return { ...original, useAppStore };
});

const { PublicCart } = await import('./PublicCart');

const item = { id: 'tea', name: 'Spring oolong', category: 'tea', variant: '', storeName: 'Shop', quantityGrams: 50, pricePerGram: 0.5, totalPrice: 25 } as const;
const credit = { balances: [], lines: [], requests: [], orders: [], store_available: 12 };

function render(cached: boolean, storeSlug = 'shop', lines: Partial<CartItem>[] = [{}]) {
  const client = new QueryClient();
  if (cached) client.setQueryData(['me', 'tea-credit', 'host', storeSlug], credit);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}><MemoryRouter>
      <PublicCart storeSlug={storeSlug} storeName="Shop" cart={lines.map(line => ({ ...item, ...line, storeSlug }))} isOpen whatsappNumber="+6281339712339"
        onRemoveItem={() => {}} onUpdateQuantity={() => {}} onUpdatePacks={() => {}} onAddItem={() => {}} />
    </MemoryRouter></QueryClientProvider>,
  );
}

beforeEach(() => {
  state.open = false;
  state.currency = 'USD';
  state.rates = [{ currency: 'IDR', rateToUSD: 16210 }];
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
});
afterEach(() => vi.unstubAllGlobals());

describe('tea credit and local checkout', () => {
  it('renders the same markup with or without credit in the cache, and says nothing about credit', () => {
    const closed = render(true);
    expect(closed).toBe(render(false));
    expect(closed).not.toMatch(/tea credit|use-tea-credit/i);
  });

  it('opens the one choice only when the switch is on', () => {
    state.open = true;
    const open = render(true);
    expect(open).toContain('Use my tea credit on this order');
    expect(open).toContain('You have $12.00. The shop approves it by hand.');
    state.open = false;
    expect(render(true)).not.toContain('Use my tea credit');
  });

  it('defers tea credit until acceptance for a flagship US request', () => {
    state.open = true;
    const request = render(true, 'teajia-bali');
    expect(request).toContain('quoted before payment');
    expect(request).toContain('nothing due now');
    expect(request).toContain('24 hours');
    expect(request).toContain('Your Table under Tea credit');
    expect(request).not.toMatch(/use-tea-credit|charged separately|tea first/i);
  });

  it('asks for pickup confirmation in Ubud with no credit, payment or address', () => {
    state.open = true;
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ delivery: 'bali-pickup' }) });
    const pickup = render(true, 'teajia-bali');
    expect(pickup).toContain('Free pickup in Ubud');
    expect(pickup).toContain('pay in cash when you collect');
    expect(pickup).toContain('Request pickup');
    expect(pickup).toContain('Rp406.000');
    expect(pickup).toContain('Rp0');
    expect(pickup).not.toMatch(/24 hours|use-tea-credit|tea credit|pay right away|checkout-dropoff|checkout-address|checkout-postcode/i);
  });

  it('prices each GoSend line in whole rupiah before adding, without a credit or dollar choice', () => {
    state.open = true;
    state.currency = 'IDR';
    const local = render(true, 'teajia-bali', [{}, { id: 'other', totalPrice: 11 }]);
    expect(local).toContain('Bali address or map pin');
    expect(local).toContain('Request a quote');
    expect(local).toContain('Rp406.000');
    expect(local).toContain('Rp179.000');
    expect(local).toContain('Rp585.000');
    expect(local).toContain('Rp0');
    expect(local).toContain('aria-label="50g pack, Rp438.000"');
    expect(local).toContain('aria-label="25g pack, Rp244.000"');
    expect(local).toContain('value="ID" selected=""');
    expect(local).not.toMatch(/checkout-postcode|checkout-state|checkout-address|checkout-currency|use-tea-credit|tea credit|charged separately|\$/i);
  });

  it('never relabels dollars as rupiah while waiting for a rate', () => {
    state.currency = 'IDR';
    state.rates = [];
    const local = render(true, 'teajia-bali');
    expect(local).toContain('Request a quote');
    expect(local).toContain('aria-label="50g pack, \u2014"');
    expect(local).not.toMatch(/Rp25|\$/);
  });

  it('offers pickup instead of GoSend for a mixed basket, and preserves other stores and personal prices', () => {
    state.currency = 'IDR';
    const mixed = render(false, 'teajia-bali', [{}, { id: 'cup', category: 'ware' }]);
    expect(mixed).toContain('GoSend is for dry tea only');
    expect(mixed).toContain('Request pickup');
    expect(mixed).not.toContain('checkout-dropoff');
    expect(render(false, 'other-shop')).not.toMatch(/GoSend|Request pickup/);
    const personal = render(false, 'personal-shop', [{ exactPackPriceUsd: 25 }]);
    expect(personal).toMatch(/USD\s25\.00/);
    expect(personal).not.toMatch(/GoSend|Request pickup|Rp/);
  });
});
