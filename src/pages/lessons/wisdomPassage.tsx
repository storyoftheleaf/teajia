/**
 * A lesson quoting the Wisdom Base. A lesson never writes its own copy of
 * what a tea is or how to brew it: it shows the approved passage itself, by
 * its claim id, with the way into the Wisdom page it came from. When the
 * passage is revised in data/tea-reference/pages/, every lesson that quotes
 * it changes with it.
 *
 * Kept apart from lessonFrame.tsx because the claims are a large module: only
 * a lesson that quotes one loads it.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { C, F, S } from '../read/immersive';
import { GENERATED_CLAIMS } from '../../wisdom/reference/generatedClaims';
import { GENERATED_TEA_REFERENCE_REGISTRY } from '../../wisdom/reference/generatedPages';
import { entryLinkFor } from '../../wisdom/reference/composedEntry';
import { wisdomPageHref } from '../wisdom/articleClaimUses';
import type { PublicClaim } from '../../wisdom/reference/claims';
import type { PublicTeaReferencePage, PublicTeaReferenceSource } from '../../wisdom/reference/types';
// Fills the Wisdom data before this screen draws (wisdomData.ts).
import '../../wisdom/reference/wisdomDataEager';

const CLAIMS = new Map<string, PublicClaim>(GENERATED_CLAIMS.map(claim => [claim.claimId, claim]));
const ALL_PAGES: readonly PublicTeaReferencePage[] = GENERATED_TEA_REFERENCE_REGISTRY.pages;
const PAGES = new Map<string, PublicTeaReferencePage>(ALL_PAGES.map(page => [page.id, page]));
const SOURCES = new Map<string, PublicTeaReferenceSource>(GENERATED_TEA_REFERENCE_REGISTRY.sources.map(source => [source.sourceId, source]));

/** An approved passage by its claim id, or undefined when it is not public. */
export function wisdomClaim(claimId: string): PublicClaim | undefined {
  const claim = CLAIMS.get(claimId);
  return claim && claim.reviewState === 'approved' ? claim : undefined;
}

/** A Wisdom page by id: its label and where it is read. */
export function wisdomPage(pageId: string): { label: string; href: string } | undefined {
  const page = PAGES.get(pageId);
  if (!page) return undefined;
  const href = wisdomPageHref(page.id, page.kind);
  return href ? { label: page.label, href } : undefined;
}

/** Where a passage is read in full: its section when the page anchors one, else the page. */
export function wisdomLinkFor(claimId: string): string | undefined {
  const linked = entryLinkFor(claimId, GENERATED_CLAIMS);
  if (linked) return linked;
  return wisdomPage(claimId.split(':')[0] ?? '')?.href;
}

/** A source the Wisdom Base reads, and the pages that cite it. */
export function wisdomSource(sourceId: string): { source: PublicTeaReferenceSource; citedOn: { label: string; href: string }[] } | undefined {
  const source = SOURCES.get(sourceId);
  if (!source) return undefined;
  const citedOn: { label: string; href: string }[] = [];
  for (const page of ALL_PAGES) {
    const cites = page.sourceIds.includes(sourceId) || page.sections.some(section => section.sourceIds.includes(sourceId));
    if (!cites) continue;
    const found = wisdomPage(page.id);
    if (found) citedOn.push(found);
  }
  return { source, citedOn };
}

/** A link into the Wisdom Base, in the lesson's gold. */
export const WisdomLink: React.FC<{ pageId: string; children?: React.ReactNode }> = ({ pageId, children }) => {
  const page = wisdomPage(pageId);
  if (!page) return <>{children}</>;
  return (
    <Link to={page.href} className="tj-explore-link" style={{ color: C.gold, textDecoration: 'underline', textDecorationColor: 'rgb(var(--tj-read-gold-rgb) / 0.4)', textUnderlineOffset: 3 }}>
      {children ?? page.label}
    </Link>
  );
};

/**
 * One passage from the Wisdom Base, set inside a lesson: the page it belongs
 * to in small capitals, the passage in the reader's body type, and the way to
 * read the rest. `heading` replaces the page label when the lesson names the
 * passage by what it is about ("Brewing", "In the cup"). Renders nothing for a
 * passage that is not approved, so a withdrawn claim leaves no stale words.
 */
export const WisdomPassage: React.FC<{ claimId: string; heading?: string; compact?: boolean }> = ({ claimId, heading, compact = false }) => {
  const claim = wisdomClaim(claimId);
  if (!claim) return null;
  const page = wisdomPage(claim.pageId);
  const href = wisdomLinkFor(claimId);
  return (
    <aside
      data-reveal
      data-claim={claimId}
      style={{
        maxWidth: 640,
        margin: compact ? '1rem auto 0' : 'clamp(1.5rem,4vw,2.5rem) auto',
        padding: '0 1.5rem',
      }}
    >
      <div style={{ borderLeft: '1px solid rgb(var(--tj-read-gold-rgb) / 0.4)', paddingLeft: 'clamp(1rem,3vw,1.5rem)' }}>
        <div style={{ fontFamily: F.ui, fontSize: 'var(--fs-ui-11)', fontWeight: 500, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.dim, marginBottom: '0.5rem' }}>
          {heading ?? page?.label ?? claim.label}
        </div>
        <p style={{ fontFamily: F.body, fontSize: S.body, lineHeight: 1.7, color: C.ink, margin: 0 }}>{claim.text}</p>
        {href && (
          <Link to={href} className="tj-explore-link" style={{ display: 'inline-block', marginTop: '0.6rem', fontFamily: F.ui, fontSize: 'var(--fs-ui-11)', letterSpacing: '0.16em', textTransform: 'uppercase', color: C.gold, textDecoration: 'none' }}>
            {page ? `${page.label} in Wisdom` : 'Read it in Wisdom'}
          </Link>
        )}
      </div>
    </aside>
  );
};
