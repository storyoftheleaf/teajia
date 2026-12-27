import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../admin/hooks/useRates', () => ({ useRates: () => ({ data: [] }) }));
vi.mock('../../admin/hooks/useAdminData', () => ({ useRates: () => ({ data: [] }) }));
vi.mock('../../lib/api', () => ({ api: { inquiries: { create: vi.fn() } } }));
// Tea credit (Launch 5) is closed here: nothing to offer at checkout.
vi.mock('../../hooks/useMyTeaCredit', () => ({ useMyTeaCredit: () => ({ enabled: false, data: undefined, isLoading: false, isError: false }) }));
// The order reads the catalogue to price its lines; this file is about the consent box.
vi.mock('../../hooks/useCartCatalogue', () => ({ useCartCatalogue: () => undefined }));

import { MemoryRouter } from 'react-router-dom';
import { PublicCart } from './PublicCart';
import { WhatsAppUpdatesConsent, updateEmailError, updateEmailForRequest } from './WhatsAppUpdatesConsent';

// Adrian, 2026-11-25: WhatsApp updates are agreed by default; unticked, the
// customer may leave an email and the updates go there.
const storage = (saved: Record<string, string>) => {
  const values = new Map([['teajia_cartDetails', JSON.stringify(saved)]]);
  vi.stubGlobal('localStorage', { getItem: (k: string) => values.get(k) ?? null, setItem: () => undefined, removeItem: () => undefined });
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
};
afterEach(() => vi.unstubAllGlobals());

const item = { id: 'tea', name: 'Spring oolong', category: 'tea', storeSlug: 'shop', storeName: 'Shop', quantityGrams: 50, pricePerGram: 0.5, totalPrice: 25 } as never;

describe('WhatsApp order updates at checkout', () => {
  it('opens with the WhatsApp updates box ticked', () => {
    storage({ name: 'Mei', contact: '+14155550100' });
    const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><MemoryRouter><PublicCart storeSlug="shop" storeName="Shop" cart={[item]} isOpen whatsappNumber="+6281339712339"
      onRemoveItem={() => {}} onUpdateQuantity={() => {}} onUpdatePacks={() => {}} onAddItem={() => {}} /></MemoryRouter></QueryClientProvider>);
    const box = html.slice(html.indexOf('data-testid="whatsapp-updates-consent"'));
    expect(box).toMatch(/<input type="checkbox"[^>]*checked=""/);
    expect(box).not.toContain('checkout-update-email');
  });

  it('asks for an email once the box is unticked, and sends it only then', () => {
    const html = renderToStaticMarkup(<WhatsAppUpdatesConsent storeName="Shop" consent={false} onConsent={() => {}} email="" onEmail={() => {}} />);
    expect(html).toContain('Email for order updates (optional)');
    expect(updateEmailForRequest(false, ' mei@example.test ')).toBe('mei@example.test');
    expect(updateEmailForRequest(true, 'mei@example.test')).toBeUndefined();
    expect(updateEmailError(false, 'not-an-email')).toMatch(/Enter an email address/);
    expect(updateEmailError(false, '')).toBeNull();
  });

  it('keeps the email option for local orders without promising separate shipping payments', () => {
    const html = renderToStaticMarkup(<WhatsAppUpdatesConsent storeName="Shop" localOrder consent={false} onConsent={() => {}} email="" onEmail={() => {}} />);
    expect(html).toContain('Send me order and payment updates from Shop on WhatsApp');
    expect(html).toContain('Email for order updates (optional)');
    expect(html).not.toContain('shipping');
  });
});
