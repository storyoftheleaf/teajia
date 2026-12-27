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

/**
 * Where an old Curate address (`/admin/compass?...`) opens in Stock. The page is
 * closed, but AR Create and old bookmarks keep sending these addresses, so they
 * are translated here for good.
 */
export function stockPathFromCurate(search: string): string {
  const old = new URLSearchParams(search);
  const asked = AR_CREATE.find(key => old.has(key));
  if (asked) {
    const next = new URLSearchParams({ view: 'samples' });
    AR_CREATE.forEach(key => { const value = old.get(key); if (value !== null) next.set(key, value); });
    return `/admin/stock?${next}`;
  }
  if (old.has('sampleOrder')) return sampleBatchesFrom(search);
  const entry = old.get('entry');
  if (entry) return sharedTeaRecordHref(entry);
  if (old.get('tags') === '1') return '/admin/stock?tags=1';
  if (old.get('samples') === '1') return sampleBatchesHref(old.get('sampleBatch') ?? undefined);
  const arrival = old.get('arrival');
  if (arrival?.startsWith('tea:')) return `/admin/stock?${new URLSearchParams({ view: 'needs', arrival })}`;
  const tab = old.get('tab') ?? '';
  if (tab === 'today' || old.get('show') === 'waiting') return '/admin/stock?view=needs';
  if (['buying', 'ledger', 'orders'].includes(tab)) return '/admin/stock?view=way';
  if (['sourcing', 'capture', 'table'].includes(tab) || old.has('capture') || old.get('bring') === '1') return '/admin/stock?bring=1';
  return '/admin/stock?view=samples';
}

/** Version 2 (`/admin/compass/v2`) opened on Today when its address named no screen. */
export function stockPathFromCurateV2(search: string): string {
  const old = new URLSearchParams(search);
  if (!old.has('tab')) old.set('tab', 'today');
  return stockPathFromCurate(`?${old}`);
}
