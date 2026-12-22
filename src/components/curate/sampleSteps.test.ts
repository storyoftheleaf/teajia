import { describe, expect, it } from 'vitest';
import { sampleStepOf } from './sampleSteps';

const entry = (patch: Record<string, unknown> = {}) => ({ decision: undefined, status: 'noted', sampleState: null, tasting: undefined, ...patch }) as never;

describe('sampleStepOf', () => {
  it('reads each step from the Curate record, the latest step winning', () => {
    expect(sampleStepOf(null)).toBe('to_taste');
    expect(sampleStepOf(entry())).toBe('to_taste');
    expect(sampleStepOf(entry({ tasting: { quality: 7 } }))).toBe('tasted');
    expect(sampleStepOf(entry({ tasting: { quality: 7 }, decision: 'selected' }))).toBe('want');
    expect(sampleStepOf(entry({ status: 'want' }))).toBe('want');
    expect(sampleStepOf(entry({ decision: 'selected', status: 'incoming' }))).toBe('on_order');
    expect(sampleStepOf(entry({ status: 'buying' }))).toBe('on_order');
    expect(sampleStepOf(entry({ decision: 'passed_on', status: 'incoming' }))).toBe('archived');
    expect(sampleStepOf(entry({ status: 'pass' }))).toBe('archived');
  });
});
