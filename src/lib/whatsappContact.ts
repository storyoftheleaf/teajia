/** Require an explicit international country code; never guess from a location. */
export function internationalWhatsAppNumber(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\+[\d\s().-]+$/.test(value.trim())) return null;
  const number = value.replace(/\D/g, '');
  return /^[1-9]\d{7,14}$/.test(number) ? `+${number}` : null;
}

/** A number a note to the shop can be answered on: the same check in the form and on the server. */
export function inquiryPhone(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[+\d\s().-]+$/.test(value.trim())) return null;
  return value.replace(/\D/g, '').length >= 7 ? value.trim() : null;
}
