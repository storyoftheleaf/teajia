// Bytes, fingerprints and secrets as text.

/** Bytes as lowercase hex, two characters each. */
export const toHex = (bytes: Uint8Array | ArrayBuffer): string =>
  Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');

/** The SHA-256 fingerprint of a file's bytes, as hex. For a string, `sha256Hex` in `inquiryDomain.ts`. */
export const digestOf = async (bytes: Uint8Array | ArrayBuffer): Promise<string> => toHex(await crypto.subtle.digest('SHA-256', bytes));

/** Compares two secrets without stopping at the first difference. */
export function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
