// The one place that speaks to a seller's Shopify shop. Everything else in
// this folder works on the plain shapes below, so a seller on another kind of
// shop is another file like this one and nothing more.
//
// Teas are read and carts are made through Shopify's Storefront API, which
// answers for products and carts with no key at all (seen on the first
// seller's shop, 2026-12-30), so a seller gives an address and nothing else.

import { plainText } from './readTea';

const API_VERSION = '2026-10';
const PRODUCTS_PER_READ = 50;
const MOST_READS = 10;

export interface OutsideShop {
  name: string;
  checkoutHost: string;
  currency: string;
  shipsTo: string[];
  shippingPolicyUrl: string | null;
}
export interface OutsidePack {
  outsideId: string;
  /** The seller's own words for the size: "50 g", "One cake, 357 g". Empty when there is only one. */
  label: string;
  grams: number | null;
  priceAmount: number;
  priceCurrency: string;
  available: boolean;
}
export interface OutsideTea {
  outsideId: string;
  name: string;
  description: string;
  /** The type and collections the shop files it under. */
  filedUnder: string[];
  images: string[];
  packs: OutsidePack[];
}

/** The seller's shop did not answer as asked. `message` is safe to show the owner. */
export class SellerShopError extends Error {
  constructor(readonly code: 'unreachable' | 'refused' | 'nothing_there' | 'cart_refused', message: string) { super(message); }
}

/** "https://www.leaf.example/collections/all" as its host, or null when it is no web address. */
export function shopHost(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const host = value.trim().toLowerCase().replace(/^https?:\/\//, '').split(/[/?#]/)[0];
  if (host.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(host)) return null;
  return host;
}

type Fetcher = typeof fetch;

async function ask<T>(host: string, query: string, variables: Record<string, unknown>, fetcher: Fetcher): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(`https://${host}/api/${API_VERSION}/graphql.json`, {
      method: 'POST',
      // An address that moved is told to the owner, not followed.
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch {
    throw new SellerShopError('unreachable', `${host} did not answer.`);
  }
  const answer = response.ok ? await response.json().catch(() => null) as { data?: T; errors?: unknown } | null : null;
  if (!answer) {
    throw new SellerShopError('nothing_there', `${host} did not answer as a Shopify shop. Try the address ending in .myshopify.com.`);
  }
  if (!answer.data || (Array.isArray(answer.errors) && answer.errors.length)) {
    throw new SellerShopError('refused', `${host} would not share this.`);
  }
  return answer.data;
}

const SHOP_QUERY = `query TeajiaShop {
  shop { name shipsToCountries primaryDomain { host } paymentSettings { currencyCode } shippingPolicy { url } }
}`;

export async function readShop(host: string, fetcher: Fetcher = fetch): Promise<OutsideShop> {
  const { shop } = await ask<{ shop: {
    name: string; shipsToCountries: string[] | null; primaryDomain: { host: string };
    paymentSettings: { currencyCode: string }; shippingPolicy: { url: string } | null;
  } }>(host, SHOP_QUERY, {}, fetcher);
  return {
    name: shop.name,
    checkoutHost: shop.primaryDomain.host.toLowerCase(),
    currency: shop.paymentSettings.currencyCode,
    shipsTo: [...new Set((shop.shipsToCountries ?? []).filter(code => /^[A-Z]{2}$/.test(code)))].sort(),
    shippingPolicyUrl: shop.shippingPolicy?.url ?? null,
  };
}

// Nested lists multiply what a read costs, and a shop caps it, so a tea is
// read with a page's worth of photographs and sizes and no more. How many are
// left is not asked: a shop only tells that to a key with leave to know, and the
// cart itself says when there are fewer than were wanted. Neither is who the
// shop buys from, which it may well file under "vendor": a tea's source stays
// with the person who found it.
const PRODUCT_FIELDS = `
      id title descriptionHtml productType
      collections(first: 3) { nodes { title } }
      images(first: 8) { nodes { url } }
      variants(first: 10) { nodes {
        id title availableForSale price { amount currencyCode }
      } }`;
const PRODUCTS_QUERY = `query TeajiaTeas($first: Int!, $after: String) {
  products(first: $first, after: $after, sortKey: ID) {
    pageInfo { hasNextPage endCursor }
    nodes {${PRODUCT_FIELDS}
    }
  }
}`;
const PRODUCT_QUERY = `query TeajiaOneTea($id: ID!) { product(id: $id) {${PRODUCT_FIELDS}
} }`;

interface ProductNode {
  id: string; title: string; descriptionHtml: string; productType: string;
  collections: { nodes: Array<{ title: string }> };
  images: { nodes: Array<{ url: string }> };
  variants: { nodes: Array<{
    id: string; title: string; availableForSale: boolean;
    price: { amount: string; currencyCode: string };
  }> };
}

const outsideTea = (node: ProductNode): OutsideTea => ({
  outsideId: node.id,
  name: node.title.trim(),
  description: plainText(node.descriptionHtml),
  filedUnder: [node.productType, ...node.collections.nodes.map(c => c.title)].filter(Boolean),
  images: node.images.nodes.map(image => image.url).filter(url => url.startsWith('https://')),
  packs: node.variants.nodes.map(size => ({
    outsideId: size.id,
    // Shopify calls the only size of a product "Default Title".
    label: size.title === 'Default Title' ? '' : size.title.trim(),
    grams: null,
    priceAmount: Number(size.price.amount),
    priceCurrency: size.price.currencyCode,
    available: size.availableForSale,
  })),
});

export async function readTeas(host: string, fetcher: Fetcher = fetch): Promise<{ teas: OutsideTea[]; complete: boolean }> {
  const teas: OutsideTea[] = [];
  let after: string | null = null;
  for (let read = 0; read < MOST_READS; read++) {
    const page: { products: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ProductNode[] } } =
      await ask(host, PRODUCTS_QUERY, { first: PRODUCTS_PER_READ, after }, fetcher);
    teas.push(...page.products.nodes.map(outsideTea));
    if (!page.products.pageInfo.hasNextPage) return { teas, complete: true };
    after = page.products.pageInfo.endCursor;
  }
  return { teas, complete: false };
}

/** One tea as the shop has it now. Nothing when the shop no longer shows it. */
export async function readTea(host: string, outsideId: string, fetcher: Fetcher = fetch): Promise<{ teas: OutsideTea[]; complete: boolean }> {
  const { product } = await ask<{ product: ProductNode | null }>(host, PRODUCT_QUERY, { id: outsideId }, fetcher);
  return { teas: product ? [outsideTea(product)] : [], complete: true };
}

/** The words an order carries back, shown to the seller on the order itself. */
export const CAME_THROUGH = 'Sold through';
export const HANDOFF_REF = 'Teajia ref';

// A shop's flat shipping prices come back with the cart once it knows the
// country. Prices a carrier works out live need the whole address, which stays
// at the seller's checkout.
const CART_MUTATION = `mutation TeajiaCart($input: CartInput!) {
  cartCreate(input: $input) {
    cart {
      checkoutUrl
      cost { subtotalAmount { amount currencyCode } }
      lines(first: 50) { nodes { quantity merchandise { ... on ProductVariant { id } } } }
      deliveryGroups(first: 5) { nodes { deliveryOptions { title estimatedCost { amount currencyCode } } } }
    }
    userErrors { message }
  }
}`;

export interface HandedCart {
  checkoutUrl: string; amount: number; currency: string; held: Map<string, number>;
  /** The lowest shipping price the shop quotes to that country, when it quotes one before the address. */
  shippingFrom: { amount: number; currency: string } | null;
}

export async function createCart(host: string, input: {
  handoffId: string; country: string | null; lines: Array<{ outsideId: string; quantity: number }>;
}, fetcher: Fetcher = fetch): Promise<HandedCart> {
  const { cartCreate } = await ask<{ cartCreate: {
    cart: { checkoutUrl: string; cost: { subtotalAmount: { amount: string; currencyCode: string } }; lines: { nodes: Array<{ quantity: number; merchandise: { id?: string } }> };
      deliveryGroups: { nodes: Array<{ deliveryOptions: Array<{ estimatedCost: { amount: string; currencyCode: string } }> }> } | null } | null;
    userErrors: Array<{ message: string }>;
  } }>(host, CART_MUTATION, { input: {
    lines: input.lines.map(line => ({ merchandiseId: line.outsideId, quantity: line.quantity })),
    attributes: [{ key: CAME_THROUGH, value: 'Teajia' }, { key: HANDOFF_REF, value: input.handoffId }],
    ...(input.country ? {
      buyerIdentity: { countryCode: input.country },
      delivery: { addresses: [{ selected: true, oneTimeUse: true, address: { deliveryAddress: { countryCode: input.country } } }] },
    } : {}),
  } }, fetcher);
  if (!cartCreate.cart || cartCreate.userErrors.length) {
    throw new SellerShopError('cart_refused', 'The shop would not take this order. A tea may have just sold out.');
  }
  const { cart } = cartCreate;
  // A cart sent in several parcels pays for each, so only a single one is quoted.
  const parcels = cart.deliveryGroups?.nodes ?? [];
  const shipping = parcels.length === 1 ? parcels[0].deliveryOptions.map(option => option.estimatedCost)
    .sort((a, b) => Number(a.amount) - Number(b.amount))[0] : undefined;
  return {
    shippingFrom: shipping ? { amount: Number(shipping.amount), currency: shipping.currencyCode } : null,
    checkoutUrl: cart.checkoutUrl,
    amount: Number(cart.cost.subtotalAmount.amount),
    currency: cart.cost.subtotalAmount.currencyCode,
    held: new Map(cart.lines.nodes.flatMap(line => line.merchandise.id ? [[line.merchandise.id, line.quantity] as const] : [])),
  };
}

/**
 * A checkout address is followed only to the seller's own shop, over https:
 * its address, a part of it ("checkout.leaf.example"), or the
 * .myshopify.com one every shop also answers at.
 */
export function isOwnCheckout(url: string, hosts: Array<string | null>): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.port
      && (/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(parsed.hostname)
        || hosts.some(host => host !== null && (parsed.hostname === host || parsed.hostname.endsWith(`.${host.replace(/^www\./, '')}`)
          || parsed.hostname === host.replace(/^www\./, ''))));
  } catch { return false; }
}

// ── What the shop sends back about its orders ──

export async function signedByShop(body: string, signature: string | null, secret: string): Promise<boolean> {
  if (!signature) return false;
  let given: Uint8Array;
  try { given = Uint8Array.from(atob(signature), char => char.charCodeAt(0)); } catch { return false; }
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  // verify compares in constant time.
  return crypto.subtle.verify('HMAC', key, given, new TextEncoder().encode(body));
}

/** Which tea an alert about a product is about, as the Storefront API names it. */
export function productOf(body: unknown): string | null {
  const id = String((body as { id?: unknown } | null)?.id ?? '');
  return /^\d{1,20}$/.test(id) ? `gid://shopify/Product/${id}` : null;
}

export interface PaidOrder {
  outsideId: string; number: string; orderedAt: string; currency: string;
  handoffId: string; teaTotal: number; shopTotal: number;
  lines: Array<{ outsideId: string | null; name: string; quantity: number }>;
}

const money = (value: unknown): number => {
  const amount = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(amount) ? amount : NaN;
};
const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const list = (value: unknown): Array<Record<string, any>> => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];

/**
 * A paid order that came through Teajia, or null for one that did not. Only
 * these fields are read: who bought it is in the same message when the seller
 * set it up by hand, and is never looked at, kept or logged.
 */
export function paidOrder(body: unknown): PaidOrder | null {
  const order = body && typeof body === 'object' ? body as Record<string, any> : {};
  const handoffId = list(order.note_attributes).find(note => note.name === HANDOFF_REF)?.value;
  if (typeof handoffId !== 'string' || order.test === true) return null;
  const lines = list(order.line_items);
  const shopTotal = lines.reduce((sum, line) =>
    sum + money(line.price) * Number(line.quantity) - list(line.discount_allocations).reduce((off, d) => off + money(d.amount), 0), 0);
  const tax = order.taxes_included === true
    ? lines.reduce((sum, line) => sum + list(line.tax_lines).reduce((t, l) => t + money(l.price), 0), 0) : 0;
  if (order.id == null || !Number.isFinite(shopTotal) || !Number.isFinite(tax) || typeof order.currency !== 'string') return null;
  return {
    outsideId: String(order.id),
    number: String(order.name ?? order.order_number ?? order.id),
    orderedAt: new Date(order.created_at ?? Date.now()).toISOString(),
    currency: order.currency,
    handoffId,
    teaTotal: cents(Math.max(0, shopTotal - tax)),
    shopTotal: cents(Math.max(0, shopTotal)),
    lines: lines.map(line => ({
      outsideId: line.variant_id == null ? null : `gid://shopify/ProductVariant/${line.variant_id}`,
      name: String(line.title ?? 'Tea').slice(0, 200),
      quantity: Number(line.quantity) || 0,
    })),
  };
}

export interface ShopRefund { outsideId: string; orderId: string; shopTotal: number; refundedAt: string }

/** The teas given back in one refund. Shipping given back changes nothing here: the rate is on the tea. */
export function refundOf(body: unknown): ShopRefund | null {
  const refund = body && typeof body === 'object' ? body as Record<string, any> : {};
  const shopTotal = list(refund.refund_line_items).reduce((sum, line) => sum + money(line.subtotal), 0);
  if (refund.id == null || refund.order_id == null || !Number.isFinite(shopTotal) || shopTotal <= 0) return null;
  return {
    outsideId: String(refund.id), orderId: String(refund.order_id), shopTotal: cents(shopTotal),
    refundedAt: new Date(refund.created_at ?? Date.now()).toISOString(),
  };
}
