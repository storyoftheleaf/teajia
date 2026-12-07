// A reset (TypeError) and a connection that never answers (timeout) both
// occur on weak links. Allow a fresh connection, but keep interactive reads
// within one budget across attempts, backoff and the JSON body.
export const READ_BUDGET_MS = 12_000;
const FIRST_READ_ATTEMPT_MS = 5_000;
const READ_BACKOFF_MS = [300, 900, 2_000];

// Background sync can wait through longer outages. A timed-out write may
// already have committed, so only idempotent writes opt into timeout retries.
const REQUEST_TIMEOUT_MS = 30_000;
export const TIMEOUT_RETRY_MAX = 2;
const TIMEOUT_RETRY_ATTEMPT_MS = 15_000;
const NETWORK_RETRY_BACKOFF_MS = [600, 1800, 4000, 7000];

export function requestPolicy(method: string, background: boolean, retryOption?: boolean, timeoutMs?: number) {
  const isRead = method === 'GET' || method === 'HEAD';
  const retryTimeouts = retryOption ?? isRead;
  const interactive = isRead && !background && timeoutMs == null && retryTimeouts;
  const deadline = interactive ? Date.now() + READ_BUDGET_MS : Infinity;
  const backoff = interactive ? READ_BACKOFF_MS : NETWORK_RETRY_BACKOFF_MS;

  function attemptTimeout(attempt: number) {
    if (!interactive) return timeoutMs ?? (retryTimeouts ? TIMEOUT_RETRY_ATTEMPT_MS : REQUEST_TIMEOUT_MS);
    return Math.min(deadline - Date.now(), attempt === 0 ? FIRST_READ_ATTEMPT_MS : READ_BUDGET_MS);
  }

  return { isRead, interactive, deadline, retryTimeouts, backoff, attemptTimeout };
}

/** Navigation also cancels a retry waiting on a timer or an online event. */
export function waitForRetry(ms: number, signal?: AbortSignal | null, reconnect = false): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = () => {
      if (reconnect) window.removeEventListener('online', finish);
      signal?.removeEventListener('abort', finish);
      clearTimeout(timer);
      if (signal?.aborted) reject(signal.reason);
      else resolve();
    };
    const timer = setTimeout(finish, ms);
    if (reconnect) window.addEventListener('online', finish);
    signal?.addEventListener('abort', finish);
    if (signal?.aborted) finish();
  });
}
