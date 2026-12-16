import React, { useId, useMemo, useState } from 'react';
import type { PublicClaim } from '../../../wisdom/reference/claims';
import { entrySegments, type ComposedEntry, type ComposedParagraph } from '../../../wisdom/reference/composedEntry';
import { CHIP_KINDS, chipKindOf, chipRank, deeperFor, depthOf } from '../../../wisdom/reference/depths';
import { LABEL, LABEL_GAP, READING } from '../../shared/typeRoles';
import { styleInGeneral } from '../../../wisdom/reference/noticeHeading';

/** What opens under each paragraph, once per claim across the entry, in reading order. */
function useOpeners(entry: ComposedEntry, claims: readonly PublicClaim[]) {
  return useMemo(() => {
    const seen = new Set<string>();
    const byId = new Map(claims.map(claim => [claim.claimId, claim]));
    const all = [...entry.paragraphs, ...(entry.notice ? [entry.notice] : [])];
    return all.map(paragraph => {
      // A marked term brings what lies under it (its why, thought or Chinese medicine note); a whole section opens only when named in `opens`.
      const marked = entrySegments(paragraph.text).flatMap(segment => (segment.claimId ? deeperFor(segment.claimId, claims) : []))
        .filter(claim => depthOf(claim.sectionKey) !== 'paragraph');
      const named = (paragraph.opens ?? []).flatMap(id => (byId.has(id) ? [byId.get(id)!] : []));
      // A section the paragraph already tells in its own words would only read twice.
      // Science first, then the kinds in order.
      const openers = [...named, ...marked]
        .filter((claim, index, list) => list.findIndex(other => other.claimId === claim.claimId) === index)
        .filter(claim => !seen.has(claim.claimId) && !paragraph.text.includes(claim.text.slice(0, 60)))
        .map((claim, index) => ({ claim, index, rank: chipRank(claim.sectionKey) }))
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map(({ claim }) => claim);
      openers.forEach(claim => seen.add(claim.claimId));
      return openers;
    });
  }, [entry, claims]);
}

/**
 * One closed thing to learn under a paragraph (Adrian, 2026-12-15: never hit
 * people with it; it is there for whoever wants to learn more). Each kind has
 * its own mark (depths.ts CHIP_KINDS); a paragraph's own text has no kind and
 * shows +. Every kind opens the same way, and the chip stays where it is
 * (Adrian, 2026-12-16: "it should stay in the same spot"): its words open below
 * the whole row of chips, never by moving the chip onto a line of its own.
 */
const OpenerChip: React.FC<{ claim: PublicClaim; open: boolean; bodyId: string; onToggle: () => void }> = ({ claim, open, bodyId, onToggle }) => {
  const kind = chipKindOf(claim.sectionKey);
  const mark = kind && kind !== 'why' ? CHIP_KINDS[kind].mark : open ? '−' : '+';
  return (
    <div className={open ? 'tea-opener tea-opener--open' : 'tea-opener'} data-depth={depthOf(claim.sectionKey)} data-claim-id={claim.claimId}>
      <button type="button" className="tea-opener__chip" aria-expanded={open} aria-controls={open ? bodyId : undefined} onClick={onToggle} title={kind ? CHIP_KINDS[kind].name : undefined}>
        <span aria-hidden="true" className="tea-opener__mark">{mark}</span>
        {claim.label}
      </button>
    </div>
  );
};

const Paragraph: React.FC<{
  paragraph: ComposedParagraph;
  className?: string;
  openers: readonly PublicClaim[];
  open: Set<string>;
  toggle: (claimId: string) => void;
}> = ({ paragraph, className = '', openers, open, toggle }) => {
  const baseId = useId();
  const bodyId = (claimId: string) => `${baseId}-${claimId.replace(/[^a-z0-9-]/gi, '-')}`;
  const opened = openers.filter(claim => open.has(claim.claimId));
  return (
    <div className="grid min-w-0 gap-1">
      {paragraph.label && <h3 className={`${LABEL} ${LABEL_GAP} m-0 text-tea-text-dim`}>{paragraph.label}</h3>}
      <p className={`${READING} m-0 [overflow-wrap:anywhere] ${className}`} data-entry-layer={paragraph.layer}>
        {entrySegments(paragraph.text).map((segment, index) => <React.Fragment key={index}>{segment.text}</React.Fragment>)}
      </p>
      {openers.length > 0 && (
        <div className="tea-openers">
          {openers.map(claim => (
            <OpenerChip key={claim.claimId} claim={claim} open={open.has(claim.claimId)} bodyId={bodyId(claim.claimId)} onToggle={() => toggle(claim.claimId)} />
          ))}
        </div>
      )}
      {opened.map(claim => (
        <div key={claim.claimId} id={bodyId(claim.claimId)} className="tea-opener__body" data-claim-body={claim.claimId}>
          <p className={`${READING} m-0 whitespace-pre-line text-tea-text-sec [overflow-wrap:anywhere]`}>{claim.text}</p>
        </div>
      ))}
    </div>
  );
};

/**
 * The tea's one written entry: a short paragraph for each step it stands on
 * (the tree, the strain, the place, the years, the scent), then what people
 * often notice about the style. No brewing on a tea page (Adrian, 2026-11-30).
 * Under each paragraph, what the Wisdom Base says more of sits closed until
 * tapped, so the reader learns as they read and never leaves the tea.
 */
export const AlcoveComposedEntry: React.FC<{ entry: ComposedEntry; claims: readonly PublicClaim[] }> = ({ entry, claims }) => {
  const openers = useOpeners(entry, claims);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const toggle = (claimId: string) => setOpen(previous => {
    const next = new Set(previous);
    if (next.has(claimId)) next.delete(claimId); else next.add(claimId);
    return next;
  });
  return (
    <section className="mx-5 mt-10 grid gap-8 border-t border-tea-border pt-9 pb-5 lg:mt-12" aria-label="About this tea" data-composed-entry={entry.productId}>
      {entry.paragraphs.map((paragraph, index) => (
        <Paragraph key={index} paragraph={paragraph} className="text-tea-text" openers={openers[index]} open={open} toggle={toggle} />
      ))}
      {entry.notice && (
        <Paragraph
          paragraph={{ ...entry.notice, label: styleInGeneral(entry.notice.styleName) }}
          className="text-tea-text-sec"
          openers={openers[entry.paragraphs.length]}
          open={open}
          toggle={toggle}
        />
      )}
    </section>
  );
};
