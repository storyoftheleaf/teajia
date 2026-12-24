import { teaCountWords, type KeepTeaser } from '../../lib/keepTeaser';

/**
 * The head of the sign-in and sign-up pages when an invoice, a table or a tea
 * sent the person there: who the teas are from and the teas themselves, the
 * seat they are keeping, or the one tea, in place of "Join Teajia" or
 * "Welcome back" (a newcomer from an invoice or a table is not coming back).
 */
export function KeepTeaserHead({ keeping, className = 'mb-4' }: { keeping: KeepTeaser; className?: string }) {
  return (
    <div className={className} data-testid="signup-keeping">
      {keeping.from && <p className="label-caps text-tea-gold mb-1">From {keeping.from}</p>}
      <h1 className="h2 break-words">
        {keeping.what && 'seatAt' in keeping.what
          ? <>Keep your seat at <span className="italic text-tea-readgold">{keeping.what.seatAt}</span></>
          : keeping.what && 'evening' in keeping.what
          ? <>Keep <span className="italic text-tea-readgold">{keeping.what.evening}</span></>
          : keeping.what
            ? 'Keep this tea'
            : <>Keep your <span className="italic text-tea-readgold">{keeping.whole ?? teaCountWords(keeping.teas.length)}</span></>}
      </h1>
      {/* The teas on one running line, so a long order does not push the form down the page. */}
      {keeping.teas.length > 0 && <p className="mt-1.5 font-body text-ui-13 leading-snug lining-nums text-tea-text" data-testid="signup-keeping-teas">
        {keeping.teas.map((tea, index) => (
          <span key={`${tea.name}|${tea.amount}`}>
            {index > 0 && <span className="px-1.5 text-tea-text-dim" aria-hidden="true">&middot;</span>}
            {tea.name}{tea.amount && <span className="text-tea-text-sec">{'\u00a0'}{tea.amount.replace(/ /g, '\u00a0')}</span>}
          </span>
        ))}
      </p>}
    </div>
  );
}
