import { ApiError, isTransientApiError } from './api';

/**
 * A page somebody was sent (an invoice) must open by itself once it can. These
 * two answers tell a real "no" from a load that simply did not get through, so
 * the page keeps its outline and tries again instead of saying it is
 * unavailable (Adrian, 2026-12-23: "resolves immediately... taking care of
 * everything").
 */

/**
 * True when the failure says nothing about the thing itself: no answer, a server
 * fault, a busy site. A server's answer is judged by `isTransientApiError`; a
 * page somebody was sent also tries again after a 401, a 425 or an answer cut
 * off part way (a success status with no readable body).
 */
export function isPassingFailure(error: unknown): boolean {
  if (!error) return false;
  if (!(error instanceof ApiError)) return true;
  return isTransientApiError(error) || error.status === 401 || error.status === 425 || error.status < 400;
}

/**
 * True when a page should say it could not load, never that the thing is gone:
 * a passing failure, or any server fault, including one not worth asking again
 * on its own (a spent database allowance).
 */
export function couldNotLoad(error: unknown): boolean {
  return isPassingFailure(error) || (error instanceof ApiError && error.status >= 500);
}

const WAITS_MS = [1_000, 2_000, 4_000, 8_000, 15_000];

/** For `refetchInterval`: ask again after a passing failure, further apart each time, and stop once it is answered. */
export function untilItLoads(query: { state: { error: unknown; status: string; errorUpdateCount: number } }): number | false {
  const { error, status, errorUpdateCount } = query.state;
  if (status !== 'error' || !isPassingFailure(error)) return false;
  return WAITS_MS[Math.min(Math.max(errorUpdateCount - 1, 0), WAITS_MS.length - 1)];
}
