import React, { useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { GENERATED_CLAIMS } from '../../wisdom/reference/generatedClaims';
import { GENERATED_TEA_REFERENCE_REGISTRY } from '../../wisdom/reference/generatedPages';
import { mayLinkSource } from './pageStatements';
import type { PublicProduct } from '../../types';
import type { PublicReferenceStatement } from '../../wisdom/receiving/previewImporter';
import type { PublicTeaReferenceSource } from '../../wisdom/reference/types';
import type { TeaReferenceFlagPage } from '../../wisdom/reference/issues';
import { PAGE_LEADS, splitLead } from '../../wisdom/reference/pageLeads';
import { mentions } from '../../wisdom/reference/mentions';
import { useFoldedStory } from './FoldedStory';
import FlagReferenceIssueSheet from './FlagReferenceIssueSheet';
import {
  AXIS_INDENT,
  FACT_CLASS,
  HoldingRow,
  IndexList,
  Invitation,
  MEASURE,
  FOOTNOTE,
  QUIET_LINK,
  RULE_FULL,
  SPACE,
  SPLIT_SECTION,
  SectionHead,
} from './wisdomShared';
import { buildPublicProductHref } from '../../lib/publicProductNavigation';
// Fills the Wisdom data before this screen draws (wisdomData.ts).
import '../../wisdom/reference/wisdomDataEager';

interface FactGroup {
  label: string;
  facts: PublicReferenceStatement[];
}

function groupedFacts(facts: readonly PublicReferenceStatement[]): FactGroup[] {
  const common = facts.filter(fact => fact.label === 'Common characteristics');
  const potential = facts.filter(fact => fact.label === 'Potential characteristics');
  const exactLot = facts.filter(fact => fact.label === 'Exact lot source description');
  const general = facts.filter(fact => (
    !common.includes(fact) && !potential.includes(fact) && !exactLot.includes(fact)
  ));
  const namedGeneral = new Map<string, PublicReferenceStatement[]>();
  for (const fact of general) {
    const label = fact.label.trim() || 'General reference';
    namedGeneral.set(label, [...(namedGeneral.get(label) ?? []), fact]);
  }
  return [
    { label: 'Common characteristics', facts: common },
    { label: 'Cultivar potential', facts: potential },
    { label: 'Exact lot source description', facts: exactLot },
    ...[...namedGeneral].map(([label, grouped]) => ({ label, facts: grouped })),
  ].filter(group => group.facts.length > 0);
}

const GENERIC_REFERENCE_TEXT = [
  /^The cited source discusses\b/i,
  /^The cited source records\b/i,
];

function isUsefulFact(fact: PublicReferenceStatement): boolean {
  return !GENERIC_REFERENCE_TEXT.some(pattern => pattern.test(fact.text.trim()));
}

// Every sourced statement links to what it rests on; which sources may be linked is mayLinkSource's rule.
const claimById = new Map(GENERATED_CLAIMS.map(claim => [claim.claimId, claim]));
const sourceById = new Map<string, PublicTeaReferenceSource>(GENERATED_TEA_REFERENCE_REGISTRY.sources.map(source => [source.sourceId, source]));

function linkedCitations(fact: PublicReferenceStatement) {
  const claim = claimById.get(fact.id);
  if (!claim?.sourceIds.length || (!claim.listingEligible && claim.basis !== 'sourced')) return [];
  return (fact.citations ?? [fact.citation]).filter(citation => mayLinkSource(claim, sourceById.get(citation.sourceId)));
}

const FactStatement: React.FC<{
  fact: PublicReferenceStatement;
  detail?: React.ReactNode;
}> = ({ fact, detail }) => {
  const cited = linkedCitations(fact);
  // A preview's draft words differ from the published ones the pieces were cut from: they stay plain.
  const pieces = mentions().pieces.get(fact.id);
  const { story, readMore } = useFoldedStory(fact.text, fact.label, pieces?.map(piece => piece.text).join('') === fact.text ? pieces : undefined);
  const anchor = /^[a-z0-9-]+:([a-z0-9-]+)$/.exec(fact.id)?.[1];
  const row = useRef<HTMLLIElement>(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (anchor && hash === '#' + anchor) row.current?.scrollIntoView?.({ block: 'center' });
  }, [anchor, hash]);
  return (
    <li ref={row} id={anchor} className={`${RULE_FULL} first:border-t-0 first:pt-0 py-3 min-w-0`}>
      <div className={`${MEASURE} min-w-0`}>{story}{readMore}</div>
      {detail}
      {!detail && cited.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          {cited.map(source => (
            <a key={source.sourceId} href={source.url} className={`${FOOTNOTE} ${QUIET_LINK} tap-target`}>{source.label}</a>
          ))}
        </div>
      )}
    </li>
  );
};

/**
 * The teas a Wisdom page stands for: "Available teas", then "Previously offered".
 * One part for every Wisdom page that lists teas (type, family, grade, region,
 * named tea through ReferenceFactSections; plant, mark and style directly).
 * `emptyLine` keeps the one line a fact page says when the shop has none;
 * without it a page with no tea shows nothing.
 */
export const ReferenceTeas: React.FC<{
  products: readonly PublicProduct[];
  emptyLine?: boolean;
}> = ({ products, emptyLine }) => {
  const availableProducts = products.filter(product => product.status !== 'Sold Out');
  const previouslyOfferedProducts = products.filter(product => product.status === 'Sold Out');
  /* Arriving from "N teas in the shop" on a list: land on the teas, once they are drawn. */
  const teasRef = useRef<HTMLDivElement>(null);
  const hasTeas = availableProducts.length > 0;
  useEffect(() => {
    if (hasTeas && window.location.hash === '#teas') teasRef.current?.scrollIntoView({ block: 'start' });
  }, [hasTeas]);
  if (!products.length && !emptyLine) return null;
  const productRows = (matchingProducts: readonly PublicProduct[]) => (
    <IndexList>
      {matchingProducts.map(product => (
        <HoldingRow
          key={product.id}
          to={buildPublicProductHref({ id: product.id, slug: product.slug })}
          name={product.givenName || product.productName}
          chineseName={product.chineseName}
          cells={[
            product.type,
            product.originRegion,
            product.year ? String(product.year) : undefined,
            product.status === 'Sold Out' ? 'Sold out' : undefined,
          ]}
        />
      ))}
    </IndexList>
  );
  return (
    <>
      {(availableProducts.length > 0 || previouslyOfferedProducts.length === 0) && (
        <div id="teas" ref={teasRef} className={`${SPACE.section} scroll-mt-24`}>
          <SectionHead label="Available teas" count={availableProducts.length || undefined} />
          {availableProducts.length > 0 ? (
            productRows(availableProducts)
          ) : (
            <p className={`${FACT_CLASS} text-tea-text-dim ${MEASURE} ${AXIS_INDENT}`}>
              No matching tea is available in the public shop right now.
            </p>
          )}
        </div>
      )}

      {previouslyOfferedProducts.length > 0 && (
        <div className={SPACE.section}>
          <SectionHead label="Previously offered" count={previouslyOfferedProducts.length} />
          {productRows(previouslyOfferedProducts)}
        </div>
      )}
    </>
  );
};

/** The page's own story, for the head's `story`, and what is left for the sections below it. */
export function useOpening(pageId: string | undefined, facts: readonly PublicReferenceStatement[], factDetail?: (fact: PublicReferenceStatement) => React.ReactNode) {
  return useMemo(() => {
    const { lead, rest } = splitLead(pageId ?? '', facts.filter(isUsefulFact));
    return {
      line: pageId ? PAGE_LEADS[pageId]?.line : undefined,
      brief: (pageId && PAGE_LEADS[pageId]?.facts) || [],
      story: lead && <ReferenceFacts facts={[lead]} factDetail={factDetail} />,
      rest,
    };
  }, [pageId, facts, factDetail]);
}

/** The statements alone, grouped by section, for a page that lists its own teas (CultivarPage). */
export const ReferenceFacts: React.FC<{
  facts: readonly PublicReferenceStatement[];
  factDetail?: (fact: PublicReferenceStatement) => React.ReactNode;
}> = ({ facts, factDetail }) => (
  <>
    {groupedFacts(facts.filter(isUsefulFact)).map(group => {
      const sectionId = `reference-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      return (
        <section key={group.label} aria-labelledby={sectionId} className={SPLIT_SECTION}>
          <SectionHead id={sectionId} label={group.label} />
          <ul className="list-none m-0 p-0 min-w-0">
            {group.facts.map(fact => <FactStatement key={fact.id} fact={fact} detail={factDetail?.(fact)} />)}
          </ul>
        </section>
      );
    })}
  </>
);

export const ReferenceFactSections: React.FC<{
  facts: readonly PublicReferenceStatement[];
  sources: readonly PublicTeaReferenceSource[];
  products: readonly PublicProduct[];
  reportIdentity: string;
  referencePage?: TeaReferenceFlagPage;
  /** Optional lines under a statement, e.g. a claim's scope and its Chinese terms. */
  factDetail?: (fact: PublicReferenceStatement) => React.ReactNode;
  /** What the page adds after its own sections and before the teas. */
  children?: React.ReactNode;
}> = ({ facts, products, reportIdentity, referencePage, factDetail, children }) => {
  return (
    <>
      <ReferenceFacts facts={facts} factDetail={factDetail} />

      {children}

      {referencePage && (
        <div className={`${AXIS_INDENT} ${SPACE.section}`}>
          <FlagReferenceIssueSheet page={referencePage} />
        </div>
      )}

      <ReferenceTeas products={products} emptyLine />

      <Invitation subject={`Report an inaccuracy: ${reportIdentity}`} />
    </>
  );
};

export default ReferenceFactSections;
