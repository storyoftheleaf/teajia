import React from 'react';
import { Link } from 'react-router-dom';
import { LADDERS, type LadderId, type Rung, type TeaLadders as Ladders } from '../../wisdom/reference/ladders';
import { Figures, TeaSheetFact } from './TeaSheetCard';

// What a tea stands on, ladder by ladder, narrow to broad (docs/TEA_LADDERS.md).
// Each rung reads as a word: a written Wisdom page opens where it is read, and
// a rung nobody has written yet is in gold, so the gaps show in the reading
// itself. Used on the Curate Tea details sheet; the words come from ladders.ts
// and wisdomNeeds().

const STATE_WORDS: Record<Rung['state'], string> = {
  written: 'Written', drafted: 'Drafted, waiting for approval', record: 'Record only, not written', missing: 'Not written yet', fact: 'This tea',
};

function RungWord({ rung, hrefs }: { rung: Rung; hrefs: Record<string, string> }) {
  const href = rung.pageId ? hrefs[rung.pageId] : undefined;
  // The tea's own facts are the sheet's words (`facts`); only Wisdom pages are rungs here.
  const gap = rung.state !== 'written';
  const title = STATE_WORDS[rung.state];
  if (href && !gap) return <Link to={href} className="tea-ladder__rung" data-state={rung.state} title={title}><Figures>{rung.label}</Figures></Link>;
  return <span className="tea-ladder__rung" data-state={rung.state} title={title}><Figures>{rung.label}</Figures>{gap ? <span className="sr-only">, {title.toLowerCase()}</span> : null}</span>;
}

/** "2 written · 1 to write", or that everything is written. */
export function ladderCountWords(ladders: Ladders): string {
  return ladders.toWrite === 0 ? 'Everything it draws on is written' : `${ladders.written} written · ${ladders.toWrite} to write`;
}

const SHORT_NAME: Partial<Record<LadderId, string>> = { making: 'Making' };

/**
 * The Tea details sheet's "What it stands on" card (Adrian, 2026-12-15, look 2
 * with the feeling of 3). Each ladder is one fact row: the tea's own facts as
 * a sentence of tappable words (`facts`, from the sheet), then the Wisdom pages
 * it stands on, narrow to broad, a written one linked and an unwritten one in
 * gold. The count goes in the card's title (`ladderCountWords`).
 */
export function TeaLadders({ ladders, hrefs, facts = {}, order, names = {} }: {
  ladders: Ladders; hrefs: Record<string, string>;
  facts?: Partial<Record<LadderId, React.ReactNode>>;
  /** The ladders in the order the rows read (the sheet's Tea leaf: type and year first). */
  order?: LadderId[];
  /** A row's label in place of the ladder's own name (Type, Year, Mountain on the Tea leaf). */
  names?: Partial<Record<LadderId, string>>;
}) {
  const rank = (id: LadderId) => { const at = order?.indexOf(id) ?? -1; return at < 0 ? 99 : at; };
  const pagesOf = (id: LadderId) => ladders.ladders.find(ladder => ladder.id === id)?.rungs.filter(rung => rung.state !== 'fact') ?? [];
  const words = (rungs: Rung[], step: string) => rungs.map((rung, index) => <span key={`${rung.label}:${index}`} className="tea-ladder__item">
    {index > 0 && step && <span className="tea-ladder__step" aria-hidden="true">{step}</span>}
    <RungWord rung={rung} hrefs={hrefs} />
  </span>);
  return <div className="tea-ladders" data-testid="tea-ladders">
    {(order ? [...LADDERS].sort((a, b) => rank(a.id) - rank(b.id)) : LADDERS).filter(ladder => facts[ladder.id] || pagesOf(ladder.id).length > 0).map(ladder => <TeaSheetFact key={ladder.id} label={names[ladder.id] ?? SHORT_NAME[ladder.id] ?? ladder.label}>
      {facts[ladder.id]}
      {pagesOf(ladder.id).length > 0 && <span className="tea-ladder__pages">{words(pagesOf(ladder.id), '›')}</span>}
    </TeaSheetFact>)}
    {/* Words of the name no Wisdom page explains yet, read as the name reads ("Jilong Kan"). */}
    {ladders.unplaced.length > 0 && <TeaSheetFact label="Not yet explained" wide>
      <span className="tea-ladder__pages">{words(ladders.unplaced, '')}</span>
    </TeaSheetFact>}
  </div>;
}
