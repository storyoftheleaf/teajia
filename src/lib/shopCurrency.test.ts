import { beforeEach, describe, expect, it, vi } from 'vitest';

const entries = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => entries.get(key) ?? null,
  setItem: (key: string, value: string) => entries.set(key, value),
  removeItem: (key: string) => entries.delete(key),
});
vi.stubGlobal('window', { localStorage: globalThis.localStorage });
const { useAppStore } = await import('./store');
const { firstVisitCurrency } = await import('./firstVisitCurrency');

describe('first shop currency', () => {
  beforeEach(() => {
    entries.clear();
    useAppStore.setState({ currency: 'USD', hasCurrencyPreference: false });
  });
  it('starts a new Bali shopper in Indonesia in rupiah, and elsewhere in dollars', () => {
    expect(firstVisitCurrency('Asia/Makassar')).toBe('IDR');
    expect(firstVisitCurrency('Asia/Jakarta')).toBe('IDR');
    expect(firstVisitCurrency('America/Los_Angeles')).toBe('USD');
    expect(firstVisitCurrency(undefined)).toBe('USD');
  });
  it('answers the same whichever page opens first', () => {
    useAppStore.getState().initializeShopCurrency('teajia-bali');
    const first = useAppStore.getState().currency;
    expect(useAppStore.getState().hasCurrencyPreference).toBe(false);
    useAppStore.getState().initializeShopCurrency('teajia-bali');
    expect(useAppStore.getState().currency).toBe(first);
  });
  it('leaves another store currency unchanged', () => {
    useAppStore.getState().initializeShopCurrency('teajia-australia');
    expect(useAppStore.getState().currency).toBe('USD');
  });
  it('keeps a deliberately chosen currency', () => {
    useAppStore.getState().setCurrency('AUD');
    useAppStore.getState().initializeShopCurrency('teajia-bali');
    expect(useAppStore.getState().currency).toBe('AUD');
  });
  it('keeps a picked currency across a reload', async () => {
    entries.set('teajia-storage', JSON.stringify({ state: { currency: 'USD', hasCurrencyPreference: true }, version: 5 }));
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().hasCurrencyPreference).toBe(true);
  });
  it('does not take the default an earlier page saved for a choice', async () => {
    entries.set('teajia-storage', JSON.stringify({ state: { currency: 'USD' }, version: 5 }));
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().hasCurrencyPreference).toBe(false);
    entries.set('teajia-storage', JSON.stringify({ state: { currency: 'AUD' }, version: 5 }));
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().hasCurrencyPreference).toBe(true);
  });
});
