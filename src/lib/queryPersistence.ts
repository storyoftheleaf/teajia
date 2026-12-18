/**
 * Only these query families may survive a browser restart: public reads the same
 * for every visitor, so a return visit paints them at once (docs/claude/speed.md).
 * Private admin data stays in memory (Stock's own shelf snapshot, wiped at sign-out,
 * is the one exception: src/admin/shelfSnapshot.ts), and so does anything a person can take back
 * (the Tea Table, tastings, tea houses and spaces: REVOCABLE_QUERY, A4 review).
 */
export function shouldPersistQueryKey(queryKey: readonly unknown[]): boolean {
  const [family, audience] = queryKey;
  if (family === 'products') return audience === 'public';
  if (family === 'events') return audience === 'public';
  if (family === 'network') return audience === 'stores';
  return family === 'rates' || family === 'public-catalogue';
}
