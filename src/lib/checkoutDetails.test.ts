import { describe, expect, it, vi, afterEach } from 'vitest';
import { checkoutDestination, checkoutLocation, emptyCheckoutDetails, readCheckoutDetails, validateCheckoutDetails } from './checkoutDetails';
import { formatUsShippingAddress, usStateCode, validateUsShippingAddress } from './usShippingAddress';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const customer = { ...emptyCheckoutDetails(true), name: 'Ayu', contact: 'ayu@example.com', address: '12 Test Lane Apt 3', location: 'Los Angeles', state: 'CA', postcode: '90012' };

describe('guest delivery and reply details', () => {
  it('defaults the flagship to US shipping and requires a complete address', () => {
    expect(emptyCheckoutDetails(true)).toMatchObject({ country: 'United States', delivery: 'international' });
    expect(validateCheckoutDetails(customer, 'website', true)).toEqual({});
    expect(checkoutLocation(customer)).toBe('Los Angeles, CA 90012, United States');
    expect(validateCheckoutDetails({ ...customer, address: '', state: '', postcode: '' }, 'website', true)).toMatchObject({ address: expect.any(String), state: expect.any(String), postcode: expect.any(String) });
  });
  it('asks for no shipping address for explicitly requested pickup', () => {
    const pickup = { ...customer, address: '', location: '', state: '', postcode: '', delivery: 'bali-pickup' as const };
    expect(validateCheckoutDetails(pickup, 'website', true)).toEqual({});
    expect(checkoutLocation(pickup)).toBe('Pickup requested in Bali, Indonesia');
  });
  it('uses the shopper’s currency, language or time zone for the first Bali order only', () => {
    const options = Intl.DateTimeFormat().resolvedOptions();
    const clock = vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions');
    clock.mockReturnValue({ ...options, timeZone: 'America/Los_Angeles' });
    vi.stubGlobal('window', { navigator: { language: 'en-US' } });
    expect(readCheckoutDetails(true, null, 'USD').delivery).toBe('international');
    expect(readCheckoutDetails(true, null, 'IDR').delivery).toBe('bali-gosend');
    for (const language of ['id', 'id-ID', 'en-ID']) {
      vi.stubGlobal('window', { navigator: { language } });
      expect(readCheckoutDetails(true, null, 'USD').delivery).toBe('bali-gosend');
    }
    vi.stubGlobal('window', { navigator: { language: 'en-US' } });
    clock.mockReturnValue({ ...options, timeZone: 'Asia/Makassar' });
    expect(readCheckoutDetails(true, null, 'USD').delivery).toBe('bali-gosend');
    expect(readCheckoutDetails(false, null, 'IDR').delivery).toBe('international');
  });
  it('keeps a saved delivery choice for retry without restoring a pin or street address', () => {
    for (const delivery of ['international', 'bali-gosend', 'bali-pickup']) {
      vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ ...customer, delivery, dropoff: 'private pin' }) });
      expect(readCheckoutDetails(true, null, 'IDR')).toMatchObject({ delivery, address: '', dropoff: '' });
      expect(readCheckoutDetails(false, null, 'IDR').delivery).toBe('international');
    }
  });
  it('asks for a GoSend area, one private destination and a reply address', () => {
    const details = { ...emptyCheckoutDetails(true), name: customer.name, contact: customer.contact, delivery: 'bali-gosend' as const, baliArea: 'Ubud, Bali, Indonesia' };
    for (const baliArea of ['', 'Rp10.000', 'a private pin']) {
      expect(validateCheckoutDetails({ ...details, baliArea, dropoff: 'Sample address' }, 'website', true)).toHaveProperty('baliArea');
    }
    expect(validateCheckoutDetails(details, 'website', true)).toEqual({ dropoff: expect.stringContaining('map pin') });
    for (const dropoff of ['   ', '12', 'a'.repeat(501)]) {
      expect(validateCheckoutDetails({ ...details, dropoff }, 'website', true)).toHaveProperty('dropoff');
    }
    for (const dropoff of ['Jl. Test 45, Ubud', 'https://maps.example.test/pin']) {
      expect(validateCheckoutDetails({ ...details, dropoff }, 'website', true)).toEqual({});
      expect(validateCheckoutDetails({ ...details, dropoff, contact: '' }, 'whatsapp', true)).toHaveProperty('contact');
    }
  });
  it('restores only a listed GoSend area, never a saved pin or a buyer-entered fare', () => {
    for (const baliArea of ['Lovina, Bali, Indonesia', 'Other area, Bali, Indonesia', 'Canggu, Bali, Indonesia', 'Rp1']) {
      vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ ...customer, delivery: 'bali-gosend', baliArea, dropoff: 'private pin', fare_idr: 1 }) });
      const details = readCheckoutDetails(true);
      expect(details.baliArea).toBe(baliArea === 'Rp1' ? '' : baliArea);
      expect(details.dropoff).toBe('');
      expect(readCheckoutDetails(false).baliArea).toBe('');
      if (baliArea !== 'Rp1') {
        const retry = { ...details, dropoff: 'Sample address' };
        expect(validateCheckoutDetails(retry, 'website', true)).toEqual({});
        expect(checkoutDestination(retry, true)).toStrictEqual({ bali_method: 'gosend', customer_location: baliArea, delivery_address: retry.dropoff });
      }
    }
  });
  it('never sends hidden address fields after switching among US, GoSend and pickup', () => {
    const entered = { ...customer, dropoff: '  https://maps.example.test/pin  ', baliArea: 'Sanur, Bali, Indonesia' };
    expect(checkoutDestination({ ...entered, delivery: 'bali-gosend' }, true)).toStrictEqual({
      bali_method: 'gosend', customer_location: 'Sanur, Bali, Indonesia', delivery_address: entered.dropoff.trim(),
    });
    expect(checkoutDestination({ ...entered, delivery: 'bali-pickup' }, true)).toStrictEqual({
      bali_method: 'pickup', customer_location: 'Pickup requested in Bali, Indonesia',
    });
    expect(checkoutDestination(entered, true)).toStrictEqual({
      customer_location: 'Los Angeles, CA 90012, United States', delivery_country: 'US', us_shipping_postcode: '90012',
      delivery_city: 'Los Angeles', delivery_state: 'CA', delivery_address: customer.address,
    });
  });
  it('requires an email for website orders and a number for WhatsApp', () => {
    expect(validateCheckoutDetails({ ...customer, contact: '+62 812 3456 7890' }, 'website').contact).toBeTruthy();
    expect(validateCheckoutDetails(customer, 'whatsapp').contact).toBeTruthy();
    expect(validateCheckoutDetails({ ...customer, contact: '+62 812 3456 7890' }, 'whatsapp')).toEqual({});
  });
  it('never lets an order through without a contact, or with a number that has no country', () => {
    for (const channel of ['whatsapp', 'website'] as const) {
      expect(validateCheckoutDetails({ ...customer, contact: '' }, channel, true).contact).toBeTruthy();
      expect(validateCheckoutDetails({ ...customer, contact: '   ' }, channel, true).contact).toBeTruthy();
    }
    expect(validateCheckoutDetails({ ...customer, contact: '08123456789' }, 'whatsapp', true).contact).toContain('country');
    expect(validateCheckoutDetails({ ...customer, contact: '+1201' }, 'whatsapp', true).contact).toBeTruthy();
  });
  it('preserves other stores’ destination choices', () => {
    const overseas = { ...customer, country: 'Australia', state: '', location: 'Perth', postcode: '6000' };
    expect(validateCheckoutDetails(overseas, 'website')).toEqual({});
    expect(checkoutLocation(overseas)).toBe('Perth 6000, Australia');
    expect(validateCheckoutDetails(overseas, 'website', true).country).toBeTruthy();
  });
  it('normalizes old saved flagship delivery choices without assuming pickup', () => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ delivery: 'bali-delivery', country: 'Indonesia' }) });
    expect(readCheckoutDetails(true)).toMatchObject({ country: 'United States', delivery: 'international' });
  });
  it('ignores malformed saved field types and blocked browser storage', () => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ name: 42, contact: null, notes: [], delivery: 'free' }) });
    expect(readCheckoutDetails(true)).toEqual(emptyCheckoutDetails(true));
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(readCheckoutDetails(true)).toEqual(emptyCheckoutDetails(true));
  });
  it('reads a state by its whole name or its code, and never cuts a name to two letters', () => {
    // Autofill gives the whole name; the first two letters of each of these is another state.
    for (const [name, code] of [['Maine', 'ME'], ['alaska', 'AK'], ['Arizona', 'AZ'], ['Missouri', 'MO'], ['Nevada', 'NV'], ['Virginia ', 'VA'], ['New  York', 'NY'], ['Washington, D.C.', 'DC'], ['tx', 'TX']]) {
      expect(usStateCode(name), name).toBe(code);
    }
    expect(usStateCode('Main')).toBeNull();
    const maine = { ...customer, location: 'Portland', state: 'Maine', postcode: '04101' };
    expect(validateCheckoutDetails(maine, 'website', true)).toEqual({});
    expect(checkoutLocation(maine)).toBe('Portland, ME 04101, United States');
    expect(formatUsShippingAddress({ street: maine.address, city: maine.location, state: maine.state, postcode: maine.postcode })).toContain('Portland, ME 04101');
  });
  it('stores unambiguous postal lines and rejects invalid states and ZIPs', () => {
    expect(formatUsShippingAddress({ street: customer.address, city: customer.location, state: 'ca', postcode: '90012-1234' })).toBe('12 Test Lane Apt 3\nLos Angeles, CA 90012-1234\nUnited States');
    expect(validateUsShippingAddress({ street: '12 Test', city: 'LA\nUS', state: 'ZZ', postcode: '123' })).toMatchObject({ location: expect.any(String), state: expect.any(String), postcode: expect.any(String) });
  });
});
