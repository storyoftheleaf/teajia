import type { Product } from '../../types';

/**
 * How current a tea's count is, as one small ring beside its name in Stock
 * (Adrian, 2026-12-17: "an icon around the count implying how current it
 * is"; the exact day lives in the tea's panel, not on the list).
 * Full: counted in the last 30 days. Half: within 90. Empty: older. Dashed: never.
 */
export type CountAge = 'fresh' | 'recent' | 'old' | 'never';

export function countAge(at: string | null | undefined, now = Date.now()): CountAge {
  if (!at) return 'never';
  const time = new Date(at).getTime();
  if (Number.isNaN(time)) return 'never';
  const days = (now - time) / 86_400_000;
  return days <= 30 ? 'fresh' : days <= 90 ? 'recent' : 'old';
}

const SPOKEN: Record<CountAge, string> = {
  fresh: 'Counted this month',
  recent: 'Counted in the last three months',
  old: 'Counted over three months ago',
  never: 'Never counted',
};

export function CountFreshness({ product }: { product: Pick<Product, 'type' | 'stockVerifiedAt'> }) {
  if (product.type === 'Teaware') return null;
  const age = countAge(product.stockVerifiedAt);
  return <span role="img" data-testid="count-freshness" data-age={age} aria-label={SPOKEN[age]} title={SPOKEN[age]}
    className={`count-freshness count-freshness-${age}`} />;
}
