import { useCallback, useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CapsTabs } from '../../../../components/shared/CapsTabs';
import { SAMPLE_STEPS, isSampleStep, sampleStepOf, type SampleStep } from '../../../../components/curate/sampleSteps';
import type { LibraryFilters, TeaCompassEntry } from '../../../../components/curate/types';
import { DATE_OPTIONS, VERDICT_OPTIONS, entryMatchesLibraryFilters, tripWords } from '../../../../components/curate/libraryFilterMatch';
import { api } from '../../../../lib/api';
import { matchesShortCode, parseShortCode } from '../../../../lib/shortCodes';
import { toCamelCase } from '../../../../lib/teaCompassSync';
import type { Product } from '../../../types';
import { useSupplierCodes } from '../../../hooks/useTeaShortCode';
import { withParam } from '../helpers';
import { isSampleRow, linkedEntryId } from '../sampleRows';
import type { SampleHolding } from '../phone/PhoneSamplesList';
import { Words } from './StockViewOptions';
import { ManagePageLink } from '../../../../components/ManagePageLink';

/** The Samples tab's own filter row (Adrian, 2026-12-22): the steps a sample
 *  walks through, each with its count, in place of the Show menu. The step is
 *  a refinement in the address (?step=); Archived also brings back the teas he
 *  passed on, which the list otherwise leaves out. */
/** Nobody tastes a cup; the steps are the same. */
const WARE_WORDS: Partial<Record<SampleStep, string>> = { to_taste: 'To try', tasted: 'Tried' };

/** What else narrows Samples, each a group of words in View options and one key
 *  in the address (Curate's Library filters, brought over 2026-12-25). */
const FINDERS = [
  { key: 'missing', label: 'Missing', options: [['price', 'Price'], ['type', 'Type'], ['origin', 'Origin'], ['photo', 'Photo'], ['notes', 'Notes']] },
  { key: 'verdict', label: 'Verdict', options: VERDICT_OPTIONS },
  { key: 'added', label: 'Added', options: DATE_OPTIONS },
] as const;
/** Every key Samples keeps in the address, for Clear all. */
export const SAMPLE_PARAMS = ['step', ...FINDERS.map(finder => finder.key), 'trip', 'visit'];

/** The trips and visits teas were met on. They open to the people who source tea; for anyone else there are none. */
function useTrips(accountId: string | null, on: boolean) {
  const { data } = useQuery({
    queryKey: ['curate-trips', accountId], enabled: on && !!accountId, retry: false, staleTime: 300_000,
    queryFn: async () => {
      const [trips, visits] = await Promise.all([api.curateContext.listJourneys(), api.curateContext.listVisits()]);
      return { journeys: new Map(trips.journeys.map(trip => [trip.id, trip])), visits: new Map(visits.visits.map(visit => [visit.id, visit])) };
    },
  });
  return data ?? NO_TRIPS;
}
const NO_TRIPS = { journeys: new Map(), visits: new Map() } as const;

export function useSampleSteps({ products, entries, holdings, on, wares = false, accountId }: {
  products: readonly Product[]; entries: readonly TeaCompassEntry[]; holdings: readonly SampleHolding[] | undefined; on: boolean; wares?: boolean; accountId: string | null;
}) {
  const [params, setParams] = useSearchParams();
  const read = (key: string) => (on ? params.get(key) : null);
  const raw = read('step');
  const step = isSampleStep(raw) ? raw : null;
  const [missing, verdict, added, trip, visit] = ['missing', 'verdict', 'added', 'trip', 'visit'].map(read);
  const { journeys, visits } = useTrips(accountId, on);
  const codes = useSupplierCodes();
  const recordOf = useMemo(() => {
    const byId = new Map(entries.map(entry => [entry.id, entry]));
    // A Curate tea this device has not loaded yet is read from what the server sent.
    const sent = new Map((holdings ?? []).map(holding => [String(holding.entry.id), holding.entry]));
    return (product: Product): TeaCompassEntry | null => {
      const id = linkedEntryId(product, entries) ?? '';
      const row = sent.get(id);
      return byId.get(id) ?? (row ? toCamelCase(row) : null);
    };
  }, [entries, holdings]);
  /** A sample with no Curate record has no trip or verdict, and lacks what its own row lacks. */
  const fits = useCallback((product: Product) => {
    if (!missing && !verdict && !added && !trip && !visit) return true;
    const record = recordOf(product);
    if (!record) return !verdict && !added && !trip && !visit && (missing === 'price' ? product.costAmount == null
      : missing === 'type' ? !product.type : missing === 'origin' ? !product.originRegion?.trim() : missing === 'photo' ? !product.imageUrl?.trim() : !product.description?.trim());
    if (missing === 'photo' && product.imageUrl?.trim()) return false; // the shelf has one
    return entryMatchesLibraryFilters(record, {
      ...(missing === 'photo' ? { photos: 'without' } : missing ? { missing } : {}), verdict, date: added, journey: trip, place: visit,
    } as LibraryFilters);
  }, [recordOf, missing, verdict, added, trip, visit]);
  const matches = useCallback((product: Product) => fits(product) && (!step || sampleStepOf(recordOf(product)) === step), [fits, step, recordOf]);
  const narrowed = !!(step || missing || verdict || added || trip || visit);
  const shown = useMemo(() => narrowed ? products.filter(product => isSampleRow(product) && matches(product)) : [...products], [products, narrowed, matches]);
  /** A search also reads the tea's code, year, place, notes and the trip it was met on. */
  const alsoFound = useCallback((product: Product, query: string) => {
    if (!isSampleRow(product)) return false;
    const record = recordOf(product);
    if (!record) return false;
    const code = parseShortCode(query);
    if (code) return matchesShortCode(code, codes.get(record.linkedCustomerId || record.vendorId || ''), record.vendorTeaNumber, record.category);
    return `${record.year ?? ''} ${record.originRegion ?? ''} ${record.notes} ${tripWords(record, journeys, visits)}`.toLowerCase().includes(query.trim().toLowerCase());
  }, [recordOf, codes, journeys, visits]);
  const { counts, met } = useMemo(() => {
    const counts = new Map<SampleStep, number>();
    // The phone's list adds the Curate rows itself, so what they were met on is read from what was sent.
    const side = (holdings ?? []).filter(({ entry }) => (entry.category === 'teaware') === wares);
    const met = { trips: new Set(side.map(({ entry }) => String(entry.journey_id ?? '')).filter(Boolean)), visits: new Set(side.map(({ entry }) => String(entry.visit_id ?? '')).filter(Boolean)) };
    // A chosen one stays listed, so it can be seen and tapped off on either side.
    if (trip) met.trips.add(trip);
    if (visit) met.visits.add(visit);
    if (on) for (const product of products) if (isSampleRow(product)) {
      const record = recordOf(product);
      if (record?.journeyId) met.trips.add(record.journeyId);
      if (record?.visitId) met.visits.add(record.visitId);
      if (fits(product)) counts.set(sampleStepOf(record), (counts.get(sampleStepOf(record)) ?? 0) + 1);
    }
    return { counts, met };
  }, [on, products, holdings, wares, trip, visit, recordOf, fits]);
  if (!on) return { step: null, shown, matches, alsoFound: undefined, active: NONE, stepChoice: null, bar: null, words: null };
  const choose = (key: string, next: string | null) => setParams(current => withParam(current, key, next), { replace: true }); // history: refine
  const steps = SAMPLE_STEPS.map(option => ({ id: option.value, label: wares ? WARE_WORDS[option.value] ?? option.label : option.label }));
  const bar = <div className="way-bar"><CapsTabs<SampleStep | 'all'> ariaLabel="Sample steps" active={step ?? 'all'}
    onChange={id => choose('step', id === 'all' || id === step ? null : id)}
    tabs={[{ id: 'all', label: 'All' }, ...steps.map(option => ({ ...option, count: option.id === 'archived' ? undefined : counts.get(option.id) ?? 0 }))]} /><ManagePageLink id="samples" /></div>;
  // Only the trips and places these teas were met on.
  const finders: { key: string; label: string; options: (readonly [string, string])[] }[] = [...FINDERS.map(finder => ({ ...finder, options: [...finder.options] })),
    { key: 'trip', label: 'Trip', options: [...met.trips].flatMap(id => { const it = journeys.get(id); return it ? [[id, [it.name, it.year].filter(Boolean).join(' ')] as const] : []; }) },
    { key: 'visit', label: 'Place', options: [...met.visits].flatMap(id => { const it = visits.get(id); return it ? [[id, [it.place, it.vendor_name].filter(Boolean).join(' · ')] as const] : []; }) }];
  /** The laptop has the steps in its own row; the phone has them here. */
  const words = (withSteps: boolean) => <>
    {[...(withSteps ? [{ key: 'step', label: 'Step', options: steps.map(option => [option.id, option.label] as const) }] : []), ...finders].filter(finder => finder.options.length > 0)
      .map(finder => <Words key={finder.key} label={finder.label} value={params.get(finder.key) ?? ''} options={finder.options}
        onChange={value => choose(finder.key, value === params.get(finder.key) ? null : value)} />)}
    {withSteps && <ManagePageLink id="samples" />}
  </>;
  const active = finders.flatMap(finder => finder.options.filter(([value]) => value === params.get(finder.key)).map(([, label]) => `${finder.label}: ${label}`));
  /** The phone has no step row, so a chosen step is said with the rest. */
  const stepChoice = step ? `Step: ${steps.find(option => option.id === step)!.label}` : null;
  return { step, shown, matches, alsoFound, active, stepChoice, bar, words };
}
const NONE: string[] = [];
