// A pourer locks in their hours (Adrian, 2026-12-13): a timetable starts on
// its whole span, free flow starts empty so they choose.
import { describe, expect, it } from 'vitest';
import { firstWindow, windowProblem } from './PourInvitePage';
import { pourerWords } from '../components/host/PourInvites';

describe('the pourer’s hours', () => {
  it('a timetable starts from when pourers arrive to the close; free flow starts empty', () => {
    expect(firstWindow({ timing_kind: 'timetable', start: '15:30', until: '19:00', pourers_by: '14:45', answer: null })).toEqual({ from: '14:45', until: '19:00' });
    expect(firstWindow({ timing_kind: 'free_flow', start: '15:00', until: '20:00', pourers_by: null, answer: null })).toEqual({ from: '', until: '' });
    expect(firstWindow({ timing_kind: 'free_flow', start: '15:00', until: '20:00', pourers_by: null, answer: { arrive_from: '16:00', arrive_until: '18:00', needs: null } }))
      .toEqual({ from: '16:00', until: '18:00' });
  });

  it('asks for both ends, in order, before the close', () => {
    expect(windowProblem('', '18:00', '20:00')).toBe('Choose when you’ll be there.');
    expect(windowProblem('18:00', '15:00', '20:00')).toBe('You leave after you arrive.');
    expect(windowProblem('20:30', '21:00', '20:00')).toBe('It closes at 8:00.');
    expect(windowProblem('15:00', '18:00', '20:00')).toBeNull();
  });

  it('the host reads each answer plainly', () => {
    const base = { id: 'p', token: 't', name: 'Sam', needs: null, arrive_from: null, arrive_until: null };
    expect(pourerWords({ ...base, status: 'invited' })).toBe('Asked');
    expect(pourerWords({ ...base, status: 'yes', arrive_from: '15:00', arrive_until: '18:00' })).toBe('Joining, there from 3:00 to 6:00');
    expect(pourerWords({ ...base, status: 'no' })).toBe('Not this time');
  });
});
