/** Public reads the same for every visitor: kept on the device so a return visit paints them at once (docs/claude/speed.md). */
const PUBLIC_FAMILIES = new Set(['rates', 'public-catalogue', 'tea-spaces', 'main-tasting-excerpts']);

/** Only these query families may survive a browser restart. Private admin data stays in memory. */
export function shouldPersistQueryKey(queryKey: readonly unknown[]): boolean {
  const [family, audience] = queryKey;
  if (family === 'products') return audience === 'public';
  if (family === 'events') return audience === 'public';
  if (family === 'tea-table') return audience === 'page' || audience === 'home';
  if (family === 'tea-houses') return audience === 'work' && queryKey.length === 2;
  if (family === 'network') return audience === 'stores';
  return typeof family === 'string' && PUBLIC_FAMILIES.has(family) && (family !== 'tea-spaces' || queryKey.length === 1);
}
