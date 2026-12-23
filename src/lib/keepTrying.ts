import { ApiError } from './api';

/**
 * A page somebody was sent (an invoice) must open by itself once it can. These
 * two answers tell a real "no" from a load that simply did not get through, so
 * the page keeps its outline and tries again instead of saying it is
 * unavailable (Adrian, 2026-12-23: "resolves immediately... taking care of
 * everything").
 */
const WORTH_ANOTHER_TRY = new Set([401, 408, 425, 429]);

/** True when the failure says nothing about the thing itself: no answer, a server fault, a busy site. */
export function isPassingFailure(error: unknown): boolean {
  if (!error) return false;
  if (!(error instanceof ApiError)) return true;
  return error.status >= 500 || WORTH_ANOTHER_TRY.has(error.status);
}

const WAITS_MS = [1_000, 2_000, 4_000, 8_000, 15_000];

/** For `refetchInterval`: ask again after a passing failure, further apart each time, and stop once it is answered. */
export function untilItLoads(query: { state: { error: unknown; status: string; errorUpdateCount: number } }): number | false {
  const { error, status, errorUpdateCount } = query.state;
  if (status !== 'error' || !isPassingFailure(error)) return false;
  return WAITS_MS[Math.min(Math.max(errorUpdateCount - 1, 0), WAITS_MS.length - 1)];
}
