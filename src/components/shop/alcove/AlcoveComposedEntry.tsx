import React, { useId, useMemo, useState } from 'react';
import type { PublicClaim } from '../../../wisdom/reference/claims';
import { entrySegments, type ComposedEntry, type ComposedParagraph } from '../../../wisdom/reference/composedEntry';
import { deeperFor, depthOf, openOnLoad, wordCount } from '../../../wisdom/reference/depths';
import { LABEL, LABEL_GAP, READING } from '../../shared/typeRoles';
import { styleInGeneral } from '../../../wisdom/reference/noticeHeading';

/** The deeper sections under each marked term, once per claim, in reading order. */
function useDeeper(entry: ComposedEntry, claims: readonly PublicClaim[]) {
  return useMemo(() => {
    const seen = new Set<string>();
    const byMark = new Map<string, PublicClaim[]>();
    const all = [...entry.paragraphs, ...(entry.notice ? [entry.notice] : [])];
    for (const paragraph of all) {
      for (const segment of entrySegments(paragraph.text)) {
        if (!segment.claimId || byMark.has(segment.claimId)) continue;
        const deeper = deeperFor(segment.claimId, claims).filter(claim => !seen.has(claim.claimId));
        deeper.forEach(claim => seen.add(claim.claimId));
        if (deeper.length) byMark.set(segment.claimId, deeper);
      }
    }
    const baseWords = all.reduce((sum, paragraph) => sum + wordCount(entrySegments(paragraph.text).map(s => s.text).join('')), 0);
    const openers = [...byMark.values()].flat().map(claim => ({
      id: claim.claimId, depth: depthOf(claim.sectionKey), words: wordCount(claim.text),
    }));
    return { byMark, startOpen: openOnLoad(baseWords, openers) };
  }, [entry, claims]);
}

/** A deeper section, shown in place under the paragraph that marked it. */
const Deeper: React.FC<{ claim: PublicClaim; id?: string }> = ({ claim, id }) => (
  <div id={id} className="min-w-0 border-l border-tea-border pl-3" data-depth={depthOf(claim.sectionKey)} data-claim-id={claim.claimId}>
    <h4 className={`${LABEL} ${LABEL_GAP} m-0 text-tea-text-dim`}>{claim.label}</h4>
    <p className={`${READING} m-0 whitespace-pre-line text-tea-text-sec [overflow-wrap:anywhere]`}>{claim.text}</p>
  </div>
);

const Paragraph: React.FC<{
  paragraph: ComposedParagraph;
  className?: string;
  byMark: Map<string, PublicClaim[]>;
  open: Set<string>;
  toggle: (claimIds: string[]) => void;
}> = ({ paragraph, className = '', byMark, open, toggle }) => {
  const uid = useId();
  const segments = entrySegments(paragraph.text);
  const marks = [...new Set(segments.flatMap(s => (s.claimId && byMark.has(s.claimId) ? [s.claimId] : [])))];
  const shown = marks.flatMap(mark => byMark.get(mark)!.filter(claim => open.has(claim.claimId)));
  return (
    <div className="grid min-w-0 gap-3">
      <p className={`${READING} m-0 [overflow-wrap:anywhere] ${className}`} data-entry-layer={paragraph.layer}>
        {segments.map((segment, index) => {
          const deeper = segment.claimId ? byMark.get(segment.claimId) : undefined;
          if (!deeper) return <React.Fragment key={index}>{segment.text}</React.Fragment>;
          const ids = deeper.map(claim => claim.claimId);
          const expanded = ids.some(id => open.has(id));
          return (
            // A span, not a <button>, so a marked phrase wraps with the sentence around it.
            <span
              key={index}
              role="button"
              tabIndex={0}
              className="cursor-pointer underline decoration-tea-border decoration-dotted underline-offset-4 hover:decoration-tea-gold rounded-md outline-none focus-visible:decoration-tea-gold focus-visible:ring-2 focus-visible:ring-tea-gold/50 focus-visible:ring-offset-1 focus-visible:ring-offset-tea-bg"
              aria-expanded={expanded}
              aria-controls={ids.filter(id => open.has(id)).map(id => `${uid}-${id}`).join(' ') || undefined}
              data-claim-id={segment.claimId}
              onClick={() => toggle(ids)}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                toggle(ids);
              }}
            >
              {segment.text}
            </span>
          );
        })}
      </p>
      {shown.map(claim => <Deeper key={claim.claimId} id={`${uid}-${claim.claimId}`} claim={claim} />)}
    </div>
  );
};

/**
 * The tea's one written entry: its story first, then what people often notice about
 * the style. No brewing on a tea page (Adrian, 2026-11-30).
 * A marked term opens what the Wisdom Base says beneath it, in place: the page
 * opens the whys by itself until it reads at a good length, and the rest open on
 * a tap, so the reader never leaves the tea to learn about it (docs/TEA_LADDERS.md).
 */
export const AlcoveComposedEntry: React.FC<{ entry: ComposedEntry; claims: readonly PublicClaim[] }> = ({ entry, claims }) => {
  const { byMark, startOpen } = useDeeper(entry, claims);
  const [open, setOpen] = useState<Set<string>>(startOpen);
  const toggle = (ids: string[]) => setOpen(previous => {
    const next = new Set(previous);
    const closing = ids.some(id => next.has(id));
    ids.forEach(id => (closing ? next.delete(id) : next.add(id)));
    return next;
  });
  const shared = { byMark, open, toggle };
  return (
    <section className="mx-5 mt-10 grid gap-4 border-t border-tea-border pt-9 pb-5 lg:mt-12" aria-label="About this tea" data-composed-entry={entry.productId}>
      {entry.paragraphs.map((paragraph, index) => (
        <Paragraph key={index} paragraph={paragraph} className="text-tea-text" {...shared} />
      ))}
      {entry.notice && (
        <div className="mt-2 min-w-0">
          <h3 className={`${LABEL} ${LABEL_GAP} m-0 text-tea-text-dim`}>{styleInGeneral(entry.notice.styleName)}</h3>
          <Paragraph paragraph={entry.notice} className="text-tea-text-sec" {...shared} />
        </div>
      )}
    </section>
  );
};
