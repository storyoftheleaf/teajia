/**
 * A Wisdom page's approved claims, in the page's own section order, ready for
 * ReferenceFacts: each statement with its Chinese terms and the sources it rests
 * on. Shared by the grade and type page (GradePage) and the tea plant page
 * (CultivarPage).
 */
import React, { useCallback, useMemo } from 'react';
import type { PublicReferenceStatement } from '../../wisdom/receiving/previewImporter';
import type { DraftClaim, DraftReferencePage, PublicClaim, PublicTeaReferenceSource } from '../../wisdom/reference/claims';
import { depthBase, depthOf } from '../../wisdom/reference/depths';
import { FOOTNOTE, LABEL, MEASURE, QUIET_LINK } from './wisdomShared';
import type { WisdomPilotData } from './wisdomPilotData';

type AnyClaim = DraftClaim | PublicClaim;

/** A sale listing links all its sources; anywhere else a shop is never linked, only studies, magazines, archives and encyclopedias. */
export function mayLinkSource(claim: Pick<AnyClaim, 'listingEligible'>, source: Pick<PublicTeaReferenceSource, 'publisherRoleLabel'> | undefined): boolean {
  return claim.listingEligible || !/merchant|producer|shop/i.test(source?.publisherRoleLabel ?? '');
}

function asStatement(claim: AnyClaim, sources: readonly PublicTeaReferenceSource[]): PublicReferenceStatement {
  const source = sources.find(candidate => candidate.sourceId === claim.sourceIds[0]);
  return {
    id: claim.claimId,
    label: claim.label,
    text: claim.text,
    citation: { sourceId: source?.sourceId ?? '', label: source?.title ?? '', url: source?.url ?? '' },
  };
}

const ClaimDetail: React.FC<{ claim: AnyClaim; sources: readonly PublicTeaReferenceSource[] }> = ({ claim, sources }) => {
  // Trade knowledge is written in our own words and carries no citation line.
  const cited = (claim.basis === 'trade_knowledge' ? [] : claim.sourceIds)
    .map(sourceId => sources.find(source => source.sourceId === sourceId))
    .filter((source): source is PublicTeaReferenceSource => Boolean(source) && mayLinkSource(claim, source));
  return (
    <div className={`mt-2 space-y-2 ${MEASURE} min-w-0`} data-claim-id={claim.claimId}>
      {claim.attribution && (
        <p className={`${FOOTNOTE} min-w-0 break-words`}>
          <span className={LABEL}>Observed on</span> {claim.attribution.sample}
        </p>
      )}
      {claim.terms.length > 0 && (
        <ul className="list-none m-0 p-0 flex flex-wrap gap-x-6 gap-y-1" aria-label="Chinese terms">
          {claim.terms.map(term => (
            <li key={term.original} lang="zh" className={`${FOOTNOTE} min-w-0 break-words`} data-claim-term>
              <span className="text-tea-text-sec">{term.original}</span>{' '}
              <span lang="zh-Latn-pinyin" className="italic">{term.pinyin}</span>{' '}
              <span lang="en">{term.gloss}</span>
            </li>
          ))}
        </ul>
      )}
      {cited.length > 0 && (
        <p className={`${FOOTNOTE} min-w-0 break-words`}>
          {cited.map((source, index) => (
            <React.Fragment key={source.sourceId}>
              {index > 0 && ' · '}
              <a href={source.url} target="_blank" rel="noreferrer" className={QUIET_LINK}>{source.title}</a>
            </React.Fragment>
          ))}
        </p>
      )}
    </div>
  );
};

export function usePageStatements(page: DraftReferencePage | undefined, data: WisdomPilotData | null) {
  const claims = useMemo(() => {
    if (!page || !data) return [];
    // Keep the Markdown page's section order.
    const order = new Map(page.sections.map((section, index) => [section.key, index]));
    // A one-line version is for tea pages; here its full paragraph already says it.
    const isRepeat = (key: string) => depthOf(key) === 'line' && order.has(depthBase(key));
    return data.claims
      .filter(claim => claim.pageId === page.id && !isRepeat(claim.sectionKey) && claim.reviewState !== 'withdrawn' && claim.rev !== null)
      .sort((left, right) => (order.get(left.sectionKey) ?? 99) - (order.get(right.sectionKey) ?? 99));
  }, [data, page]);
  const claimById = useMemo(() => new Map(claims.map(claim => [claim.claimId, claim])), [claims]);
  const statements = useMemo(() => claims.map(claim => asStatement(claim, data?.sources ?? [])), [claims, data]);
  const factDetail = useCallback((fact: PublicReferenceStatement) => {
    const claim = claimById.get(fact.id);
    return claim ? <ClaimDetail claim={claim} sources={data?.sources ?? []} /> : null;
  }, [claimById, data]);
  return { statements, factDetail };
}
