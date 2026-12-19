// The one free-words line on an invoice (Adrian, 2026-12-06: "I can also say
// something like teapot at $100 and that would add to there as well"):
//   "teapot at $100"        one piece by hand at $100
//   "2 cups at $15 each"    two pieces by hand at $15 each
//   "V1T2 50g"              50 g of the tea with that code, at its own price
//   "rougui 100"            100 g of the first tea the words find
//   "TJB-00007", "#7"       opens that unpaid invoice
// Codes and names are found by the add field's own matcher.
import type { EligibleQuickInvoiceSuggestion } from './QuickInvoiceModal';
import Fuse from 'fuse.js';
import { parseShortCode } from '../../lib/shortCodes';

export type InvoiceWords =
  | { kind: 'tea'; tea: EligibleQuickInvoiceSuggestion; quantity: number | null }
  | { kind: 'hand'; name: string; quantity: number; price: number }
  | { kind: 'open'; number: string }
  | null;

const codeOrder = (a: EligibleQuickInvoiceSuggestion, b: EligibleQuickInvoiceSuggestion) =>
  (a.code ?? '￿').localeCompare(b.code ?? '￿', undefined, { numeric: true }) || a.name.localeCompare(b.name);

/** What the typed words find, in order, with an optional weight ("V1T2 100"). Codes first, then words of a name. */
export function invoiceAddMatches(text: string, suggestions: EligibleQuickInvoiceSuggestion[], fuse?: Fuse<EligibleQuickInvoiceSuggestion>) {
  const typed = text.trim();
  if (!typed) return { teas: [...suggestions].sort(codeOrder).slice(0, 6), vendor: null as string | null, quantity: undefined as number | undefined, code: null as string | null };
  const withWeight = /^(.*?)\s+(\d+(?:\.\d+)?)\s*g?$/i.exec(typed);
  const codeText = withWeight && parseShortCode(withWeight[1]) ? withWeight[1] : typed;
  const code = parseShortCode(codeText);
  if (code) {
    const vendorTeas = suggestions.filter(s => s.vendorCode?.toUpperCase() === code.vendor);
    const teas = code.tea == null ? vendorTeas.sort(codeOrder) : vendorTeas.filter(s => s.teaNumber === code.tea);
    return {
      teas,
      vendor: code.tea == null ? code.vendor : null,
      quantity: withWeight && codeText !== typed ? Number(withWeight[2]) : undefined,
      code: code.tea == null ? code.vendor : `${code.vendor}T${code.tea}`,
    };
  }
  const search = fuse ?? new Fuse(suggestions, { keys: ['name', 'code'], threshold: 0.35, ignoreLocation: true });
  return { teas: search.search(typed).map(r => r.item).slice(0, 6), vendor: null, quantity: undefined, code: null };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * "7", "#7", "tjb-7" or "TJB-00007" as an invoice number in the account's own
 * form (its prefix, five digits), or null. `prefix` is read from any number
 * the account already has, so every seller's own numbers work.
 */
export function readInvoiceNumber(text: string, prefix: string | null): string | null {
  const escaped = prefix ? prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : null;
  const pattern = new RegExp(`^\\s*(?:${escaped ? `${escaped}[-\\s]?|` : ''}#)?0*(\\d{1,6})\\s*$`, 'i');
  const match = pattern.exec(text);
  if (!match) return null;
  const digits = match[1].padStart(5, '0');
  return prefix ? `${prefix}-${digits}` : digits;
}

/** The prefix of an account's invoice number ("TJB" from "TJB-00009"), or null. */
export function invoicePrefixOf(number: string | null | undefined): string | null {
  const match = number ? /^(.*?)-?\d+$/.exec(number) : null;
  return match && match[1] ? match[1] : null;
}

/** What the typed words add, or null when they say nothing yet. */
export function readInvoiceWords(text: string, teas: EligibleQuickInvoiceSuggestion[], prefix: string | null): InvoiceWords {
  const typed = text.trim();
  if (!typed) return null;
  const startsLikeNumber = typed.startsWith('#') || (prefix !== null && typed.toLowerCase().startsWith(prefix.toLowerCase()));
  const number = startsLikeNumber ? readInvoiceNumber(typed, prefix) : null;
  if (number) return { kind: 'open', number };
  const hand = /^(?:(\d+)\s*x?\s+)?(.+?)\s+(?:at|@|for)\s*\$?\s*(\d+(?:\.\d+)?)(?:\s*(?:each|ea))?$/i.exec(typed);
  if (hand) return { kind: 'hand', name: capital(hand[2].trim()), quantity: hand[1] ? Number(hand[1]) : 1, price: Number(hand[3]) };
  const weighed = /^(.*?)\s+(\d+(?:\.\d+)?)\s*(?:g|grams?)?$/i.exec(typed);
  const found = invoiceAddMatches(weighed ? weighed[1] : typed, teas);
  const tea = found.vendor ? undefined : found.teas[0];
  if (!tea || tea.eligibility.available_quantity <= 0) return null;
  return { kind: 'tea', tea, quantity: weighed ? Number(weighed[2]) : null };
}
