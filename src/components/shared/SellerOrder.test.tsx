import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InventoryItem } from '../../types';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
// A server render reads a zustand store's first state; hand it the one the test set.
vi.mock('../../lib/store', async importOriginal => {
  const original = await importOriginal<typeof import('../../lib/store')>();
  const useAppStore = Object.assign(
    (select?: (value: ReturnType<typeof original.useAppStore.getState>) => unknown) => (select ? select(original.useAppStore.getState()) : original.useAppStore.getState()),
    original.useAppStore,
  );
  return { ...original, useAppStore };
});

// A server render has nowhere to open a menu.
vi.mock('./AnchoredMenu', () => ({ AnchoredMenu: ({ trigger }: { trigger: (props: object) => React.ReactNode }) => trigger({}) }));

const { useAppStore, itemsInCart } = await import('../../lib/store');
const { publicProductToInventoryItem, normalizeProduct } = await import('../../lib/adapters');
const { sellerLine, sellerMoney, sellerOrders, sellerShipsTo } = await import('../../lib/sellerShop');
const { buildPublicProductHref, shelfOf } = await import('../../lib/publicProductNavigation');
const { SellerOrder } = await import('./SellerOrder');
const { SellerPanel } = await import('../shop/SellerPanel');
const { Storefront } = await import('../storefront/Storefront');
const { Shop } = await import('../Shop');
const { default: SellPage } = await import('../../pages/SellPage');
const { Route, Routes } = await import('react-router-dom');
const { ThemeProvider } = await import('../../context/ThemeContext');

const pack = (id: string, label: string, grams: number | null, amount: number, available = true) =>
  ({ id, label, grams, price_amount: amount, price_currency: 'USD', price_usd: amount, available });
/** A tea as the public product list gives it. */
const tea = (seller: string, id: string, extra: object = {}): InventoryItem => publicProductToInventoryItem(normalizeProduct({
  id, slug: id, type: 'Sheng Puer', form: 'Cake', product_name: 'Spring cake', given_name: 'Hill Wind', year: 2012, status: 'Active',
  stock_grams: 0, is_public: 1,
  seller: { slug: seller.toLowerCase(), name: seller, person_slug: null, ships_to: ['US', 'CA'], ships_from: 'US' },
  packs: [pack(`${id}-a`, '50g', 50, 20), pack(`${id}-b`, 'Whole cake', 357, 120.5)],
  ...extra,
}));
const put = (item: InventoryItem, size = 0) => useAppStore.getState().addSellerLine(sellerLine(item, item.seller!, item.packs![size]));
const draw = (what: React.ReactNode, client = new QueryClient()) => renderToStaticMarkup(
  <ThemeProvider><HelmetProvider><QueryClientProvider client={client}><MemoryRouter initialEntries={['/sell/abc']}>{what}</MemoryRouter></QueryClientProvider></HelmetProvider></ThemeProvider>,
);

beforeEach(() => useAppStore.setState({ sellerCart: [], sentToSeller: [], shipCountry: null, cartSeller: null, publicCart: [] }));

describe('the cart with teas from people who sell here themselves', () => {
  it('keeps one order per seller, and adds up what is taken twice', () => {
    put(tea('Leafroom', 'one'));
    put(tea('Hillside', 'two'));
    put(tea('Leafroom', 'one'));
    put(tea('Leafroom', 'one'), 1);
    const orders = sellerOrders(useAppStore.getState().sellerCart);
    expect(orders.map(order => [order.seller.name, order.lines.map(line => `${line.quantity} ${line.label}`)]))
      .toEqual([['Leafroom', ['2 50g', '1 Whole cake']], ['Hillside', ['1 50g']]]);
    expect(itemsInCart(useAppStore.getState())).toBe(3);
    // The cart opens on the seller just added from.
    expect(useAppStore.getState().cartSeller).toBe('leafroom');
  });

  it('clears one seller once paid and leaves the others', () => {
    put(tea('Leafroom', 'one'));
    put(tea('Hillside', 'two'));
    useAppStore.getState().markSentToSeller('leafroom');
    useAppStore.getState().clearSellerOrder('leafroom');
    expect(useAppStore.getState().sellerCart.map(line => line.seller.slug)).toEqual(['hillside']);
    expect(useAppStore.getState().sentToSeller).toEqual([]);
  });

  it('says who sells it, asks for nothing but a country, and leads to their checkout', () => {
    put(tea('Leafroom', 'one'), 1);
    useAppStore.setState({ shipCountry: 'US' });
    const [order] = sellerOrders(useAppStore.getState().sellerCart);
    const page = draw(<SellerOrder order={order} isOpen onClose={() => {}} />);
    expect(page).toContain('You pay at their checkout');
    expect(page).toContain('$120.50');
    expect(page).toContain('Go to Leafroom’s checkout');
    expect(page).toContain('Ships to the United States.');
    expect(page).not.toMatch(/name="(name|email|phone|address)"|PayPal/i);
  });

  it('does not lead to a checkout that will not send it there', () => {
    put(tea('Leafroom', 'one'));
    useAppStore.setState({ shipCountry: 'ID' });
    const [order] = sellerOrders(useAppStore.getState().sellerCart);
    const page = draw(<SellerOrder order={order} isOpen onClose={() => {}} />);
    expect(page).toContain('Leafroom ships only to the United States and Canada.');
    expect(page).toMatch(/<button[^>]*disabled=""[^>]*>(?:<[^>]+>)*Go to Leafroom/);
  });
});

describe('a seller’s store', () => {
  // The shop reads its tab from the address as it opens.
  beforeEach(() => { vi.stubGlobal('window', { location: { search: '', pathname: '/store/leafroom', origin: 'https://www.teajia.com' } }); return () => { vi.stubGlobal('window', undefined); }; });
  const onSale = { stock_grams: 407, piece_weight_g: 50, exact_pack_price_usd: 20, sold_in_whole_units: 1, retail_price_per_gram_usd: 0.4 };
  const teas = [tea('Leafroom', 'one', { ...onSale, image_url: 'https://media.teajia.co/one.jpg' }), tea('Leafroom', 'two', { ...onSale, given_name: 'Low Cloud', packs: [pack('two-a', '10g sample', 10, 12), pack('two-b', '100g', 100, 47.5)] })];
  const store = () => {
    const client = new QueryClient();
    client.setQueryData(['storefront', 'store', 'leafroom'], { id: 'l', slug: 'leafroom', name: 'Leafroom', people: [], seller: { slug: 'leafroom', name: 'Leafroom', personSlug: null, shipsTo: ['US'], shipsFrom: 'US' } });
    client.setQueryData(['storefront', 'products', 'leafroom'], teas);
    return client;
  };
  /** Everything from the bar down, without what a page numbers for itself. */
  const fromTheBar = (page: string) => page.slice(page.indexOf('data-testid="shop-bar"')).replace(/_R_\w+_/g, '').replace(/(<\/div>)+$/, '');

  it('is the shop’s own page with their teas in it, so a change to the shop reaches it too', () => {
    const theirs = draw(<Storefront slug="leafroom" onAddToCart={() => {}} onCartClick={() => {}} />, store());
    const shop = draw(<Shop teaInventory={teas} teawareInventory={[]} onAddToCart={() => {}} onCartClick={() => {}} />, store());
    expect(theirs).toContain('Leafroom</h1>');
    expect(theirs).toContain('Ships only to the United States.');
    expect(fromTheBar(theirs)).toContain('Low Cloud');
    expect(fromTheBar(theirs)).toBe(fromTheBar(shop));
  });

  it('prices the size nearest the weight the shop is set to, to the cent, and shows their photograph', () => {
    const page = draw(<Storefront slug="leafroom" onAddToCart={() => {}} />, store());
    expect(page).toContain('Add 50g of Hill Wind to cart');
    expect(page).toContain('Add 10g of Low Cloud to cart');
    expect(page).toContain('$12<');
    expect(page).toContain('/api/media/one.jpg');
  });
});

describe('a seller’s tea', () => {
  it('leads back to their store', () => {
    expect(shelfOf(tea('Leafroom', 'one'), 'another')).toBe('/store/leafroom');
    expect([shelfOf({}, 'another'), shelfOf({})]).toEqual(['/shop?store=another', '/shop']);
  });
  it('has its own page, with no store of the house in the address', () => {
    expect(buildPublicProductHref(tea('Leafroom', 'one'))).toBe('/shop/product/one');
  });
  it('says who sells it and whether it reaches the buyer, before anything is added', () => {
    useAppStore.setState({ shipCountry: 'CA' });
    const page = draw(<SellerPanel item={tea('Leafroom', 'one')} />);
    expect(page).toContain('href="/store/leafroom"');
    expect(page).toContain('Ships to Canada from the United States.');
  });
  it('says it plainly when a seller sends to few places', () => {
    useAppStore.setState({ shipCountry: 'ID' });
    const only = tea('Leafroom', 'one', { seller: { slug: 'leafroom', name: 'Leafroom', ships_to: ['US'], ships_from: 'US' } });
    expect(draw(<SellerPanel item={only} />)).toContain('Leafroom ships only to the United States.');
    useAppStore.setState({ shipCountry: 'US' });
    expect(draw(<SellerPanel item={only} />)).toContain('Ships to the United States.');
  });
  it('leaves a shop that names no country to its own checkout', () => {
    expect(sellerShipsTo({ shipsTo: [] }, 'ID')).toBe(true);
    expect(sellerShipsTo({ shipsTo: ['US'] }, 'ID')).toBe(false);
  });
  it('shows the money the seller is paid in', () => {
    expect([sellerMoney(30, 'USD'), sellerMoney(42.5, 'AUD')]).toEqual(['$30', 'A$42.50']);
  });
  it('is nobody’s but the house’s when it names no seller', () => {
    const own = publicProductToInventoryItem(normalizeProduct({ id: 'h', type: 'Red', form: 'Loose', product_name: 'House red', status: 'Active' }));
    expect(own.seller).toBeUndefined();
    expect(draw(<SellerPanel item={own} />)).toBe('');
  });
});

describe('a seller’s private page', () => {
  const page = {
    name: 'Leafroom', web_address: 'leafroom.teajia.com', stage: 'choosing', paused: false,
    shop: { address: 'leafroom.example', name: 'Leafroom', currency: 'USD', last_read: '2026-11-10 10:00:00', trouble: null },
    ships_from: 'US', ships_to: ['US'], ships_limited: true, photos_coming: 12, not_teas: [{ id: 'x', name: 'Gift card' }],
    teas: [
      { id: 'a', given_name: 'Hill Wind', product_name: 'Hill Wind', type: 'Sheng Puer', year: 2012, image_url: null, description: 'Soft.', picked: true, approved: false, gap: null, original_name: 'HILL WIND!!', original_words: 'Soft.', health_words: [], packs: [{ label: '50g', grams: 50, price_amount: 20, price_currency: 'USD', available: 1 }] },
      { id: 'b', given_name: 'Six teas', product_name: 'Six teas', type: 'Sheng Puer', year: null, image_url: null, description: null, picked: true, approved: false, gap: 'weight', original_name: 'Six teas', original_words: '', health_words: [], packs: [{ label: '25g each', grams: null, price_amount: 60, price_currency: 'USD', available: 1 }] },
    ],
    person: { slug: 'ann', name: 'Ann', story: null, portrait_url: null, voice_clip_url: null },
    share: { offered: null as number | null, agreed: null as number | null, agreed_at: null as string | null },
    alerts: { address: 'https://api.example/hook', key_saved: false, last_heard: null },
    sales: { currency: 'USD', orders: [] as object[], invoices: [], not_invoiced: 0 },
  };
  const open = (change: object = {}) => {
    const client = new QueryClient();
    client.setQueryData(['seller-page', 'abc'], 'gone' in change ? null : { ...page, ...change });
    return draw(<Routes><Route path="/sell/:token" element={<SellPage />} /></Routes>, client);
  };

  it('asks only for what is missing, and leaves the share blank until it is set', () => {
    const drawn = open();
    expect(drawn).toContain('Nobody else can see this.');
    expect(drawn).toContain('How many teas are in the set');
    expect(drawn).toContain('Teajia has not set the share yet.');
    expect(drawn).not.toMatch(/Agree to/);
    expect(drawn).toContain('Your own address here will be');
    expect(drawn).toContain('You can skip this and still sell.');
    expect(drawn).toContain('12 of your photographs are still on their way in, a few at a time while this page is open.');
    expect(drawn).toContain('Through Teajia your teas go only to the United States for now.');
  });
  it('says the teas are on their way before it asks for anything', () => {
    const drawn = open({ shop: { address: 'leafroom.example', name: '', currency: 'USD', last_read: null, trouble: null }, teas: [] });
    expect(drawn).toContain('Your teas are coming in.');
    expect(drawn).not.toContain('Teajia has not set the share yet.');
  });
  it('shows the share to agree once it is set', () => {
    const drawn = open({ share: { offered: 7, agreed: null, agreed_at: null } });
    expect(drawn).toContain('Agree to 7%');
    expect(drawn).toContain('Shipping, tax, discounts and refunds are not counted.');
  });
  it('shows what sold once open, and no buyer', () => {
    const drawn = open({
      stage: 'open', share: { offered: 7, agreed: 7, agreed_at: '2026-01-02 00:00:00' },
      sales: { currency: 'USD', not_invoiced: 7, invoices: [], orders: [{ order_number: '#1', ordered_at: '2026-01-05T00:00:00Z', month: '2026-01', teas: [{ name: 'Hill Wind', quantity: 2 }], tea_total: 100, refunded: 0, rate_percent: 7, share: 7 }] },
    });
    expect(drawn).toContain('2 × Hill Wind');
    expect(drawn).toContain('$7 at 7%');
    expect(drawn).toContain('owed to Teajia, not invoiced yet');
  });
  it('says so when the link is not open', () => {
    expect(open({ gone: true })).toContain('This link is not open');
  });
});
