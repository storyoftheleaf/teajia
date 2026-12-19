import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GatheringTimingShown, PlanTray, planWords, readyMoments, timingPayload } from './GatheringTiming';
import { flowMoments, flowWords, rangeWords } from '../../../lib/tableWords';

describe('how a gathering runs', () => {
  it('asks no kind: written lines, a come-and-go tick, and when those pouring arrive', () => {
    const plan = renderToStaticMarkup(<PlanTray value={{ flow: '', until: '18:00', moments: [{ at: '16:00', words: 'Arrive and settle' }], pourersBy: '' }} start="16:00" onChange={() => {}} />);
    expect(plan).toContain('Another moment');
    expect(plan).toContain('Guests may come and go');
    expect(plan).toContain('Those pouring arrive by');
    expect(plan).not.toContain('Free flow');
    expect(plan).not.toContain('A timetable');
    const flowing = renderToStaticMarkup(<PlanTray value={{ flow: 'free_flow', until: '18:00', moments: [{ at: '16:00', words: 'x' }], pourersBy: '' }} start="16:00" onChange={() => {}} />);
    expect(flowing).not.toContain('Another moment');
  });

  it('starts the plan from ready lines spaced across the hours, and says it in a few words', () => {
    expect(readyMoments('16:00', '18:00')).toEqual([
      { at: '16:00', words: 'Arrive and settle' }, { at: '16:30', words: 'First tea' }, { at: '17:40', words: 'A last cup' },
    ]);
    expect(planWords({ flow: '', until: '18:00', moments: readyMoments('16:00', '18:00'), pourersBy: '' })).toBe('Arrive and settle, first tea, a last cup');
    expect(planWords({ flow: 'free_flow', until: '18:00', moments: [], pourersBy: '' })).toBe('Guests come and go');
    expect(planWords({ flow: '', until: '18:00', moments: [], pourersBy: '' })).toBe('');
  });

  it('works out the kind: an end alone, written lines, or come and go', () => {
    expect(timingPayload({ flow: '', until: '', moments: [], pourersBy: '' })).toBeNull();
    expect(timingPayload({ flow: '', until: '18:00', moments: [{ at: '16:00', words: ' ' }], pourersBy: '15:30' }))
      .toEqual({ kind: null, until: '18:00', pourers_by: '15:30', moments: [] });
    expect(timingPayload({ flow: '', until: '19:00', moments: [{ at: '15:30', words: 'Arrive' }, { at: '16:00', words: ' ' }], pourersBy: '14:45' }))
      .toEqual({ kind: 'timetable', until: '19:00', pourers_by: '14:45', moments: [{ at: '15:30', words: 'Arrive' }] });
    expect(timingPayload({ flow: 'free_flow', until: '20:00', moments: [{ at: '15:00', words: 'x' }], pourersBy: '' }))
      .toEqual({ kind: 'free_flow', until: '20:00', pourers_by: null, moments: [] });
    expect(rangeWords('16:00', '18:00')).toBe('4:00 to 6:00 in the afternoon');
    expect(rangeWords('10:00', '14:00')).toBe('10:00 in the morning to 2:00 in the afternoon');
  });

  it('says it to a guest plainly', () => {
    expect(renderToStaticMarkup(<GatheringTimingShown flow="free_flow" start="15:00" until="20:00" moments={[]} />)).toContain('Come when you’re free, 3:00 to 8:00.');
    const html = renderToStaticMarkup(<GatheringTimingShown flow="timetable" start="15:30" until="19:00" moments={flowMoments('[{"at":"15:30","title":"Arrive and settle"}]')} />);
    expect(html).toContain('Arrive and settle');
    expect(html).toContain('Close');
    expect(flowWords('free_flow', '15:00', '20:00')).toBe('Free flow, 3:00 to 8:00');
  });
});
