import type { Product } from '../../types';

/**
 * The small mark on a Stock row that says a tea's writing is done to the
 * schema (Adrian, 2026-12-16). The list shows no dates (2026-12-17): the day
 * is in the mark's label, and Stock sorts by it (Order by: Written). The day comes from shared/needsYou/wisdomWrittenOn.json,
 * which the Wisdom build writes.
 */
export function writtenDay(at: string): string {
  const d = new Date(`${at.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function WrittenMark({ product }: { product: Pick<Product, 'writtenOn'> }) {
  if (!product.writtenOn) return null;
  const day = writtenDay(product.writtenOn);
  return <span data-testid="written-mark" title={`Written ${day}`} aria-label={`Written ${day}`}
    className="shrink-0 whitespace-nowrap text-tea-gold">✓</span>;
}
