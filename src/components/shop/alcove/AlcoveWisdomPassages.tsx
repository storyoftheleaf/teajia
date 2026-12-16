import React, { createContext, useContext, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import type {
  ListingFacts,
  ListingPassages,
  PublicClaim,
} from '../../../wisdom/reference/claims';
import type { PublicTeaReferencePage } from '../../../wisdom/reference/types';
import { GENERATED_TEA_REFERENCE_REGISTRY } from '../../../wisdom/reference/wisdomData';
import { GENERATED_CLAIMS } from '../../../wisdom/reference/wisdomData';
import { passageAnchorId } from '../../../wisdom/reference/listingPassages';
import type { ComposedEntry } from '../../../wisdom/reference/composedEntry';
import { BODY, LABEL, LABEL_GAP, READING } from '../../shared/typeRoles';
import { teaPageLabel } from '../../../wisdom/reference/noticeHeading';

/**
 * The claim set a listing reads, and the pilot preview's view switches.
 *
 * The production default is generated from approved revisions on public pages.
 * Only the local pilot supplies draft previews or explicit fixture facts.
 */
export interface WisdomListingContextValue {
  claims: readonly PublicClaim[];
  publicPages?: readonly PublicTeaReferencePage[];
  /** Replaces the facts built from the product (the type-only fixture). */
  facts?: ListingFacts;
  /** The tea's one written entry. When present it replaces the stacked passages and style references. */
  composed?: ComposedEntry;
  pilot?: {
    /** External reference example: no price, order, Taste, Collect or sign-in. */
    externalReference?: boolean;
  };
}

const WisdomListingContext = createContext<WisdomListingContextValue>({
  // Read when used: the data arrives after the page (wisdomData.ts).
  get claims() { return GENERATED_CLAIMS; },
  get publicPages() { return GENERATED_TEA_REFERENCE_REGISTRY.pages; },
});

export const WisdomListingProvider = WisdomListingContext.Provider;

export function useWisdomListing(): WisdomListingContextValue {
  return useContext(WisdomListingContext);
}

/** Brings a passage into view when its grid row's link sets the hash. */
function useScrollToPassage(ids: readonly string[]) {
  const location = useLocation();
  const key = ids.join(' ');
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!id || !key.split(' ').includes(id)) return;
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash, key]);
}

function TermsLine({ claim }: { claim: PublicClaim }) {
  if (!claim.terms.length) return null;
  return (
    <p className={`${BODY} m-0 mt-2 text-tea-text-dim`}>
      {claim.terms.map((term, index) => (
        <React.Fragment key={term.original}>
          {index > 0 && ' · '}
          <span lang="zh-Hans">{term.original}</span>{' '}
          <span className="italic">{term.pinyin}</span>, {term.gloss}
        </React.Fragment>
      ))}
    </p>
  );
}

/**
 * Wisdom passages under the Provenance grid. Each states its text, its scope
 * and where to read more. Renders nothing when no claim applies.
 */
export const AlcoveWisdomPassages: React.FC<{ listing: ListingPassages }> = ({ listing }) => {
  useScrollToPassage(listing.passages.map(passage => passageAnchorId(passage.claim.claimId)));
  if (listing.passages.length === 0) return null;
  return (
    <section
      // The same inset and rhythm as About this tea above it (Adrian, 2026-12-15: the spacing was off).
      className="mx-5 mt-10 grid gap-9 border-t border-tea-border pt-9 pb-4 lg:mt-12 lg:gap-11"
      aria-label="From Tea Wisdom"
      data-wisdom-passages
    >
      {listing.passages.map(({ claim }) => (
        <article
          key={claim.claimId}
          id={passageAnchorId(claim.claimId)}
          className="min-w-0 scroll-mt-24"
          data-claim-id={claim.claimId}
          data-claim-rev={claim.rev ?? undefined}
        >
          <h3 className={`${LABEL} ${LABEL_GAP} m-0 text-tea-text-dim`}>{teaPageLabel(claim.label)}</h3>
          <p className={`${READING} m-0 whitespace-pre-line text-tea-text-sec [overflow-wrap:anywhere]`}>{claim.text}</p>
          <TermsLine claim={claim} />
          {/* The knowledge stays on the page where the reader is choosing (Adrian, 2026-12-15: a link under
              every section takes them away to buy nothing). No Read more, no sources line, no scope. */}
        </article>
      ))}
    </section>
  );
};

/** The resolver selects a single style-level reference, kept on the page with no link away. */
export const AlcoveWisdomStyleReferences: React.FC<{ listing: ListingPassages }> = ({ listing }) => {
  const [claim] = listing.styleReferences;
  if (!claim) return null;
  return (
    <section className="mx-5 mt-10 grid gap-3 border-t border-tea-border pt-9 pb-4 lg:mt-12"
      aria-labelledby="wisdom-style-reference-title" data-wisdom-style-references>
      <h2 id="wisdom-style-reference-title" className={`${LABEL} m-0 text-tea-text-dim`}>{teaPageLabel(claim.label)}</h2>
      <p className={`${READING} m-0 text-tea-text-sec [overflow-wrap:anywhere]`} data-claim-id={claim.claimId}>{claim.text}</p>
      {claim.scope && <p className={`${BODY} m-0 text-tea-text-sec`}>{claim.scope}</p>}
    </section>
  );
};
