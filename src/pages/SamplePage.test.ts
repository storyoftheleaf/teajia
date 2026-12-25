import { describe, expect, it } from 'vitest';
import { sampleCurateHref } from './SamplePage';

describe('sampleCurateHref', () => {
  it('opens the linked record in Stock', () => {
    expect(sampleCurateHref({ compassEntryId: 'entry / 1' })).toBe('/admin/stock?view=samples&panel=curate%3Aentry%20%2F%201');
  });

  it('opens Bring in for a sample without a linked record', () => {
    expect(sampleCurateHref({})).toBe('/admin/stock?bring=1');
  });
});
