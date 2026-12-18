// Short codes (Adrian, 2026-11-27): every vendor has a code such as V1 (the
// vendor page's Vendor code), and every tea or sample a number within its
// vendor, so "V1T12" is vendor V1's twelfth tea. The numbers are handed out
// by the database (migration 0155) and never reused. This file only reads
// and writes the text form, the same on the site and for the agent.

export interface ShortCode {
  /** The vendor's code as typed, upper-cased: "V1", or a hand-typed "HW9". */
  vendor: string;
  /** The tea's number within that vendor, or null for the vendor alone. */
  tea: number | null;
  /** T for a tea, O for an object (teaware); null for the vendor alone. */
  kind?: 'T' | 'O' | null;
}

/** Objects (teaware) count apart from teas, as "V13O2" (Adrian, 2026-11-29:
 *  "if it's not for T, it doesn't belong in the T section"). */
export function codeLetter(category: string | null | undefined): 'T' | 'O' {
  return category === 'teaware' ? 'O' : 'T';
}

/** The tea's code, e.g. "V1T12" (or "V13O2" for an object), or null when
 *  either half is not known yet. */
export function teaShortCode(vendorCode: string | null | undefined, teaNumber: number | null | undefined, category?: string | null): string | null {
  const vendor = vendorCode?.trim();
  if (!vendor || teaNumber == null || !Number.isInteger(teaNumber) || teaNumber < 1) return null;
  return `${vendor.toUpperCase()}${codeLetter(category)}${teaNumber}`;
}

/** Reads "V1T12", "v1 t12", "V1-T12", an object "V13O2" or a vendor alone
 *  ("V1"). Anything else is not a code, so ordinary searches like "yiwu" are
 *  left alone. */
export function parseShortCode(text: string): ShortCode | null {
  const match = /^\s*([a-z]{1,4}\d{1,4})\s*(?:[-\s]?\s*([to])\s*(\d{1,5}))?\s*$/i.exec(text);
  // "T12" or "O3" alone names a piece without its vendor, so it is not a code.
  if (!match || (/^[to]\d+$/i.test(match[1]) && !match[3])) return null;
  return match[3]
    ? { vendor: match[1].toUpperCase(), tea: Number(match[3]), kind: match[2].toUpperCase() as 'T' | 'O' }
    : { vendor: match[1].toUpperCase(), tea: null };
}

/** Whether a tea with this vendor code and number is the one the code names. */
export function matchesShortCode(code: ShortCode, vendorCode: string | null | undefined, teaNumber: number | null | undefined, category?: string | null): boolean {
  if (!vendorCode || vendorCode.trim().toUpperCase() !== code.vendor) return false;
  if (code.tea == null) return true;
  return teaNumber === code.tea && (code.kind ?? 'T') === codeLetter(category);
}

/** "V1T12" without its supplier part, "T12": under a supplier's heading the
 *  heading already says V1 (Adrian, 2026-12-18). */
export function teaNumberOnly(code: string): string {
  return code.replace(/^V\d+(?=[TO]\d)/, '');
}
