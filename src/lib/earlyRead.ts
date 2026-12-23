/**
 * A read index.html sent while the page's scripts were still downloading, so
 * the answer is here when the page is ready to draw. Taken once, and only by
 * the page that would have sent the very same request as the same person;
 * anything else (an error, an old answer, a session about to be refreshed) is
 * left alone and the page asks for itself, with its usual retries.
 */
interface EarlyRead { url: string; token: string | null; at: number; body: Promise<unknown> }

const GOOD_FOR_MS = 15_000;

declare global {
  interface Window { __teajiaEarlyRead?: EarlyRead }
}

export async function takeEarlyRead(url: string, token: string | null, now = Date.now()): Promise<unknown> {
  const early = window.__teajiaEarlyRead;
  // Another address asking leaves the early answer for the page it was sent for.
  if (!early || new URL(early.url, window.location.origin).href !== new URL(url, window.location.origin).href) return null;
  delete window.__teajiaEarlyRead;
  if (early.token !== token || now - early.at > GOOD_FOR_MS) return null;
  // The early request has no deadline of its own: one that stalls is given up,
  // so the page can ask again instead of waiting on it for good.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const givenUp = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), GOOD_FOR_MS - (now - early.at)); });
  return Promise.race([early.body.catch(() => null), givenUp]).finally(() => clearTimeout(timer));
}
