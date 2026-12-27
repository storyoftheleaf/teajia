import { firstVisitCurrency } from './firstVisitCurrency';
import { goSendArea } from './goSendAreas';
import { usStateCode, validateUsShippingAddress } from './usShippingAddress';
import { internationalWhatsAppNumber } from './whatsappContact';

export type DeliveryChoice = 'bali-gosend' | 'bali-pickup' | 'international';
/** The same shape the server accepts (`inquiryEmail`). */
export const isEmailAddress = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export type ReplyChannel = 'whatsapp' | 'website';

export interface CheckoutDetails {
  name: string;
  contact: string;
  address: string;
  /** Kept separate from a postal address. Neither address goes in browser storage. */
  dropoff: string;
  baliArea: string;
  location: string;
  country: string;
  state: string;
  postcode: string;
  notes: string;
  delivery: DeliveryChoice;
}

export function emptyCheckoutDetails(isBaliStore: boolean): CheckoutDetails {
  return { name: '', contact: '', address: '', dropoff: '', baliArea: '', location: '', country: isBaliStore ? 'United States' : '', state: '', postcode: '', notes: '', delivery: 'international' };
}

export function checkoutDetailsStorageKey(userId: string | null): string {
  return userId ? `teajia_cartDetails:${encodeURIComponent(userId)}` : 'teajia_cartDetails';
}

/** Old saved forms and corrupt browser storage must not break guest checkout. */
export function readCheckoutDetails(isBaliStore: boolean, userId: string | null = null, currency?: string): CheckoutDetails {
  const result = emptyCheckoutDetails(isBaliStore);
  // No location permission. Use the same clock as the shop and honour a
  // shopper who chose rupiah or uses an Indonesian language or region.
  const localBrowser = typeof window !== 'undefined' && (
    /^id(?:-|$)|^[a-z]{2,3}(?:-[a-z]{4})?-ID(?:-|$)/i.test(window.navigator?.language ?? '') || firstVisitCurrency() === 'IDR'
  );
  if (isBaliStore && (currency === 'IDR' || localBrowser)) result.delivery = 'bali-gosend';
  try {
    const saved = JSON.parse(localStorage.getItem(checkoutDetailsStorageKey(userId)) || 'null');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return result;
    for (const key of ['name', 'contact', 'location', 'country', 'state', 'postcode', 'notes'] as const) {
      if (typeof saved[key] === 'string') result[key] = saved[key];
    }
    if (isBaliStore) {
      result.country = 'United States';
      // A saved US destination or local choice takes precedence on a retry.
      // Older free-text Bali destinations were never GoSend requests.
      if (saved.delivery === 'bali-gosend' || saved.delivery === 'bali-pickup') result.delivery = saved.delivery;
      if (saved.delivery === 'bali-gosend') result.baliArea = goSendArea(saved.baliArea)?.location ?? '';
      if (saved.delivery === 'international' && result.state.trim() && result.postcode.trim()) result.delivery = 'international';
    }
  } catch { /* Ordering remains available with blocked or corrupt storage. */ }
  return result;
}

export function isUsDelivery(details: CheckoutDetails): boolean {
  return details.delivery === 'international' && /^(us|usa|united states(?: of america)?)$/i.test(details.country.trim());
}

export function checkoutLocation(details: CheckoutDetails): string {
  if (details.delivery === 'bali-pickup') return 'Pickup requested in Bali, Indonesia';
  if (details.delivery === 'bali-gosend') return goSendArea(details.baliArea)?.location ?? 'Bali, Indonesia';
  const area = [details.location.trim(), ...(isUsDelivery(details) && details.state.trim() ? [usStateCode(details.state) ?? details.state.trim()] : [])].join(', ');
  const place = [area, details.postcode.trim()].filter(Boolean).join(' ');
  return `${place}, ${details.country.trim()}`;
}

/** Only send fields belonging to the selected destination. A buyer can switch
 * back and forth without clearing a postcode or accidentally sharing a pin. */
export function checkoutDestination(details: CheckoutDetails, isBaliStore: boolean) {
  const customer_location = checkoutLocation(details);
  // An older Worker treats pickup:true as an immediate reservation and payment.
  // Send only the new method so an old deployment refuses it without a write.
  if (details.delivery === 'bali-pickup') return { customer_location, bali_method: 'pickup' as const };
  if (details.delivery === 'bali-gosend') return { customer_location, bali_method: 'gosend' as const, delivery_address: details.dropoff.trim() };
  const delivery_address = details.address.trim() || undefined;
  if (!isUsDelivery(details)) return { customer_location, delivery_address };
  const postcode = details.postcode.trim();
  return {
    customer_location, delivery_address, delivery_country: 'US' as const,
    delivery_city: isBaliStore ? details.location.trim() : undefined,
    delivery_state: isBaliStore ? usStateCode(details.state) ?? undefined : undefined,
    us_shipping_postcode: delivery_address && /^\d{5}(-\d{4})?$/.test(postcode) ? postcode : undefined,
  };
}

export function validateCheckoutDetails(details: CheckoutDetails, channel: ReplyChannel, isBaliStore = false): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!details.name.trim()) errors.name = 'Enter your name.';
  const contact = details.contact.trim();
  if (channel === 'website') {
    if (!isEmailAddress(contact)) errors.contact = 'Enter an email address so we can reply.';
  } else if (!contact) {
    // No order is saved without a way to answer it (Adrian, 2026-12-25).
    errors.contact = 'Enter your WhatsApp number so we can reply, or choose Email above.';
  } else if (!internationalWhatsAppNumber(contact)) {
    errors.contact = 'Check your WhatsApp number and choose its country.';
  }
  if (details.delivery === 'bali-pickup') return errors;
  if (details.delivery === 'bali-gosend') {
    if (!goSendArea(details.baliArea)) errors.baliArea = 'Choose your delivery area.';
    const pin = details.dropoff.trim();
    if (pin.length < 3 || pin.length > 500) errors.dropoff = 'Enter your Bali address or paste a map pin.';
    return errors;
  }
  if (!details.location.trim()) errors.location = 'Enter your town or area.';
  if (details.country.trim().length < 2) errors.country = 'Enter the destination country.';
  if (isBaliStore) {
    if (!isUsDelivery(details)) errors.country = 'Choose US shipping, GoSend in Bali or pickup in Ubud.';
    Object.assign(errors, validateUsShippingAddress({ street: details.address, city: details.location, state: details.state, postcode: details.postcode }));
  }
  return errors;
}
