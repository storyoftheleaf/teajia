// The plan of a gathering, on the table card. Adrian, 2026-12-13: "something
// that works well as a structured as well as something that does not, that's
// free flow, should both be held inside of here. There might even be a
// requirement for the tea person to arrive before the event." And 2026-12-15:
// "It is important that there can be a structure if someone wants to enter
// it. But it should be done in less of a complicated way."
// So the plan is optional and asks no kind: a few written lines (a time and a
// few words each) make a timetable, "Guests may come and go" makes free flow,
// and neither is a table that simply ends. The end itself is the hour's own
// (TableCard's hour tray). The guest page shows the kind and its window
// (GatheringTimingShown). Words: src/lib/tableWords.ts.
import { clockPlus, clockWords, type GatheringFlow, type GatheringMoment } from '../../../lib/tableWords';

export interface GatheringTimingValue {
  flow: GatheringFlow | '';
  until: string;
  moments: GatheringMoment[];
  pourersBy: string;
}

const MOMENTS_MAX = 8;

/** The plan's first lines, already written and spaced across the hours, so a host changes words rather than starting from blank. */
export function readyMoments(start: string, until: string): GatheringMoment[] {
  if (!start) return [];
  const lines: GatheringMoment[] = [{ at: start, words: 'Arrive and settle' }];
  const first = clockPlus(start, 30);
  const last = until ? clockPlus(until, -20) : '';
  if (first && (!until || first < until)) lines.push({ at: first, words: 'First tea' });
  if (last && first && last > first) lines.push({ at: last, words: 'A last cup' });
  return lines;
}

/** The plan in a few words, for its line on the card; '' when there is none. */
export function planWords(value: GatheringTimingValue): string {
  if (value.flow === 'free_flow') return 'Guests come and go';
  const words = value.moments.map(moment => moment.words.trim()).filter(Boolean);
  if (!words.length) return '';
  return words.map((word, i) => (i === 0 ? word : word.charAt(0).toLowerCase() + word.slice(1))).join(', ');
}

/** A time shown as the card writes it ("4:00"), set with the device's own picker laid over it. */
function ClockField({ value, label, onChange, testId, empty = '' }: {
  value: string; label: string; onChange: (time: string) => void; testId?: string; empty?: string;
}) {
  return (
    <label className={`htc-clock${value ? '' : ' htc-clock-empty'}`}>
      <span aria-hidden="true">{value ? clockWords(value) : empty}</span>
      <input type="time" value={value} aria-label={label} data-testid={testId} onChange={event => onChange(event.target.value)} />
    </label>
  );
}

/** The tray under the card's "A plan, if you like" line. */
export function PlanTray({ value, start, onChange }: {
  value: GatheringTimingValue; start: string; onChange: (next: Partial<GatheringTimingValue>) => void;
}) {
  const setMoment = (index: number, next: Partial<GatheringMoment>) =>
    onChange({ moments: value.moments.map((moment, i) => (i === index ? { ...moment, ...next } : moment)) });
  const comeAndGo = value.flow === 'free_flow';
  return (
    <div className="htc-plan" data-testid="table-card-plan">
      {!comeAndGo && (
        <ol className="htc-moments" aria-label="The plan">
          {value.moments.map((moment, index) => (
            <li key={index} className="htc-moment">
              <ClockField value={moment.at} label={`Line ${index + 1} time`} onChange={at => setMoment(index, { at })} />
              <input type="text" className="htc-moment-words" value={moment.words} maxLength={60} placeholder="What happens" aria-label={`Line ${index + 1} words`}
                onChange={event => setMoment(index, { words: event.target.value })} />
              <button type="button" className="htc-moment-off tap-target" aria-label={`Take off line ${index + 1}`}
                onClick={() => onChange({ moments: value.moments.filter((_, i) => i !== index) })}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4L12 12M12 4L4 12" /></svg>
              </button>
            </li>
          ))}
          {value.moments.length < MOMENTS_MAX && (
            <li>
              <button type="button" className="htc-moment-add tap-target" data-testid="plan-add-line"
                onClick={() => onChange({ moments: [...value.moments, { at: value.moments.at(-1)?.at ?? start, words: '' }] })}>
                <span aria-hidden="true">+</span><i>Another moment</i>
              </button>
            </li>
          )}
        </ol>
      )}
      <label className="htc-tick">
        <input type="checkbox" checked={comeAndGo} data-testid="plan-come-and-go"
          onChange={event => onChange({ flow: event.target.checked ? 'free_flow' : '' })} />
        <span>Guests may come and go</span>
      </label>
      <div className="htc-plan-row">
        <span>Those pouring arrive by</span>
        <ClockField value={value.pourersBy} label="Those pouring arrive by" testId="timing-pourers" empty="a time, if you like"
          onChange={pourersBy => onChange({ pourersBy })} />
      </div>
    </div>
  );
}

/**
 * What the guest page says of how it runs. The pour invite shows it too, to
 * someone asked to pour (`pourer`): they are told when it is open and when
 * those pouring arrive by, since they lock in their own hours.
 */
export function GatheringTimingShown({ flow, start, until, moments, pourer = false, pourersBy = null }: {
  flow: GatheringFlow; start: string; until: string; moments: GatheringMoment[]; pourer?: boolean; pourersBy?: string | null;
}) {
  return (
    <section className="mt-4 rounded-card border border-tea-border bg-tea-surface p-4" data-testid="session-timing" aria-label="The plan">
      {flow === 'free_flow' ? (
        <>
          <p className="label-caps text-tea-gold">Free flow</p>
          <p className="mt-1 font-body text-ui-15 text-tea-text">
            {pourer ? `Open from ${clockWords(start)} to ${clockWords(until)}. Guests come and go.` : `Come when you’re free, ${clockWords(start)} to ${clockWords(until)}.`}
          </p>
        </>
      ) : (
        <>
          <p className="label-caps text-tea-gold">The timetable</p>
          <ol className="mt-2 space-y-1">
            {moments.map((moment, index) => (
              <li key={index} className="flex gap-4 font-body text-ui-15 text-tea-text">
                <span className="w-12 shrink-0 font-sans tabular-nums text-tea-gold">{clockWords(moment.at)}</span>
                <span>{moment.words}</span>
              </li>
            ))}
            <li className="flex gap-4 font-body text-ui-15 text-tea-text-sec">
              <span className="w-12 shrink-0 font-sans tabular-nums text-tea-gold">{clockWords(until)}</span>
              <span>Close</span>
            </li>
          </ol>
        </>
      )}
      {pourer && pourersBy && (
        <p className="mt-2 font-body text-ui-14 text-tea-text-sec" data-testid="timing-pourers-by">
          Those pouring arrive by <span className="font-sans tabular-nums text-tea-gold">{clockWords(pourersBy)}</span> to set up.
        </p>
      )}
    </section>
  );
}

/**
 * The card's timing as the table's create or change call sends it, or null
 * with no end. The kind is worked out, never asked: come and go is free flow,
 * written lines are a timetable, and neither is a table that simply ends.
 */
export function timingPayload(value: GatheringTimingValue) {
  if (!value.until) return null;
  const moments = value.moments.filter(moment => moment.at && moment.words.trim());
  const kind = value.flow === 'free_flow' ? 'free_flow' as const : moments.length ? 'timetable' as const : null;
  return {
    kind,
    until: value.until,
    pourers_by: value.pourersBy || null,
    moments: kind === 'timetable' ? moments : [],
  };
}
