import '../../styles/reject-reason-looks.css';

/** Design pass (2026-12-03): three proposed looks for the reject reasons, with
 *  the reasons in two groups, what was in the cup and what the deal was. The
 *  group names and the two new reasons are placeholder words until Adrian
 *  names them. Shown only while developing, by ?rejectLook=1, 2 or 3. */
export const REJECT_REASON_GROUPS = [
  { name: 'The cup', reasons: [
    { word: 'Not to my taste', hint: 'the flavour' },
    { word: 'Not clean', hint: 'dust, off notes' },
    { word: 'Not the feeling', hint: 'how it sits in the body' },
    { word: 'Quality not there', hint: 'thin, flat, short' },
  ] },
  { name: 'The deal', reasons: [
    { word: 'Too expensive', hint: 'for what it is' },
    { word: 'Cannot get enough', hint: 'too little to offer' },
    { word: 'Have one like it', hint: 'already on the shelf' },
  ] },
] as const;

export type RejectLook = '1' | '2' | '3';

export function rejectLookFromAddress(): RejectLook | null {
  if (!import.meta.env.DEV || typeof window === 'undefined') return null;
  const look = new URLSearchParams(window.location.search).get('rejectLook');
  return look === '1' || look === '2' || look === '3' ? look : null;
}

/** 1: two columns of plain words. 2: one ruled list, the group in the margin,
 *  each reason with what it means and a tick. 3: two blocks of joined cells, like the card's Reject and Want. */
export function RejectReasonLook({ look, picked, onToggle }: { look: RejectLook; picked: readonly string[]; onToggle: (word: string) => void }) {
  return (
    <div className={`reject-look reject-look-${look}`}>
      {REJECT_REASON_GROUPS.map(group => (
        <div key={group.name} className="reject-look-group" role="group" aria-label={group.name}>
          <p className="reject-look-name">{group.name}</p>
          <div className="reject-look-reasons">
            {group.reasons.map(reason => (
              <button key={reason.word} type="button" className="reject-look-reason" aria-pressed={picked.includes(reason.word)} onClick={() => onToggle(reason.word)}>
                <span className="reject-look-word">{reason.word}</span>
                {look === '2' && <span className="reject-look-hint">{reason.hint}</span>}
                {look === '2' && <span className="reject-look-tick" aria-hidden />}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
