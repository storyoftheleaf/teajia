import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GatheringTimingShown, GatheringTimingTray, timingPayload } from './GatheringTiming';
import { flowMoments, flowWords } from '../../../lib/tableWords';

describe('how a gathering runs', () => {
  it('offers free flow and a timetable, and the rows only once one is chosen', () => {
    const none = renderToStaticMarkup(<GatheringTimingTray value={{ flow: '', until: '', moments: [], pourersBy: '' }} start="15:00" onChange={() => {}} />);
    expect(none).toContain('Free flow');
    expect(none).toContain('A timetable');
    expect(none).not.toContain('timing-until');
    const table = renderToStaticMarkup(<GatheringTimingTray value={{ flow: 'timetable', until: '19:00', moments: [{ at: '15:30', words: 'Arrive' }], pourersBy: '' }} start="15:30" onChange={() => {}} />);
    expect(table).toContain('From 3:30 until');
    expect(table).toContain('Add a moment');
    expect(table).toContain('Those pouring arrive by');
  });

  it('sends nothing until a kind and a close are chosen, and drops unfinished moments', () => {
    expect(timingPayload({ flow: 'free_flow', until: '', moments: [], pourersBy: '' })).toBeNull();
    expect(timingPayload({ flow: 'timetable', until: '19:00', moments: [{ at: '15:30', words: 'Arrive' }, { at: '16:00', words: ' ' }], pourersBy: '14:45' }))
      .toEqual({ kind: 'timetable', until: '19:00', pourers_by: '14:45', moments: [{ at: '15:30', words: 'Arrive' }] });
    expect(timingPayload({ flow: 'free_flow', until: '20:00', moments: [{ at: '15:00', words: 'x' }], pourersBy: '' }))
      .toEqual({ kind: 'free_flow', until: '20:00', pourers_by: null, moments: [] });
  });

  it('says it to a guest plainly', () => {
    expect(renderToStaticMarkup(<GatheringTimingShown flow="free_flow" start="15:00" until="20:00" moments={[]} />)).toContain('Come when you’re free, 3:00 to 8:00.');
    const html = renderToStaticMarkup(<GatheringTimingShown flow="timetable" start="15:30" until="19:00" moments={flowMoments('[{"at":"15:30","title":"Arrive and settle"}]')} />);
    expect(html).toContain('Arrive and settle');
    expect(html).toContain('Close');
    expect(flowWords('free_flow', '15:00', '20:00')).toBe('Free flow, 3:00 to 8:00');
  });
});
