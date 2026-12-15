/**
 * The depths of a Wisdom section (docs/TEA_LADDERS.md, sections 2 and 4).
 *
 * A section `{#key}` is the paragraph. `{#key-line}` is its one-sentence form,
 * `{#key-why}` the science behind it, `{#key-thought}` a reflection and
 * `{#key-tcm}` what Chinese medicine says. On a tea page every one stays closed
 * until tapped (Adrian, 2026-12-15: "we should not hit people with" them, they are
 * for whoever wants to learn more as they read). A why opens under a +, a thought
 * or Chinese medicine under a star, as a card he may share.
 */
import type { PublicClaim } from './claims';

export type Depth = 'line' | 'paragraph' | 'why' | 'thought' | 'tcm';

const SUFFIX = /-(line|why|thought|tcm)$/;

export function depthOf(sectionKey: string): Depth {
  const match = SUFFIX.exec(sectionKey);
  return match ? (match[1] as Depth) : 'paragraph';
}

/** The paragraph's key a depth belongs to: `rice-scent-why` belongs to `rice-scent`. */
export function depthBase(sectionKey: string): string {
  return sectionKey.replace(SUFFIX, '');
}

/** A line, why, thought or Chinese medicine note is part of another section, never a passage of its own. */
export function isExtraDepth(sectionKey: string): boolean {
  return depthOf(sectionKey) !== 'paragraph';
}

const usable = (claim: PublicClaim | undefined): claim is PublicClaim =>
  Boolean(claim && claim.reviewState !== 'withdrawn' && claim.text.trim());

/** A thought or a Chinese medicine note: shown under a star, as a card to share. */
export function isStarDepth(depth: Depth): boolean {
  return depth === 'thought' || depth === 'tcm';
}

/**
 * What a reader can open under a marked term: the section's paragraph in full
 * (the entry only drew a sentence from it), its why, then its thought and its
 * Chinese medicine note.
 */
export function deeperFor(claimId: string, claims: readonly PublicClaim[]): PublicClaim[] {
  const marked = claims.find(claim => claim.claimId === claimId);
  if (!marked) return [];
  const base = `${marked.pageId}:${depthBase(marked.sectionKey)}`;
  const find = (id: string) => claims.find(claim => claim.claimId === id);
  return [find(base), find(`${base}-why`), find(`${base}-thought`), find(`${base}-tcm`)].filter(usable);
}

/**
 * The span About this tea reads in with nothing tapped open, not counting
 * Adrian's own note, which is always added on top: a short paragraph for each
 * step the tea stands on (docs/TEA_LADDERS.md, "How long"). Under the floor the
 * tea's thin steps go to the top of the research list.
 */
export const ABOUT_WORDS = { floor: 200, target: 330, ceiling: 450 } as const;

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
