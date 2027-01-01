import type { Page } from '../fixtures';
import { FAKE_TOKEN, MOCK_PRODUCTS, injectAuth, mockInventoryApi } from './inventoryMocks';

// A shop owner on an iPhone, with invented people waiting on Your Table and
// teas to put on an invoice. Shared by the specs that measure the phone's bars.

/** An iPhone's clock and home indicator, in CSS pixels. */
export const IPHONE = { width: 393, height: 852, top: 59, bottom: 34 };

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

export const NEEDS = {
  waiting: 4, seat_offers: [], table_moves: [], guest_photos: [], tea_asks: [], tagged: [], who_came: [], restock: [], questions: [],
  buyer_words: [{ invoice_id: 'inv-1', invoice_number: 'INV-00001', name: 'Peggy Quigley', count: 2, since: ago(3) }],
  connect_asks: [{ id: 'ask-1', name: 'Jeggory Pym', since: ago(2) }],
  article_offers: [{ id: 'offer-1', by: 'Yugi Gray', title: 'Brewing by the spring, and why the kettle should sing before you pour', since: ago(1) }],
};

export async function openPhoneShop(page: Page, { width = IPHONE.width, height = IPHONE.height, theme = 'dark' }: { width?: number; height?: number; theme?: 'dark' | 'light' } = {}) {
  await page.setViewportSize({ width, height });
  // Anything not answered below is a read that failed, which every part of
  // these screens leaves out; an empty answer of the wrong shape breaks them.
  await page.context().route('**/api/**', route => {
    // The suite's own stubs for photographs and the reader keep their answers.
    if (/\/api\/(media\/|public\/read\/publish-state$|read\/session$)/.test(route.request().url())) return route.fallback();
    return route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
  await injectAuth(page);
  await page.addInitScript(({ theme }) => {
    localStorage.setItem('teajia_theme', theme);
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 2, state: {
      memberships: [{ account_id: 'acct-bali', account_name: 'Teajia Bali', role: 'owner', slug: 'teajia-bali', bundles: ['stock', 'sell'] }],
      activeAccountId: 'acct-bali', activeUserId: 'test-admin-uid', platformRole: 'platform_owner',
    } }));
  }, { theme });
  await mockInventoryApi(page);
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { token: FAKE_TOKEN } }));
  await page.route('**/api/analytics/**', route => route.fulfill({ status: 404, json: { error: 'Not found' } }));
  await page.route('**/rfm', route => route.fulfill({ json: { top10: [], lapsed: [], new_this_month: [] } }));
  await page.route('**/api/me/needs-you', route => route.fulfill({ json: NEEDS }));
  await page.route('**/api/me/hosting', route => route.fulfill({ json: { doors: ['shop'] } }));
  await page.route('**/api/attention', route => route.fulfill({ json: { items: [], counts: { requests: 0, unpriced: 0, claims: 0, unsent: 0 }, teas: null } }));
  await page.route('**/api/invoices/next-number', route => route.fulfill({ json: { number: 'INV-00009' } }));
  await page.route('**/api/sales/eligible-products', route => route.fulfill({ json: MOCK_PRODUCTS.slice(0, 40).map(tea => ({
    product_id: tea.id, product_name: tea.product_name, owner_id: null, owner_name: null, physical_quantity: tea.stock_grams, held_quantity: 0,
    available_quantity: tea.stock_grams, price_floor: null, grant_id: null, permission_reason: 'account_owner', quantity_unit: 'g',
  })) }));
  // The clock and the home indicator, as an iPhone reports them.
  const phone = await page.context().newCDPSession(page);
  await phone.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: IPHONE.top, topMax: IPHONE.top, bottom: IPHONE.bottom, bottomMax: IPHONE.bottom } } as never);
}
