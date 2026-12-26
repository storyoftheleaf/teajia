import { sharedTeaRecordHref } from '../../shared/teaRecordLink';

/** The two links AR Create opens for a person: a transcript to link to teas, and a computer to connect. */
const AR_CREATE = ['arSource', 'arPair'] as const;
/** The Samples sheet over Stock: the sample list with its batches, or one batch opened. */
export function sampleBatchesHref(setId?: string): string {
  return `/admin/stock?view=samples&samples=1${setId ? `&sampleBatch=${encodeURIComponent(setId)}` : ''}`;
}

/** What was spent, in On the way's side bar. */
export const SPENDING_PATH = '/admin/stock?view=way&way=spending';

/** Where an old link to the samples page (`/admin/samples?set=`) now opens. */
export function sampleBatchesFrom(search: string): string {
  return sampleBatchesHref(new URLSearchParams(search).get('set') ?? undefined);
}

/** Old Curate addresses that meant "the Library", where a tea's record opened. */
const LIBRARY = ['library', 'browse', 'tasting'];

/**
 * Where an old Curate address (`/admin/compass?...`) now opens in Stock, or null
 * when that screen is still Curate's own. AR Create keeps sending these
 * addresses, so they are translated here for good.
 */
export function stockPathFromCurate(search: string): string | null {
  const old = new URLSearchParams(search);
  const asked = AR_CREATE.find(key => old.has(key));
  if (asked) {
    const next = new URLSearchParams({ view: 'samples' });
    AR_CREATE.forEach(key => { const value = old.get(key); if (value !== null) next.set(key, value); });
    return `/admin/stock?${next}`;
  }
  if (old.has('sampleOrder')) return sampleBatchesFrom(search);
  const entry = old.get('entry');
  return entry && LIBRARY.includes(old.get('tab') ?? '') ? sharedTeaRecordHref(entry) : null;
}
