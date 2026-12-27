import React, { useId, useMemo, useState } from 'react';
import type { PublicClaim } from '../../../wisdom/reference/claims';
import { entrySegments, type ComposedEntry, type ComposedParagraph } from '../../../wisdom/reference/composedEntry';
import { CHIP_KINDS, chipKindOf, depthOf, entryOpeners } from '../../../wisdom/reference/depths';
import { OLD_PIECE_NOTE } from '../../../lib/oldPressedTea';
import { LABEL_GAP, READING, SMALL_CAPS } from '../../shared/typeRoles';
import { styleInGeneral } from '../../../wisdom/reference/noticeHeading';
import { GENERATED_TEA_REFERENCE_REGISTRY } from '../../../wisdom/reference/wisdomData';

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
 * hit people with it). Each chip names its kind in a word (look B, 2026-12-16).
 * A note opens right under its own chip, accordion style (Adrian, 2026-12-20:
 * "when I click on expand the science, it should go right under expand the
 * science"): opening another chip closes the first and opens under the new one.
 */
const Paragraph: React.FC<{
  paragraph: ComposedParagraph;
  className?: string;
  openers: readonly PublicClaim[];
  openId: string | undefined;
  setOpen: (claimId: string | undefined) => void;
}> = ({ paragraph, className = '', openers, openId, setOpen }) => {
  const noteId = useId();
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
            const cited = open && !claim.listingEligible && paragraph.opens?.includes(claim.claimId)
              ? GENERATED_TEA_REFERENCE_REGISTRY.sources.filter(source => claim.sourceIds.includes(source.sourceId) && source.url.startsWith('https://'))
              : [];
            return (
              <div key={claim.claimId} className="tea-opener" data-depth={depthOf(claim.sectionKey)} data-claim-id={claim.claimId}>
                <button type="button" className="tea-opener__chip" aria-expanded={open} aria-controls={open ? noteId : undefined}
                  onClick={() => setOpen(open ? undefined : claim.claimId)}>
                  <span className="tea-opener__kind">{kindWord(claim)}</span>
                  <span className="tea-opener__label">{claim.label}</span>
                  <span className="tea-opener__mark" aria-hidden="true">+</span>
                </button>
                {open && (
                  <div id={noteId} className="tea-opener__body" data-claim-body={claim.claimId}>
                    <p className={`${READING} m-0 whitespace-pre-line text-tea-text-sec [overflow-wrap:anywhere]`}>{claim.text}</p>
                    {cited.length > 0 && (
                      <ul aria-label="Sources" className="m-0 flex list-none flex-wrap gap-x-4 p-0">
                        {cited.map(source => (
                          <li key={source.sourceId} className="min-w-0">
                            <a href={source.url} target="_blank" rel="noreferrer" className="tap-target inline-flex items-center text-ui-12 text-tea-text-sec underline [overflow-wrap:anywhere]">
                              {source.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="tea-opener__foot">
                      <button type="button" className="tea-opener__close" onClick={() => { const id = claim.claimId; setOpen(undefined); requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-claim-id="${CSS.escape(id)}"] button`)?.focus()); }}>Close</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/**
 * How a really old pressed tea is sold, on its own page after the story: the
 * line about its weight, and the shop's one note closed under it like every
 * other note here (Adrian, 2026-12-27: "So people can understand why they
 * aren't exactly the weight").
 */
const PieceWeight: React.FC<{ line: string }> = ({ line }) => {
  const noteId = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="tea-entry__part grid min-w-0 gap-1" data-old-piece>
      <h2 className={`${SMALL_CAPS} ${LABEL_GAP} m-0 text-tea-text-dim`}>The weight</h2>
      <p className={`${READING} m-0 text-tea-text [overflow-wrap:anywhere]`}>{line}</p>
      <div className="tea-openers">
        <div className="tea-opener">
          <button type="button" className="tea-opener__chip" aria-expanded={open} aria-controls={open ? noteId : undefined} onClick={() => setOpen(!open)}>
            <span className="tea-opener__kind">More</span>
            <span className="tea-opener__label">{OLD_PIECE_NOTE.title}</span>
            <span className="tea-opener__mark" aria-hidden="true">+</span>
          </button>
          {open && (
            <div id={noteId} className="tea-opener__body">
              <p className={`${READING} m-0 whitespace-pre-line text-tea-text-sec [overflow-wrap:anywhere]`}>{OLD_PIECE_NOTE.paragraphs.join('\n\n')}</p>
            </div>
          )}
        </div>
      </div>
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
export const AlcoveComposedEntry: React.FC<{
  entry: ComposedEntry;
  claims: readonly PublicClaim[];
  /** The line about an old piece's weight (`oldPieceLine`), on the teas that have one. */
  pieceLine?: string | null;
}> = ({ entry, claims, pieceLine }) => {
  const openers = useOpeners(entry, claims);
  // One open note per paragraph, by paragraph index.
  const [open, setOpenMap] = useState<Record<number, string | undefined>>({});
  const setOpen = (index: number) => (claimId: string | undefined) => setOpenMap(previous => ({ ...previous, [index]: claimId }));
  // On a phone the reading's rule sits right under Taste, Keep and Share, with no band between (Adrian, 2026-12-20).
  return (
    <section className="mx-5 mt-0 grid gap-8 border-t border-tea-border pt-9 pb-5 lg:mt-12" aria-label="About this tea" data-composed-entry={entry.productId}>
      {entry.paragraphs.map((paragraph, index) => (
        <Paragraph key={index} paragraph={paragraph} className="text-tea-text" openers={openers[index]} openId={open[index]} setOpen={setOpen(index)} />
      ))}
      {pieceLine && <PieceWeight line={pieceLine} />}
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
