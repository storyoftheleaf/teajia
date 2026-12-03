// What a tea tag's QR holds (design pass, Adrian, 2026-12-03: "the QR just
// needs to be big enough to be scannable ... as small of a size as possible").
//
// The address is the tea's own short code and nothing else, in capitals, so
// the QR can pack it in its alphanumeric mode (digits, capitals and $%*+-./:
// at 5.5 bits a character against 8 for anything else). At 38 characters or
// fewer the QR is always version 2, 25 squares a side, whichever tea it is.
// Design: /mnt/project-files/ux-upgrade/tea-tags/system.md.

/** The host and path every tag carries. The scheme and host read the same in
 *  capitals; the path is matched without regard to case. */
export const TAG_URL_BASE = 'HTTPS://TEAJIA.COM/Q/';

/** Version 2 holds 38 alphanumeric characters at level M, 29 at level Q. */
export const TAG_URL_MAX = 38;
export const TAG_QR_MODULES = 25;

/** The characters a QR's alphanumeric mode can hold. */
const ALPHANUMERIC = /^[0-9A-Z $%*+\-./:]*$/;

/** The address on a tea's tag, or null when the code cannot ride a version 2 QR. */
export function teaTagShortUrl(code: string | null | undefined): string | null {
  const tidy = code?.replace(/\s+/g, '').toUpperCase();
  if (!tidy || !/^[A-Z]{1,4}\d{1,4}[TO]\d{1,5}$/.test(tidy)) return null;
  const url = `${TAG_URL_BASE}${tidy}`;
  return url.length <= TAG_URL_MAX && ALPHANUMERIC.test(url) ? url : null;
}

/** "V1T10" as it is printed: "V1 T10". */
export function printedCode(code: string): [vendor: string, tea: string] {
  const match = /^([A-Z]{1,4}\d{1,4})([TO]\d{1,5})$/.exec(code.replace(/\s+/g, '').toUpperCase());
  return match ? [match[1], match[2]] : [code, ''];
}

/** A tea's name as a tag has room for it: the year and anything in brackets
 *  leave the name (the year is printed beside the code instead). */
export function tagName(name: string): { name: string; year: string | null } {
  const year = /\b(19|20)\d{2}\b/.exec(name)?.[0] ?? null;
  const short = name.replace(/\s*\([^)]*\)/g, '').replace(/\b(19|20)\d{2}\b/, '').replace(/\s*,\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  return { name: short || name, year };
}
