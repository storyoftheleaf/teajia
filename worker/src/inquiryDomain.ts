import { quoteGrams, sellUnitOf, warePieceUsd, wholePieceOf } from '../../src/lib/teaPricing';
import { canonicalCurrency, isoCurrencyCode } from '../../src/lib/currency';

const TRACKING_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

export function inquiryEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function inquiryPhone(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[+\d\s().-]+$/.test(value.trim())) return null;
  return value.replace(/\D/g, '').length >= 7 ? value.trim() : null;
}

export function inquiryPacking(item: Record<string, any>): { packGrams: number; packs: number } | null {
  const packGrams = item.packGrams ?? item.quantityGrams ?? item.qty;
  const packs = item.packs ?? 1;
  if (!Number.isInteger(packGrams) || packGrams <= 0 || packGrams > 9999
    || !Number.isInteger(packs) || packs < 1 || packs > 99
    || (item.quantityGrams != null && packGrams * packs !== item.quantityGrams)) return null;
  return { packGrams, packs };
}

export function inquiryPackingLabel(item: Record<string, any>): string {
  const packing = inquiryPacking(item);
  if (!packing) return '';
  const amount = item.category === 'ware' ? `${packing.packGrams} pcs` : `${packing.packGrams} g`;
  return packing.packs > 1 ? `${packing.packs} × ${amount}` : amount;
}

/** Use the shop's current catalogue and its shared pack arithmetic, never a client price. */
export function quoteInquiryLine(item: Record<string, any>, product: Record<string, any>): number {
  const packing = inquiryPacking(item);
  if (!packing) throw new Error('Invalid pack quantity');
  const isWare = product.type === 'Teaware';
  const exactPackPrice = product.personal_offer_pack_price_usd;
  if (exactPackPrice != null) {
    if (packing.packGrams !== product.piece_weight_g || packing.packs !== 1) throw new Error('Choose one pack at the offered weight.');
    return Number(exactPackPrice);
  }
  const rawPrice = isWare
    ? (product.fixed_retail_price_usd ?? product.retail_price_per_gram_usd)
    : product.retail_price_per_gram_usd;
  if (rawPrice == null) throw new Error('Product price is unavailable');
  const price = Number(rawPrice);
  if (!Number.isFinite(price) || price < 0) throw new Error('Product price is unavailable');
  // A piece is charged at the whole-dollar figure the shop shows for it.
  if (isWare) return warePieceUsd(price) * packing.packGrams * packing.packs;
  const unit = sellUnitOf(product.form ?? undefined, product.piece_weight_g ?? undefined, Boolean(product.sold_in_whole_units));
  if (unit && packing.packGrams % unit.grams !== 0) throw new Error('This tea must be ordered in whole units');
  const whole = unit ?? wholePieceOf(product.form ?? undefined, product.piece_weight_g ?? undefined);
  return Math.ceil(quoteGrams(price, packing.packGrams, { wholePieceGrams: whole?.grams }).totalUsd) * packing.packs;
}

/**
 * Caps on what an unauthenticated caller may file.
 *
 * A line used to be forced to name a real product, and that requirement was
 * doing double duty as the anti-junk gate. Custom lines exist now, so the gate
 * is stated properly instead: a bounded number of lines, a bounded name, and a
 * bounded note.
 */
export const INQUIRY_MAX_ITEMS = 50;
export const INQUIRY_MAX_ITEM_NAME = 120;
export const INQUIRY_MAX_NOTE = 2000;

/**
 * Caps on the fields that are shared or free text, on either branch
 * (cart checkout or the advise-page consult form). Nothing here was capped
 * before the audit that found a 2 MB consult message stored in full: these
 * numbers give real use generous headroom (the consult form's own copy asks
 * for "a few sentences") without leaving a field open to abuse.
 */
export const INQUIRY_MAX_NAME = 200;
export const INQUIRY_MAX_CONTACT = 200;
export const INQUIRY_MAX_REF_NUMBER = 100;
export const INQUIRY_MAX_LOCATION = 200;
export const INQUIRY_MAX_PHONE = 50;
export const INQUIRY_MAX_VISION = 4000;
export const INQUIRY_MAX_REFERRAL = 200;
export const INQUIRY_MAX_INTERESTS = 12;
export const INQUIRY_MAX_INTEREST_LABEL = 80;

/** RFC 5321's own ceiling on a full email address, applied to the newsletter form too. */
export const NEWSLETTER_MAX_EMAIL = 254;

/**
 * A pre-read cap on the whole request body, checked from the Content-Length
 * header before the body is parsed into memory at all. The per-field caps
 * above still run after parsing and are the real gate on what gets stored;
 * this one exists so a request that lies about being small cannot make the
 * worker read a multi-megabyte body into memory just to find that out. Set
 * with real headroom above the worst legitimate payload (a full cart of
 * INQUIRY_MAX_ITEMS lines, or the consult form's longest fields), not tight
 * to it, because it only needs to catch abuse, not shave bytes off a normal
 * request.
 */
export const INQUIRY_MAX_REQUEST_BYTES = 32 * 1024;
export const NEWSLETTER_MAX_REQUEST_BYTES = 4 * 1024;

/** A field over its cap, named so the caller can say which one. Null when fine. */
export function inquiryFieldTooLong(field: string, value: string, max: number): string | null {
  return value.length > max ? `${field} may be at most ${max} characters` : null;
}

export interface NormalizedCartInquiry {
  storeSlug: string;
  trackingToken: string;
  refNumber: string;
  items: unknown[];
  itemsJson: string;
  totalUsd: number;
  currency: string;
}

export type CartInquiryNormalization =
  | { ok: true; value: NormalizedCartInquiry }
  | { ok: false; error: string };

export function isValidTrackingToken(value: unknown): value is string {
  return typeof value === 'string' && TRACKING_TOKEN_PATTERN.test(value);
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => stableValue(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, stableValue(item)]),
    );
  }
  return value;
}

function stableJson(value: unknown): string {
  return JSON.stringify(stableValue(value));
}

export async function inquiryRequestFingerprint(input: {
  accountId: string;
  storeSlug: string;
  refNumber: string;
  name: string;
  contact: string;
  location: string;
  deliveryAddress?: string;
  pickupRequested?: boolean;
  usShippingPostcode?: string;
  deliveryCountry?: 'US';
  notes: string;
  itemsJson: string;
  totalUsd: number;
  currency: string;
}): Promise<string> {
  return sha256Hex(stableJson({
    accountId: input.accountId,
    storeSlug: input.storeSlug,
    refNumber: input.refNumber,
    name: input.name.trim(),
    contact: input.contact.trim(),
    location: input.location.trim(),
    ...(input.deliveryCountry ? { deliveryCountry: input.deliveryCountry } : {}),
    ...(input.usShippingPostcode ? { usShippingPostcode: input.usShippingPostcode } : {}),
    ...(input.pickupRequested ? { pickupRequested: true } : {}),
    ...(input.deliveryAddress ? { deliveryAddress: input.deliveryAddress } : {}),
    notes: input.notes.trim(),
    items: JSON.parse(input.itemsJson),
    totalUsd: input.totalUsd,
    currency: input.currency,
  }));
}

export function normalizeCartInquiry(body: Record<string, unknown>): CartInquiryNormalization {
  const storeSlug = typeof body.store_slug === 'string' ? body.store_slug.trim() : '';
  if (!storeSlug) return { ok: false, error: 'Store is required' };

  if (!isValidTrackingToken(body.tracking_token)) {
    return { ok: false, error: 'Tracking token must be 32-128 base64url characters' };
  }

  const refNumber = typeof body.ref_number === 'string' ? body.ref_number.trim() : '';
  if (!refNumber) return { ok: false, error: 'Order reference is required' };
  const refNumberError = inquiryFieldTooLong('Order reference', refNumber, INQUIRY_MAX_REF_NUMBER);
  if (refNumberError) return { ok: false, error: refNumberError };
  // The reference is printed in the subject of the mail the shop sends to
  // whatever address the caller gave. It is a code the site makes
  // (TJ-20261216-1A2B3C4D), so it is held to a code's letters: no spaces, no
  // links, nothing a stranger could use to write that subject line themselves.
  if (!/^[A-Za-z0-9_-]+$/.test(refNumber)) return { ok: false, error: 'Order reference is not valid' };

  const totalUsd = Number(body.total_estimate_usd ?? body.total_usd);
  if (!Number.isFinite(totalUsd) || totalUsd < 0) {
    return { ok: false, error: 'Total must be a finite nonnegative number' };
  }

  const itemsRaw = body.items_json ?? body.items;
  let items: unknown;
  try {
    items = typeof itemsRaw === 'string' ? JSON.parse(itemsRaw) : itemsRaw;
  } catch {
    return { ok: false, error: 'Items must be valid JSON' };
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, error: 'Items are required' };
  }
  if (items.length > INQUIRY_MAX_ITEMS) {
    return { ok: false, error: `An order may carry at most ${INQUIRY_MAX_ITEMS} items` };
  }
  for (const item of items) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Every item must be a valid cart line' };
    }
    const line = item as Record<string, unknown>;
    if (!inquiryPacking(line)) return { ok: false, error: 'Every item must have valid pack quantities' };
    if (typeof line.name !== 'string' || !line.name.trim()
      || (line.category !== 'tea' && line.category !== 'ware')
      || typeof line.quantityGrams !== 'number' || !Number.isFinite(line.quantityGrams) || line.quantityGrams <= 0
      || typeof line.pricePerGram !== 'number' || !Number.isFinite(line.pricePerGram) || line.pricePerGram < 0
      || typeof line.totalPrice !== 'number' || !Number.isFinite(line.totalPrice) || line.totalPrice < 0) {
      return { ok: false, error: 'Every item must be a valid cart line' };
    }
    if (line.name.trim().length > INQUIRY_MAX_ITEM_NAME) {
      return { ok: false, error: `An item name may be at most ${INQUIRY_MAX_ITEM_NAME} characters` };
    }
    // Two kinds of line. A catalogue line names a product the store sells and
    // is checked against the catalogue by the caller. A custom line is a tea
    // the store does not list yet — a sample poured at a session, something
    // asked for by name — and must SAY it is custom, so a mistyped product id
    // is refused rather than quietly becoming an unpriced custom line.
    if (line.custom === true) {
      if (line.id !== undefined && line.id !== null && line.id !== '') {
        return { ok: false, error: 'A custom item must not name a product' };
      }
    } else if (typeof line.id !== 'string' || !line.id.trim()) {
      return { ok: false, error: 'Every item must be a valid cart line' };
    }
    if (line.storeSlug !== storeSlug) {
      return { ok: false, error: 'Every item must belong to the requested store' };
    }
  }

  /* Read through the shop's one alias map, so a client that sends the shop's
     own key ('Yuan', 'NT') is stored as the ISO code rather than refused. An
     unrecognised spelling that is not already three letters is still refused:
     isoCurrencyCode answers USD for those, and money must never become dollars
     by default. */
  const spelled = typeof body.currency === 'string' ? canonicalCurrency(body.currency) : null;
  const currency = spelled ? isoCurrencyCode(spelled) : '';
  if (!spelled || !/^[A-Z]{3}$/.test(currency) || (currency === 'USD' && spelled.toUpperCase() !== 'USD')) {
    return { ok: false, error: 'Currency must be a three-letter code' };
  }

  return {
    ok: true,
    value: {
      storeSlug,
      trackingToken: body.tracking_token,
      refNumber,
      items,
      itemsJson: stableJson(items),
      totalUsd,
      currency,
    },
  };
}

/**
 * What to say when a basket names a tea the shop no longer offers.
 *
 * The basket lives in the reader's browser, so a tea can sell out or be taken
 * down between the day it was added and the day the order is sent. Refusing
 * with "Store or items not found" left them with a basket that failed every
 * time and no way to tell which line to take out.
 */
export function unavailableLinesMessage(items: unknown[], offeredIds: ReadonlySet<string>): string {
  const names = [...new Set(items
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .filter(item => item.custom !== true && typeof item.id === 'string' && !offeredIds.has(item.id))
    .map(item => String(item.name ?? '').trim().slice(0, INQUIRY_MAX_ITEM_NAME))
    .filter(Boolean))];
  if (names.length === 0) return 'A tea in your order is no longer offered here. Take it out and send the rest.';
  const listed = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return names.length === 1
    ? `${listed} is no longer offered here. Take it out of your order and send the rest.`
    : `${listed} are no longer offered here. Take them out of your order and send the rest.`;
}

/** The product ids among these lines. Custom lines contribute none. */
export function catalogProductIds(items: unknown[]): string[] {
  const ids = items
    .map((item) => (item as Record<string, unknown>)?.id)
    .filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  return [...new Set(ids)];
}

export function redactPublicInquiry(row: Record<string, unknown>) {
  return {
    ref_number: row.ref_number,
    items_json: row.items,
    status: row.status,
    total_estimate_usd: row.total_usd,
    currency: row.currency,
    created_at: row.created_at,
  };
}

/**
 * A basket that holds a tea whose ordering is paused keeps the rest. The
 * paused lines are dropped and named, never allowed to fail the whole order.
 * When nothing is left the caller answers as for an unknown tea.
 */
export function withoutPausedLines(
  value: NormalizedCartInquiry,
  pausedIds: ReadonlySet<string>,
): { value: NormalizedCartInquiry; dropped: string[] } {
  if (pausedIds.size === 0) return { value, dropped: [] };
  const idOf = (item: unknown) => (item as Record<string, unknown>)?.id;
  const isPaused = (item: unknown) => typeof idOf(item) === 'string' && pausedIds.has(idOf(item) as string);
  const kept = value.items.filter(item => !isPaused(item));
  const dropped = [...new Set(value.items.filter(isPaused).map(item => idOf(item) as string))];
  if (dropped.length === 0) return { value, dropped };
  const droppedTotal = value.items.filter(isPaused)
    .reduce<number>((sum, item) => sum + Number((item as Record<string, unknown>).totalPrice || 0), 0);
  return {
    value: {
      ...value,
      items: kept,
      itemsJson: stableJson(kept),
      totalUsd: Math.max(0, Math.round((value.totalUsd - droppedTotal) * 100) / 100),
    },
    dropped,
  };
}
