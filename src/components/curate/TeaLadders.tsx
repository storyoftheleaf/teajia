import React from 'react';
import { Link } from 'react-router-dom';
import type { Rung, TeaLadders as Ladders } from '../../wisdom/reference/ladders';

// What a tea stands on, ladder by ladder, narrow to broad (docs/TEA_LADDERS.md).
// Each rung reads as a word: a written Wisdom page opens where it is read, the
// tea's own facts read plain (a seller's word says so), and a rung nobody has
// written yet is in gold, so the gaps show in the reading itself. Used on the
// Curate Tea details sheet; the words come from ladders.ts and wisdomNeeds().

const STATE_WORDS: Record<Rung['state'], string> = {
  written: 'Written', drafted: 'Drafted, waiting for approval', record: 'Record only, not written', missing: 'Not written yet', fact: 'This tea',
};

/** `quiet`: the next rung is the seller's word too, so "seller says" is said once, after it. */
function RungWord({ rung, hrefs, quiet }: { rung: Rung; hrefs: Record<string, string>; quiet?: boolean }) {
  const href = rung.pageId ? hrefs[rung.pageId] : undefined;
  const said = rung.source === 'seller' && !quiet ? <span className="tea-ladder__said"> seller says</span> : null;
  if (rung.state === 'fact') return href
    ? <><Link to={href} className="tea-ladder__rung" data-state="fact">{rung.label}</Link>{said}</>
    : <span className="tea-ladder__rung" data-state="fact">{rung.label}{said}</span>;
  const gap = rung.state !== 'written';
  const title = STATE_WORDS[rung.state];
  if (href && !gap) return <Link to={href} className="tea-ladder__rung" data-state={rung.state} title={title}>{rung.label}</Link>;
  return <span className="tea-ladder__rung" data-state={rung.state} title={title}>{rung.label}{gap ? <span className="sr-only">, {title.toLowerCase()}</span> : null}</span>;
}

export function TeaLadders({ ladders, hrefs }: { ladders: Ladders; hrefs: Record<string, string> }) {
  if (ladders.ladders.length === 0 && ladders.unplaced.length === 0) return null;
  return <div className="tea-ladders" data-testid="tea-ladders">
    <p className="tea-ladders__count">{ladders.toWrite === 0 ? 'Everything it draws on is written' : `${ladders.written} written · ${ladders.toWrite} to write`}</p>
    <ul className="tea-ladders__list">
      {ladders.ladders.map(ladder => <li key={ladder.id} className="tea-ladder">
        <span className="tea-ladder__name">{ladder.label}</span>
        <span className="tea-ladder__rungs">
          {ladder.rungs.map((rung, index) => <span key={`${rung.label}:${index}`} className="tea-ladder__item">
            {index > 0 && <span className="tea-ladder__step" aria-hidden="true">›</span>}
            <RungWord rung={rung} hrefs={hrefs} quiet={rung.source === 'seller' && ladder.rungs[index + 1]?.source === 'seller'} />
          </span>)}
        </span>
      </li>)}
      {ladders.unplaced.length > 0 && <li className="tea-ladder">
        <span className="tea-ladder__name">In the name</span>
        <span className="tea-ladder__rungs">
          {ladders.unplaced.map((rung, index) => <span key={`${rung.label}:${index}`} className="tea-ladder__item">
            {index > 0 && <span className="tea-ladder__step" aria-hidden="true">·</span>}
            <RungWord rung={rung} hrefs={hrefs} />
          </span>)}
        </span>
      </li>}
    </ul>
  </div>;
}
