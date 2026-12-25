import { resolveVerdict, type CurateJourney, type CurateVisit, type LibraryFilters, type TeaCompassEntry } from './types';
import { serverStampDate } from '../../lib/serverStamp';

/** The words for the two choices both screens offer. */
export const VERDICT_OPTIONS: Array<[NonNullable<LibraryFilters['verdict']>, string]> = [['love', 'Love'], ['like', 'Like'], ['neutral', 'Neutral'], ['pass', 'Dislike']];
export const DATE_OPTIONS: Array<[NonNullable<LibraryFilters['date']>, string]> = [['today', 'Today'], ['7_days', 'Past 7 days'], ['30_days', 'Past 30 days'], ['this_year', 'This year']];

/** One reading of "does this tea match", used by Curate's Library and Stock's Samples.
 *  `pair` reads "no answer" as neither wanted nor rejected. What a tea is kept as
 *  needs the shelf, so the caller answers `possession`. */
export function entryMatchesLibraryFilters(e: TeaCompassEntry, f: LibraryFilters, { pair = false }: { pair?: boolean } = {}): boolean {
  if (f.decision && (f.decision === 'none' ? (pair ? e.decision === 'selected' || e.decision === 'passed_on' : e.decision != null) : e.decision !== f.decision)) return false;
  if (f.verdict && resolveVerdict(e) !== f.verdict) return false;
  if (f.journey && e.journeyId !== f.journey) return false;
  if (f.vendor && !`${e.vendorName ?? ''} ${e.vendorId ?? ''}`.toLowerCase().includes(f.vendor.toLowerCase())) return false;
  if (f.place && e.visitId !== f.place) return false;
  if (f.date) {
    const created = serverStampDate(e.createdAt);
    if (!created) return false;
    const now = new Date();
    const days = (now.getTime() - created.getTime()) / 86_400_000;
    if (f.date === 'today' && created.toDateString() !== now.toDateString()) return false;
    if (f.date === '7_days' && days > 7) return false;
    if (f.date === '30_days' && days > 30) return false;
    if (f.date === 'this_year' && created.getFullYear() !== now.getFullYear()) return false;
  }
  if (f.category && e.category !== f.category) return false;
  if (f.type && !`${e.type ?? ''} ${e.teawareCategory ?? ''}`.toLowerCase().includes(f.type.toLowerCase())) return false;
  if (f.origin && !(e.originRegion ?? '').toLowerCase().includes(f.origin.toLowerCase())) return false;
  if (f.year && String(e.year ?? '') !== f.year) return false;
  if (f.price && (f.price === 'known' ? e.priceAmount == null : e.priceAmount != null)) return false;
  if (f.sampleState && e.sampleState !== f.sampleState) return false;
  if (f.photos && (f.photos === 'with' ? !e.photos.some(Boolean) : e.photos.some(Boolean))) return false;
  if (f.missing) {
    return f.missing === 'name' ? !e.name.trim()
      : f.missing === 'price' ? e.priceAmount == null
      : f.missing === 'type' ? !e.type && !e.teawareCategory
      : f.missing === 'origin' ? !e.originRegion?.trim()
      : !e.notes.trim();
  }
  return true;
}

/** The trip and the visit a tea was met on, as words a search can find. */
export function tripWords(entry: Pick<TeaCompassEntry, 'journeyId' | 'visitId'>, journeys: ReadonlyMap<string, CurateJourney>, visits: ReadonlyMap<string, CurateVisit>): string {
  const journey = entry.journeyId ? journeys.get(entry.journeyId) : undefined;
  const visit = entry.visitId ? visits.get(entry.visitId) : undefined;
  return [journey?.name, journey?.season, journey?.year, visit?.place, visit?.vendor_name, visit?.notes].filter(Boolean).join(' ');
}
