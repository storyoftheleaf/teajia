// Storefront API helpers for the lineage (multi-store) public surface.
// These wrap public, unauthenticated endpoints scoped to a specific store
// by slug. Kept separate from `src/lib/api.ts` (owned by another workstream)
// so the two can evolve in parallel without contract collisions.

import type { Account, InventoryItem } from '../types';
import type { TeaEvent } from '../types/events';
import { normalizeProduct, publicProductToInventoryItem, readSeller } from './adapters';
import { takeEarlyRead } from './earlyRead';

// In production, call the API on the app's own origin (relative paths) so it
// rides the China-reachable hostname via the Pages Function proxy, see the
// note in src/lib/api.ts. Dev still targets VITE_API_URL.
import { ApiError, fetchWithTimeout, getApiOrigin, handleResponse } from './api';

const API_URL = getApiOrigin();

export { normalizeProduct };

async function fetchJson<T>(path: string): Promise<T> {
  return handleResponse(await fetchWithTimeout(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
  }));
}

/** List all publicly-visible stores in the Teajia network. */
export async function fetchNetworkStores(): Promise<Account[]> {
  const data = await fetchJson<Account[] | { stores?: Account[] }>(`/api/network/stores`);
  if (Array.isArray(data)) return data;
  return data?.stores ?? [];
}

/** Fetch a single store's public profile by slug. */
export async function fetchStore(slug: string): Promise<Account> {
  const data = await fetchJson<Account>(`/api/s/${encodeURIComponent(slug)}`);
  return data.seller ? { ...data, seller: readSeller(data.seller) } : data;
}

/**
 * Fetch products scoped to a single store.
 * Returns InventoryItem shape so existing Shop components (AlcoveCard etc)
 * can render them without modification.
 */
export async function fetchStoreProducts(slug: string): Promise<InventoryItem[]> {
  const data = await fetchJson<any[] | { products?: any[] }>(`/api/s/${encodeURIComponent(slug)}/products`);
  const raw: any[] = Array.isArray(data) ? data : data?.products ?? [];
  return raw.map(normalizeProduct).map(publicProductToInventoryItem);
}

/**
 * A tea's page opened from a shared link asks for its tea as the site starts,
 * not after the page's code has arrived (about a second and a half sooner on
 * a first visit). `startStoreProductFetch` begins the request; the page's own
 * `fetchStoreProduct` then takes that answer once instead of asking again.
 */
const startedProductFetches = new Map<string, { request: Promise<InventoryItem | null>; at: number }>();
/** An early answer the page never took (a warm grid row served it) is not reused later. */
const STARTED_FETCH_LIFE_MS = 30_000;

export function startStoreProductFetch(slug: string, address: string): void {
  const key = `${slug}\n${address}`;
  if (startedProductFetches.has(key)) return;
  const request = requestStoreProduct(slug, address);
  request.catch(() => undefined);
  startedProductFetches.set(key, { request, at: Date.now() });
}

/** Product links also resolve previously published records with no stock. */
export async function fetchStoreProduct(slug: string, address: string): Promise<InventoryItem | null> {
  const key = `${slug}\n${address}`;
  const started = startedProductFetches.get(key);
  if (started) {
    startedProductFetches.delete(key);
    if (Date.now() - started.at < STARTED_FETCH_LIFE_MS) return started.request;
  }
  return requestStoreProduct(slug, address);
}

async function requestStoreProduct(slug: string, address: string): Promise<InventoryItem | null> {
  const product = encodeURIComponent(address);
  const endpoint = slug === 'teajia-bali'
    ? `/api/products/public/${product}`
    : `/api/s/${encodeURIComponent(slug)}/products/${product}`;
  try {
    const early = await takeEarlyRead(`${API_URL}${endpoint}`, null) as { id?: unknown } | null;
    const raw = early ?? await fetchJson<{ id?: unknown } | null>(endpoint);
    if (!raw || typeof raw.id !== 'string' || !raw.id) return null;
    return publicProductToInventoryItem(normalizeProduct(raw));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Active events for a specific store. */
export async function fetchStoreEvents(slug: string): Promise<TeaEvent[]> {
  const data = await fetchJson<TeaEvent[] | { events?: TeaEvent[] }>(`/api/s/${encodeURIComponent(slug)}/events`);
  if (Array.isArray(data)) return data;
  return data?.events ?? [];
}
