// How a gathering runs, on the table card (Adrian, 2026-12-13): "something
// that works well as a structured as well as something that does not, that's
// free flow, should both be held inside of here. There might even be a
// requirement for the tea person to arrive before the event."
// The host picks one of two kinds, the close, the moments of a timetable,
// and, if they like, when those pouring arrive by. The guest page shows the
// kind and its window (GatheringTimingShown). Words: src/lib/tableWords.ts.
import { clockWords, type GatheringFlow, type GatheringMoment } from '../../../lib/tableWords';

export interface GatheringTimingValue {
  flow: GatheringFlow | '';
  until: string;
  moments: GatheringMoment[];
  pourersBy: string;
}

const KINDS: { flow: GatheringFlow; name: string; happens: string }[] = [
  { flow: 'free_flow', name: 'Free flow', happens: 'People come and go within a window.' },
  { flow: 'timetable', name: 'A timetable', happens: 'A few set moments, from start to close.' },
];

/** The tray under the card's "How it runs" line. */
export function GatheringTimingTray({ value, start, onChange }: {
  value: GatheringTimingValue; start: string; onChange: (next: Partial<GatheringTimingValue>) => void;
}) {
  const setMoment = (index: number, next: Partial<GatheringMoment>) =>
    onChange({ moments: value.moments.map((moment, i) => (i === index ? { ...moment, ...next } : moment)) });
  return (
    <div className="htc-timing" data-testid="table-card-timing">
      <div className="htc-doors" role="radiogroup" aria-label="How it runs">
        {KINDS.map(kind => (
          <button key={kind.flow} type="button" role="radio" aria-checked={value.flow === kind.flow} className="htc-door htc-door-plain"
            data-testid={`timing-${kind.flow}`}
            onClick={() => onChange({
              flow: kind.flow,
              moments: kind.flow === 'timetable' && value.moments.length === 0 && start ? [{ at: start, words: 'Arrive and settle' }] : value.moments,
            })}>
            <span>{kind.name}<i>{kind.happens}</i></span>
          </button>
        ))}
      </div>
      {value.flow && (
        <div className="htc-timing-rows">
          <label className="htc-timing-row">
            <span>{start ? `From ${clockWords(start)} until` : 'Until'}</span>
            <input type="time" value={value.until} aria-label="It closes at" data-testid="timing-until"
              onChange={event => onChange({ until: event.target.value })} />
          </label>
          {value.flow === 'timetable' && (
            <ol className="htc-moments" aria-label="The moments">
              {value.moments.map((moment, index) => (
                <li key={index} className="htc-moment">
                  <input type="time" value={moment.at} aria-label={`Moment ${index + 1} time`}
                    onChange={event => setMoment(index, { at: event.target.value })} />
                  <input type="text" value={moment.words} maxLength={60} placeholder="What happens" aria-label={`Moment ${index + 1} words`}
                    onChange={event => setMoment(index, { words: event.target.value })} />
                  <button type="button" className="htc-moment-off tap-target" aria-label={`Take off moment ${index + 1}`}
                    onClick={() => onChange({ moments: value.moments.filter((_, i) => i !== index) })}>
                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4L12 12M12 4L4 12" /></svg>
                  </button>
                </li>
              ))}
              {value.moments.length < 8 && (
                <li>
                  <button type="button" className="btn-quiet tap-target" data-testid="timing-add-moment"
                    onClick={() => onChange({ moments: [...value.moments, { at: value.moments.at(-1)?.at ?? start, words: '' }] })}>
                    Add a moment
                  </button>
                </li>
              )}
            </ol>
          )}
          <label className="htc-timing-row">
            <span>Those pouring arrive by <i>(if you like)</i></span>
            <input type="time" value={value.pourersBy} aria-label="Those pouring arrive by" data-testid="timing-pourers"
              onChange={event => onChange({ pourersBy: event.target.value })} />
          </label>
        </div>
      )}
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
    <section className="mt-4 rounded-card border border-tea-border bg-tea-surface p-4" data-testid="session-timing" aria-label="How it runs">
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

/** The card's timing as the table's create or change call sends it, or null when not chosen. */
export function timingPayload(value: GatheringTimingValue) {
  if (!value.flow || !value.until) return null;
  return {
    kind: value.flow,
    until: value.until,
    pourers_by: value.pourersBy || null,
    moments: value.flow === 'timetable' ? value.moments.filter(moment => moment.at && moment.words.trim()) : [],
  };
}
