import { safeAuthReturnTo } from './authNavigation';

/**
 * What a person is keeping when an invoice sends them to join, so the sign-up
 * page can show their teas in place of a bare form (Adrian, 2026-11-27: a
 * visual guide, not paragraphs). Held for the tab only, and only names and
 * amounts the link already showed them.
 */
export interface KeepTeaser {
  /** The address they come back to; the teaser shows only for this one. */
  path: string;
  from: string;
  teas: { name: string; amount?: string }[];
  /**
   * An invoice keeps the whole order, and a cup on it is not a tea, so its
   * head says "Keep your order" over the full list and counts nothing.
   */
  whole?: 'order';
  /**
   * What is kept, when it is not a count of teas: a seat at a table ("Keep
   * your seat at <table>"), an evening they were at ("Keep <evening>") or one tea ("Keep this tea", the tea named beneath).
   * A first-time guest is making an account, not coming back.
   */
  what?: { seatAt: string } | { evening: string } | { tea: string };
}

const KEY = 'teajia.keepTeaser';
const INVOICE_RETURN_KEY = 'teajia.invoice-signin';
const INVOICE_PAY_PATH = /^\/people\/[^/]+\/pay$/;

/** The auth address and Google state carry a locator only. The tab holds the invoice link. */
export function holdInvoiceJoinReturn(path: string, search: URLSearchParams): string {
  const resume = `${path}?resumeInvoice=${crypto.randomUUID()}`;
  try { sessionStorage.setItem(INVOICE_RETURN_KEY, JSON.stringify({ resume, destination: `${path}?${search}` })); }
  catch { /* Auth can still return to the generic pay page. */ }
  return resume;
}

export function invoiceJoinReturn(resume: string | null): string | null {
  if (!resume || !/\?resumeInvoice=[a-f0-9-]{36}$/.test(resume)) return null;
  try {
    const held = JSON.parse(sessionStorage.getItem(INVOICE_RETURN_KEY) ?? 'null');
    if (held?.resume !== resume) return null;
    const destination = safeAuthReturnTo(held.destination);
    if (!destination) return null;
    const pathname = destination.split('?')[0];
    return INVOICE_PAY_PATH.test(pathname) && resume.split('?')[0] === pathname ? destination : null;
  } catch { return null; }
}

export function clearInvoiceJoinReturn(resume: string | null) {
  if (!invoiceJoinReturn(resume)) return;
  try { sessionStorage.removeItem(INVOICE_RETURN_KEY); } catch { /* storage unavailable */ }
}

export function holdKeepTeaser(teaser: KeepTeaser): void {
  try { window.sessionStorage.setItem(KEY, JSON.stringify(teaser)); } catch { /* the plain sign-up page is fine */ }
}

export function keepTeaserFor(destination: string): KeepTeaser | null {
  try {
    const held = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as KeepTeaser | null;
    if (!held || !Array.isArray(held.teas) || (held.teas.length === 0 && !held.what)) return null;
    return destination.split('?')[0] === held.path ? held : null;
  } catch {
    return null;
  }
}

const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** "four teas", "one tea", "14 teas". */
export function teaCountWords(count: number): string {
  return `${WORDS[count] ?? count} ${count === 1 ? 'tea' : 'teas'}`;
}
