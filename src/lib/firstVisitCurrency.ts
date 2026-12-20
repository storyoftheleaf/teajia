import type { Currency } from '../admin/types';

/** Indonesia's clocks. A browser there reports one of these as its time zone. */
const INDONESIA_ZONES = new Set(['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Ujung_Pandang', 'Asia/Jayapura']);

/**
 * The currency the Bali shop quotes in before a person has picked one: rupiah
 * for someone in Indonesia, dollars for everyone else. It reads the device's
 * time zone, which needs no permission and no request, so every page answers
 * the same on a first visit.
 */
export function firstVisitCurrency(...zone: [] | [string | undefined]): Currency {
  // An explicitly unavailable zone falls back to USD. Only a no-argument visit reads the device.
  const timeZone = zone.length ? zone[0] : deviceTimeZone();
  return timeZone && INDONESIA_ZONES.has(timeZone) ? 'IDR' : 'USD';
}

function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}
