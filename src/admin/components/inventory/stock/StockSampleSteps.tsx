import { useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CapsTabs } from '../../../../components/shared/CapsTabs';
import { SAMPLE_STEPS, isSampleStep, sampleStepOf, type SampleStep } from '../../../../components/curate/sampleSteps';
import type { TeaCompassEntry } from '../../../../components/curate/types';
import { toCamelCase } from '../../../../lib/teaCompassSync';
import type { Product } from '../../../types';
import { withParam } from '../helpers';
import { isSampleRow, linkedEntryId } from '../sampleRows';
import type { SampleHolding } from '../phone/PhoneSamplesList';

/** The Samples tab's own filter row (Adrian, 2026-12-22): the steps a sample
 *  walks through, each with its count, in place of the Show menu. The step is
 *  a refinement in the address (?step=); Archived also brings back the teas he
 *  passed on, which the list otherwise leaves out. */
/** Nobody tastes a cup; the steps are the same. */
const WARE_WORDS: Partial<Record<SampleStep, string>> = { to_taste: 'To try', tasted: 'Tried' };

export function useSampleSteps(products: readonly Product[], entries: readonly TeaCompassEntry[], holdings: readonly SampleHolding[] | undefined, on: boolean, wares = false): { step: SampleStep | null; shown: Product[]; bar: ReactNode } {
  const [params, setParams] = useSearchParams();
  const raw = params.get('step');
  const step = on && isSampleStep(raw) ? raw : null;
  const stepOf = useMemo(() => {
    const byId = new Map(entries.map(entry => [entry.id, entry]));
    // A Curate tea this device has not loaded yet is read from what the server sent.
    const sent = new Map((holdings ?? []).map(holding => [String(holding.entry.id), holding.entry]));
    return (product: Product) => {
      const id = linkedEntryId(product, entries) ?? '';
      const row = sent.get(id);
      return sampleStepOf(byId.get(id) ?? (row ? toCamelCase(row) : null));
    };
  }, [entries, holdings]);
  const shown = useMemo(() => step ? products.filter(product => isSampleRow(product) && stepOf(product) === step) : [...products], [products, step, stepOf]);
  const counts = useMemo(() => {
    const tally = new Map<SampleStep, number>();
    if (on) for (const product of products) if (isSampleRow(product)) tally.set(stepOf(product), (tally.get(stepOf(product)) ?? 0) + 1);
    return tally;
  }, [on, products, stepOf]);
  if (!on) return { step: null, shown, bar: null };
  const choose = (next: SampleStep | null) => setParams(current => withParam(current, 'step', next), { replace: true }); // history: refine
  const bar = <CapsTabs<SampleStep | 'all'> ariaLabel="Sample steps" active={step ?? 'all'}
    onChange={id => choose(id === 'all' || id === step ? null : id)}
    tabs={[{ id: 'all', label: 'All' }, ...SAMPLE_STEPS.map(option => ({ id: option.value, label: wares ? WARE_WORDS[option.value] ?? option.label : option.label,
      count: option.value === 'archived' ? undefined : counts.get(option.value) ?? 0 }))]} />;
  return { step, shown, bar };
}
