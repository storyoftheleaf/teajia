import type { Product } from '../../types';

/**
 * The small mark on a Stock row that says a tea's writing is done to the
 * schema, and the day it was done (Adrian, 2026-12-16: "a little ding ...
 * that says they were written, and kind of when"). Stock sorts by the same
 * day (Order by: Written). The day comes from shared/needsYou/wisdomWrittenOn.json,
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
    className="shrink-0 whitespace-nowrap text-tea-gold">✓ {day}</span>;
}
