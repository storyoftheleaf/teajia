import '../../../../styles/manage-rooms.css';
import { useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../../../components/shared/Button';
import { SAMPLE_STEPS, isSampleStep, sampleStepOf, type SampleStep } from '../../../../components/curate/sampleSteps';
import type { TeaCompassEntry } from '../../../../components/curate/types';
import type { Product } from '../../../types';
import { withParam } from '../helpers';
import { isSampleRow, linkedEntryId } from '../sampleRows';

/** The Samples tab's own filter row (Adrian, 2026-12-22): the steps a sample
 *  walks through, each with its count, in place of the Show menu. The step is
 *  a refinement in the address (?step=); Archived also brings back the teas he
 *  passed on, which the list otherwise leaves out. */
export function useSampleSteps(products: readonly Product[], entries: readonly TeaCompassEntry[], on: boolean): { step: SampleStep | null; shown: Product[]; bar: ReactNode } {
  const [params, setParams] = useSearchParams();
  const raw = params.get('step');
  const step = on && isSampleStep(raw) ? raw : null;
  const stepOf = useMemo(() => {
    const byId = new Map(entries.map(entry => [entry.id, entry]));
    return (product: Product) => sampleStepOf(byId.get(linkedEntryId(product, entries) ?? '') ?? null);
  }, [entries]);
  const shown = useMemo(() => step ? products.filter(product => isSampleRow(product) && stepOf(product) === step) : [...products], [products, step, stepOf]);
  const counts = useMemo(() => {
    const tally = new Map<SampleStep, number>();
    if (on) for (const product of products) if (isSampleRow(product)) tally.set(stepOf(product), (tally.get(stepOf(product)) ?? 0) + 1);
    return tally;
  }, [on, products, stepOf]);
  if (!on) return { step: null, shown, bar: null };
  const choose = (next: SampleStep | null) => setParams(current => withParam(current, 'step', next), { replace: true }); // history: refine
  const bar = <div role="group" aria-label="Sample steps" className="stock-sample-steps" data-testid="stock-sample-steps">
    <Button variant="plain" type="button" aria-pressed={!step} onClick={() => choose(null)}>All</Button>
    {SAMPLE_STEPS.map(option => <Button key={option.value} variant="plain" type="button" aria-pressed={step === option.value} onClick={() => choose(step === option.value ? null : option.value)}>
      {option.label}{option.value !== 'archived' && <span>{counts.get(option.value) ?? 0}</span>}
    </Button>)}
  </div>;
  return { step, shown, bar };
}
