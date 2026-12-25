import { SHOWN_NAME_LABEL, useShownName } from '../../lib/shownName';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { EmailConsentBox } from '../shared/EmailConsentBox';

/** The account page's choice of what a shop sees: a first name, or "someone". Saved as it is ticked. */
export function ShownNameSettings() {
  const { answer, change } = useShownName();
  return (
    <section aria-labelledby="shown-name-heading" className="room-group" data-testid="shown-name-settings">
      <h2 id="shown-name-heading" className={TYPOGRAPHY_CLASSES.h3}>Your name</h2>
      {answer.isPending && <p role="status" className="mt-3 text-ui-12 text-tea-text-dim">Checking…</p>}
      {answer.isError && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-ui-12 text-tea-text-sec">
          <span>Could not load your choice.</span>
          <button type="button" className="tap-target min-h-tap text-tea-gold" onClick={() => void answer.refetch()}>Try again</button>
        </div>
      )}
      {answer.data !== undefined && (
        <div className="mt-2">
          <EmailConsentBox id="shown-name" checked={answer.data} disabled={change.isPending} onChange={shown => change.mutate(shown)} label={SHOWN_NAME_LABEL} />
          {change.isError && <p role="alert" className="mt-2 text-ui-12 text-tea-text">That did not save. Try again.</p>}
        </div>
      )}
    </section>
  );
}
