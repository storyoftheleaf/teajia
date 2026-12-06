// The one free-words line: what a sentence typed on the invoice adds.
//   "teapot at $100"        one piece by hand at $100
//   "2 cups at $15 each"    two pieces by hand at $15 each
//   "V1T2 50g"              50 g of the tea with that code, at its own price
//   "rougui 100"            100 g of the first tea the words find
//   "TJB-00007" or "#7"     opens that unpaid invoice
// Codes and names are found by the New Invoice sheet's own matcher.
import type { EligibleQuickInvoiceSuggestion } from '../../../admin/components/QuickInvoiceModal';
import { invoiceAddMatches } from '../../../admin/components/InvoiceAddField';
import { OPEN_INVOICES } from './fixtures';
import { readInvoiceNumber, startAmount } from './draft';

export type WordsResult =
  | { kind: 'tea'; tea: EligibleQuickInvoiceSuggestion; quantity: number }
  | { kind: 'hand'; name: string; quantity: number; price: number }
  | { kind: 'open'; number: string; known: boolean }
  | null;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function readWords(text: string, teas: EligibleQuickInvoiceSuggestion[]): WordsResult {
  const typed = text.trim();
  if (!typed) return null;
  const number = /^(tjb|#)/i.test(typed) ? readInvoiceNumber(typed) : null;
  if (number) return { kind: 'open', number, known: OPEN_INVOICES.some(invoice => invoice.number === number) };
  const hand = /^(?:(\d+)\s*x?\s+)?(.+?)\s+(?:at|@|for)\s*\$?\s*(\d+(?:\.\d+)?)(?:\s*(?:each|ea))?$/i.exec(typed);
  if (hand) return { kind: 'hand', name: capital(hand[2].trim()), quantity: hand[1] ? Number(hand[1]) : 1, price: Number(hand[3]) };
  const weighed = /^(.*?)\s+(\d+(?:\.\d+)?)\s*g?$/i.exec(typed);
  const found = invoiceAddMatches(weighed ? weighed[1] : typed, teas);
  const tea = found.vendor ? undefined : found.teas[0];
  if (!tea || tea.eligibility.available_quantity <= 0) return null;
  return { kind: 'tea', tea, quantity: weighed ? Number(weighed[2]) : startAmount(tea) };
}
