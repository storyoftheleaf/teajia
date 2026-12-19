import { hasProductName } from '../../../lib/productPublication';
import type { Product } from '../../types';

/**
 * ONE KEY OF THE ADDRESS, CHANGED. Everything else is left exactly as it stands.
 *
 * The inventory address is not one filter. It carries the vendor, the intake
 * batch, a wisdom entry, the open product panel, the incoming view and the
 * receipt being read, and any of them can be true at once. Round seven found the
 * CLEAR controls resetting the whole thing: pressing the × on a vendor chip
 * closed the product panel beside it and dropped the receipt behind it.
 *
 * The setters had the identical bug pointed the other way. Choosing a vendor
 * from the menu, or from the search suggestions, wrote a brand new address
 * containing one key, so it did not merely fail to keep the panel and the
 * receipt, it also silently dropped the wisdom filter the operator had crossed
 * from. Round seven's own fix made that combination reachable for the first
 * time, which is what turned a latent bug into a visible one.
 *
 * Both directions go through here now, so there is one rule and no second copy
 * of it to forget: `null` clears the key, a string sets it, and neither one
 * touches anything else.
 */
export function withParam(params: URLSearchParams, key: string, value: string | null): URLSearchParams {
  const next = new URLSearchParams(params);
  if (value === null) next.delete(key);
  else next.set(key, value);
  return next;
}

export const INVENTORY_FOLD_PARAM = 'fold';

/** Folded lifecycle headings live in the address so reload/back restores the ledger shape. */
export function readInventoryFold(params: URLSearchParams): Set<string> {
  return new Set(
    (params.get(INVENTORY_FOLD_PARAM) ?? '')
      .split(',')
      .map(value => value.trim())
      .filter(Boolean),
  );
}

/** Preserve every unrelated inventory address key while changing the folded headings. */
export function withInventoryFold(params: URLSearchParams, collapsed: ReadonlySet<string>): URLSearchParams {
  const next = new URLSearchParams(params);
  const values = [...collapsed].filter(Boolean).sort();
  if (values.length === 0) next.delete(INVENTORY_FOLD_PARAM);
  else next.set(INVENTORY_FOLD_PARAM, values.join(','));
  return next;
}

export function isFeaturedButHidden(product: Product): boolean {
  if (!product.isFeatured) return false;
  if (product.status !== 'Active') return true;
  const isTeaware = product.type === 'Teaware';
  if (isTeaware) return (product.quantityUnits ?? 0) <= 0;
  return (product.stockGrams ?? 0) <= 0;
}

export function getRowBorderClass(product: Product): string {
  if (product.isPersonal) return 'bg-tea-accent-sub';
  return '';
}

/**
 * Strip a trailing year from a product name ONLY when it matches the product's
 * own `year` value. The Year column already carries the vintage, so a name like
 * "Aged Liu Bao 1960" reads as redundant. A trailing number that is NOT the
 * recorded vintage is left untouched. Safe to call with null/undefined year.
 */
export function stripMatchingYear(name: string, year: number | string | null | undefined): string {
  if (!name || year == null || year === '') return name;
  const y = String(year).trim();
  if (!/^\d{4}$/.test(y)) return name;
  // Match the year at the end, optionally preceded by whitespace/punctuation.
  const stripped = name.replace(new RegExp(`[\\s,\\-\u2013\u2014]*${y}\\s*$`), '').trim();
  return stripped.length > 0 ? stripped : name;
}

/** A copied source name is not a distinct chosen name. This only changes display. */
export function distinctGivenName(sourceName: string, givenName: string | null | undefined, year: number | string | null | undefined): string {
  const given = givenName?.trim() || '';
  if (!hasProductName(given)) return '';
  const vintage = String(year ?? '').trim();
  const normalize = (value: string) => {
    let name = value.trim().toLowerCase().replace(/\s+/g, ' ');
    if (/^\d{4}s?$/.test(vintage)) {
      name = name.replace(new RegExp(`^${vintage}[\\s,–—-]+|[\\s,–—-]+${vintage}$`, 'gi'), '').trim();
    }
    return name;
  };
  return normalize(given) === normalize(sourceName) ? '' : given;
}

export const DRAFT_NAME_ACTION = 'Name this tea';

export function draftDisplayNames(supplierName: string, givenName?: string | null, year?: number | string | null) {
  const supplier = stripMatchingYear(supplierName, year).trim();
  return {
    primary: hasProductName(supplier) ? supplier : 'Tea draft',
    chosen: distinctGivenName(supplierName, givenName, year),
  };
}
