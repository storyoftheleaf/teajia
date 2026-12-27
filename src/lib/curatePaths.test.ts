import { describe, expect, it } from 'vitest';
import { sampleBatchesHref, stockPathFromCurate, stockPathFromCurateV2 } from './curatePaths';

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
  it('opens the Samples sheet, and the batch a link names', () => {
    expect(stockPathFromCurate('?sampleOrder=open')).toBe(sampleBatchesHref());
    expect(stockPathFromCurate('?tab=library&sampleOrder=manage&set=a%26b')).toBe('/admin/stock?view=samples&samples=1&sampleBatch=a%26b');
  });
  it('opens each closed Curate screen where its work is now', () => {
    const opens: Array<[string, string]> = [
      ['', '?view=samples'], ['?tab=library', '?view=samples'], ['?tab=samples', '?view=samples'],
      ['?tab=library&show=waiting&group=reach', '?view=needs'],
      ['?tab=buying', '?view=way'], ['?tab=ledger', '?view=way'],
      ['?tab=sourcing', '?bring=1'], ['?capture=teaware', '?bring=1'], ['?tab=library&bring=1', '?bring=1'],
      ['?tags=1', '?tags=1'],
      ['?tab=sourcing&samples=1&sampleBatch=s1', '?view=samples&samples=1&sampleBatch=s1'],
      ['?tab=library&show=waiting&arrival=tea:e1', '?view=needs&arrival=tea%3Ae1'],
      ['?tab=sourcing&entry=import-1', '?view=samples&panel=curate%3Aimport-1'],
    ];
    for (const [search, to] of opens) expect(stockPathFromCurate(search), search).toBe(`/admin/stock${to}`);
  });
  it('opens version 2 addresses too, whose first screen was Today', () => {
    expect(stockPathFromCurateV2('')).toBe('/admin/stock?view=needs');
    expect(stockPathFromCurateV2('?tab=table')).toBe('/admin/stock?bring=1');
    expect(stockPathFromCurateV2('?tab=orders')).toBe('/admin/stock?view=way');
    expect(stockPathFromCurateV2('?tab=teas&entry=e1')).toBe('/admin/stock?view=samples&panel=curate%3Ae1');
  });
});
