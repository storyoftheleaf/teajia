import { entryHasBeenTasted, entryIsRejected, type TeaCompassEntry } from './types';

// The steps a sample walks through in Stock's Samples tab (Adrian,
// 2026-12-22): To taste, Tasted, Want, On order, and Archived for the ones he
// passed on. Read from the Curate record each sample already has; nothing new
// is stored. The latest step wins: a tasted tea he wants is Want.

export type SampleStep = 'to_taste' | 'tasted' | 'want' | 'on_order' | 'archived';
export const SAMPLE_STEPS: readonly { value: SampleStep; label: string }[] = [
  { value: 'to_taste', label: 'To taste' },
  { value: 'tasted', label: 'Tasted' },
  { value: 'want', label: 'Want' },
  { value: 'on_order', label: 'On order' },
  { value: 'archived', label: 'Archived' },
];

type StepFacts = Pick<TeaCompassEntry, 'decision' | 'status' | 'sampleState' | 'tasting'>;

/** Where one sample stands. A shelf sample with no Curate record is still to taste. */
export function sampleStepOf(entry: StepFacts | null | undefined): SampleStep {
  if (!entry) return 'to_taste';
  if (entryIsRejected(entry)) return 'archived';
  if (entry.status === 'buying' || entry.status === 'incoming') return 'on_order';
  if (entry.decision === 'selected' || entry.status === 'want') return 'want';
  if (entryHasBeenTasted(entry)) return 'tasted';
  return 'to_taste';
}

export const isSampleStep = (value: string | null | undefined): value is SampleStep =>
  SAMPLE_STEPS.some(step => step.value === value);
