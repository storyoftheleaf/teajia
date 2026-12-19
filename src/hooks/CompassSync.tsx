import { useCompassSync } from './useCompassSync';

/**
 * The Curate stores' sync as a part of its own, so the stores (tea compass,
 * samples, ledger) load in their own file just after the page shows instead
 * of in every visitor's first download (2026-12-15). App renders it always:
 * signed out it still sets every store's account to none.
 */
export default function CompassSync({ enabled }: { enabled: boolean }) {
  useCompassSync(enabled);
  return null;
}
