import React, { useId, useMemo, useState } from 'react';
import type { PublicClaim } from '../../../wisdom/reference/claims';
import { entrySegments, type ComposedEntry, type ComposedParagraph } from '../../../wisdom/reference/composedEntry';
import { CHIP_KINDS, chipKindOf, depthOf, entryOpeners } from '../../../wisdom/reference/depths';
import { LABEL_GAP, READING, SMALL_CAPS } from '../../shared/typeRoles';
import { styleInGeneral } from '../../../wisdom/reference/noticeHeading';

/** What opens under each paragraph, once per claim across the entry, in reading order. */
function useOpeners(entry: ComposedEntry, claims: readonly PublicClaim[]) {
  return useMemo(() => entryOpeners(entry, claims), [entry, claims]);
}

/** The word a chip carries for its kind (Adrian, 2026-12-16: the small marks were hard to read); a paragraph's own text reads "More". */
const kindWord = (claim: PublicClaim) => {
  const kind = chipKindOf(claim.sectionKey);
  return kind ? CHIP_KINDS[kind].name : 'More';
};

/**
 * What lies under a paragraph, closed until tapped (Adrian, 2026-12-15: never
 * hit people with it). Look B, his pick of three (2026-12-16): each chip names
 * its kind in a word, and one place under the row holds the open note, headed
 * by its kind and its own title, so the reader always knows what they are
 * reading. Opening another chip swaps the note in that same place; no chip moves.
 */
const Paragraph: React.FC<{
  paragraph: ComposedParagraph;
  className?: string;
  openers: readonly PublicClaim[];
  openId: string | undefined;
  setOpen: (claimId: string | undefined) => void;
}> = ({ paragraph, className = '', openers, openId, setOpen }) => {
  const noteId = useId();
  const opened = openers.find(claim => claim.claimId === openId);
  return (
    <div className="tea-entry__part grid min-w-0 gap-1">
      {paragraph.label && <h2 className={`${SMALL_CAPS} ${LABEL_GAP} m-0 text-tea-text-dim`}>{paragraph.label}</h2>}
      <p className={`${READING} m-0 [overflow-wrap:anywhere] ${className}`} data-entry-layer={paragraph.layer}>
        {entrySegments(paragraph.text).map((segment, index) => <React.Fragment key={index}>{segment.text}</React.Fragment>)}
      </p>
      {openers.length > 0 && (
        <div className="tea-openers">
          {openers.map(claim => {
            const open = claim.claimId === openId;
            return (
              <div key={claim.claimId} className="tea-opener" data-depth={depthOf(claim.sectionKey)} data-claim-id={claim.claimId}>
                <button type="button" className="tea-opener__chip" aria-expanded={open} aria-controls={open ? noteId : undefined}
                  onClick={() => setOpen(open ? undefined : claim.claimId)}>
                  <span className="tea-opener__kind">{kindWord(claim)}</span>
                  <span className="tea-opener__label">{claim.label}</span>
                  <span className="tea-opener__mark" aria-hidden="true">+</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      {opened && (
        <div id={noteId} className="tea-opener__body" data-claim-body={opened.claimId} key={opened.claimId}>
          <div className="tea-opener__head">
            <span className="tea-opener__kind">{kindWord(opened)}</span>
            <button type="button" className="tea-opener__close" onClick={() => { const id = opened.claimId; setOpen(undefined); requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-claim-id="${CSS.escape(id)}"] button`)?.focus()); }}>Close</button>
          </div>
          <h3 className="tea-opener__title">{opened.label}</h3>
          <p className={`${READING} m-0 whitespace-pre-line text-tea-text-sec [overflow-wrap:anywhere]`}>{opened.text}</p>
        </div>
      )}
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
  // One open note per paragraph, by paragraph index.
  const [open, setOpenMap] = useState<Record<number, string | undefined>>({});
  const setOpen = (index: number) => (claimId: string | undefined) => setOpenMap(previous => ({ ...previous, [index]: claimId }));
  return (
    <section className="mx-5 mt-10 grid gap-8 border-t border-tea-border pt-9 pb-5 lg:mt-12" aria-label="About this tea" data-composed-entry={entry.productId}>
      {entry.paragraphs.map((paragraph, index) => (
        <Paragraph key={index} paragraph={paragraph} className="text-tea-text" openers={openers[index]} openId={open[index]} setOpen={setOpen(index)} />
      ))}
      {entry.notice && (
        <Paragraph
          paragraph={{ ...entry.notice, label: styleInGeneral(entry.notice.styleName) }}
          className="text-tea-text-sec"
          openers={openers[entry.paragraphs.length]}
          openId={open[entry.paragraphs.length]}
          setOpen={setOpen(entry.paragraphs.length)}
        />
      )}
    </section>
  );
};
