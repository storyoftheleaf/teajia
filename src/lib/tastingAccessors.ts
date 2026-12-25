import type { CustomerTasting, TastingRecord } from '../types';

/** The most recent tasting on an entry. Falls back to a synthetic record built from the note. */
export function latestTasting(entry: CustomerTasting): TastingRecord {
  if (entry.tastings.length > 0) return entry.tastings[entry.tastings.length - 1];
  return { id: entry.id, createdAt: entry.createdAt, tasting: entry.note.tasting };
}

/** Event metadata from the most recent tasting that has an eventId, if any. */
export function entryEvent(entry: CustomerTasting): { eventId?: string; eventSlug?: string; eventTitle?: string } {
  for (let i = entry.tastings.length - 1; i >= 0; i--) {
    const t = entry.tastings[i];
    if (t.eventId) return { eventId: t.eventId, eventSlug: t.eventSlug, eventTitle: t.eventTitle };
  }
  return {};
}

export function eventTastingRecordId(eventId: string, menuId: string): string {
  return `event-tasting:${eventId}:${menuId}`;
}

/** Ordinary event tastings may adopt a local guest entry or reuse one in the active shop. */
export function matchesEventTastingEntry(entry: CustomerTasting, productId: string, accountId?: string | null): boolean {
  return !entry.archived && entry.productId === productId &&
    (entry.accountId == null || entry.accountId === accountId);
}
