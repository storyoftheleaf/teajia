// storeHost.ts, maps a hostname to a store slug so a dedicated subdomain
// (e.g. au.teajia.com) opens straight onto that store's shop at the root URL,
// with no /store/<slug> in the address bar.
//
// The storefront is otherwise path-resolved (/store/:slug). This is the one
// place that lets a marketing-friendly subdomain stand in for a store.
//
// To add another store subdomain later, add a line to HOST_TO_SLUG.

import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { isShopPath } from '../../shared/shopTagPath';

const HOST_TO_SLUG: Record<string, string> = {
  'au.teajia.com': 'teajia-australia',
};

/**
 * Returns the store slug a hostname is dedicated to, or null if the host is
 * the normal multi-page site. Subdomain match is exact on the full host.
 */
export function storeSlugForHost(host: string): string | null {
  const normalized = host.toLowerCase().replace(/:\d+$/, '');
  return HOST_TO_SLUG[normalized] ?? null;
}

/**
 * The seller whose own address this is (their shop's name before teajia.com).
 * The server names them in the page it sends there and nowhere else
 * (worker/src/sellers/address.ts), so no seller is listed in this repository.
 */
export const sellerAtThisAddress = (): string | null =>
  typeof document === 'undefined' ? null : document.querySelector<HTMLMetaElement>('meta[name="teajia-store"]')?.content || null;

/** Convenience: the store slug for the current browser host, if any. */
export function currentHostStoreSlug(): string | null {
  if (typeof window === 'undefined') return null;
  return sellerAtThisAddress() ?? storeSlugForHost(window.location.host);
}

/**
 * Where a page lives when this address does not hold it, or null when it does.
 * A seller's address is their shop and its teas; reading, tables, people and
 * signing in are Teajia's own.
 */
export const teajiaPageFor = ({ pathname, search, hash }: { pathname: string; search: string; hash: string }, seller = sellerAtThisAddress()): string | null =>
  !seller || isShopPath(pathname) || /^\/store(\/|$)/.test(pathname) ? null : `https://www.teajia.com${pathname}${search}${hash}`;

/** The page being read. On a seller's own address, one it does not hold opens at Teajia's instead. */
export function useLocationHere() {
  const location = useLocation();
  useLayoutEffect(() => { const page = teajiaPageFor(location); if (page) window.location.replace(page); }, [location]);
  return location;
}

/** The shelf a tea's own page leads back to: its seller's store, or the shop. */
export const shelfOf = (item: { seller?: { slug: string } }, storeSlug?: string | null): string =>
  item.seller ? item.seller.slug === sellerAtThisAddress() ? '/shop' : `/store/${encodeURIComponent(item.seller.slug)}` : storeSlug ? `/shop?store=${encodeURIComponent(storeSlug)}` : '/shop';
