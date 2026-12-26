import { describe, expect, it } from 'vitest';
import { stockPathFromCurate } from './curatePaths';

describe('old Curate addresses that open in Stock', () => {
  it('opens a transcript or a computer from AR Create over the samples, encoded', () => {
    expect(stockPathFromCurate('?tab=library&arSource=talk_1')).toBe('/admin/stock?view=samples&arSource=talk_1');
    expect(stockPathFromCurate('?tab=library&arPair=AB%26C')).toBe('/admin/stock?view=samples&arPair=AB%26C');
    // An empty id still opens, so the page can say the link is incomplete.
    expect(stockPathFromCurate('?arSource=')).toBe('/admin/stock?view=samples&arSource=');
  });
  it("opens a tea's record on its sample in Stock", () => {
    expect(stockPathFromCurate('?tab=library&entry=tea-1')).toBe('/admin/stock?view=samples&panel=curate%3Atea-1');
  });
  it('leaves the screens Curate still holds', () => {
    for (const search of ['', '?tab=buying', '?tab=library', '?sampleOrder=manage&set=s1', '?entry=import-1', '?tab=sourcing&entry=import-1']) {
      expect(stockPathFromCurate(search), search).toBeNull();
    }
  });
});
