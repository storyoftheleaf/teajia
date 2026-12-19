// How a gathering runs (Adrian, 2026-12-13): "A lot of times the tea sets are
// not that structured. Sometimes they can be that structured for the timing.
// But sometimes someone may just show up when they are free... There might
// even be a requirement for the tea person to arrive before the event."
//
// Two kinds, chosen by the host:
// - a timetable: a few named moments from the start to the close, kept in the
//   session's own flow (events.session_flow, the steps "How the sit goes"
//   already reads), each step carrying its clock time as `at`;
// - free flow: an open window from the start to the close, nothing more.
// Either may say when those pouring arrive by (events.pourers_by). The close
// is events.event_end_date, the same instant every "has it ended" check reads.
// A table may also simply end (Adrian, 2026-12-15: "you don't have start and
// end time"): no kind, only the close and, if given, when those pouring arrive.
//
// Columns: migration 0177. Guard: worker/tests/gathering-timing.test.ts.

import { tableInstant } from './hostTable';

export type TimingKind = 'timetable' | 'free_flow';
export type TimingMoment = { at: string; words: string };
export type GatheringTiming = { kind: TimingKind | null; until: string; moments: TimingMoment[]; pourers_by: string | null };

type Refused = { refused: { status: number; code: string; error: string } };
const refuse = (code: string, error: string): Refused => ({ refused: { status: 400, code, error } });

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const MOMENTS_MAX = 8;
const WORDS_MAX = 60;
const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/**
 * The timing a host sent with a table, read against the table's start
 * ("HH:MM"). Absent or null means the table says nothing of its timing.
 */
export function readGatheringTiming(raw: unknown, start: string): GatheringTiming | null | Refused {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return refuse('gathering_timing', 'Say how the gathering runs.');
  const body = raw as Record<string, unknown>;
  // No kind is a table that simply has an end: no plan.
  const kind = body.kind === undefined || body.kind === null || body.kind === '' ? null : body.kind;
  if (kind !== null && kind !== 'timetable' && kind !== 'free_flow') return refuse('gathering_timing_kind', 'A gathering runs to a timetable or flows freely.');
  const until = typeof body.until === 'string' ? body.until.trim() : '';
  if (!CLOCK.test(until)) return refuse('gathering_timing_until', 'Give the time it closes as hours and minutes.');
  if (minutes(until) <= minutes(start)) return refuse('gathering_timing_until', 'It closes after it begins.');

  let pourersBy: string | null = null;
  if (body.pourers_by !== undefined && body.pourers_by !== null && body.pourers_by !== '') {
    pourersBy = typeof body.pourers_by === 'string' ? body.pourers_by.trim() : '';
    if (!CLOCK.test(pourersBy)) return refuse('gathering_timing_pourers', 'Give the time those pouring arrive by as hours and minutes.');
    if (minutes(pourersBy) > minutes(start)) return refuse('gathering_timing_pourers', 'Those pouring arrive by the start or before it.');
  }

  const moments: TimingMoment[] = [];
  if (kind === 'timetable') {
    const list = Array.isArray(body.moments) ? body.moments : [];
    if (list.length > MOMENTS_MAX) return refuse('gathering_timing_moments', `Keep it to ${MOMENTS_MAX} moments.`);
    for (const item of list) {
      const at = typeof item?.at === 'string' ? item.at.trim() : '';
      const words = typeof item?.words === 'string' ? item.words.trim() : '';
      if (!CLOCK.test(at)) return refuse('gathering_timing_moments', 'Give each moment a time.');
      if (!words) return refuse('gathering_timing_moments', 'Give each moment a few words.');
      if (words.length > WORDS_MAX) return refuse('gathering_timing_moments', `Keep each moment under ${WORDS_MAX} characters.`);
      if (minutes(at) < minutes(start) || minutes(at) > minutes(until)) {
        return refuse('gathering_timing_moments', 'Each moment falls between the start and the close.');
      }
      moments.push({ at, words });
    }
    moments.sort((a, b) => minutes(a.at) - minutes(b.at));
  }
  return { kind, until, moments, pourers_by: pourersBy };
}

/** The timetable as the session's flow: each moment a step, lasting until the next (or the close). */
export function momentsAsFlow(moments: TimingMoment[], until: string) {
  return moments.map((moment, index) => ({
    at: moment.at,
    title: moment.words,
    duration_minutes: minutes(moments[index + 1]?.at ?? until) - minutes(moment.at) || null,
  }));
}

/** Write the timing onto a table already made (date and zone are the table's own). */
export async function setGatheringTiming(
  db: D1Database,
  table: { id: string; account_id: string },
  timing: GatheringTiming | null,
  day: { date: string; timezone: string },
): Promise<void | Refused> {
  if (!timing) {
    await db.prepare(`UPDATE events SET timing_kind = NULL, pourers_by = NULL, updated_at = datetime('now')
      WHERE id = ? AND account_id = ?`).bind(table.id, table.account_id).run();
    return;
  }
  const close = tableInstant(day.date, timing.until, day.timezone);
  if ('refused' in close) return { refused: { status: 400, ...close.refused } };
  const flow = timing.kind === 'timetable' && timing.moments.length > 0 ? JSON.stringify(momentsAsFlow(timing.moments, timing.until)) : null;
  await db.prepare(`UPDATE events SET timing_kind = ?, event_end_date = ?, pourers_by = ?, session_flow = ?, updated_at = datetime('now')
    WHERE id = ? AND account_id = ?`)
    .bind(timing.kind, close.toISOString(), timing.pourers_by, flow, table.id, table.account_id).run();
}
