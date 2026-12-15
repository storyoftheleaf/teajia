/**
 * The three depths of a Wisdom section, and how much of them a tea page opens
 * by itself (docs/TEA_LADDERS.md, sections 2 and 4).
 *
 * A section `{#key}` is the paragraph. `{#key-line}` is its one-sentence form and
 * `{#key-why}` the evidence behind it. A tea page fills itself to a good length,
 * opening the whys first, and anything past that opens in place on a tap
 * (Adrian, 2026-12-15: "the geeky part might be expanded automatically ... based
 * on the quantity of writing").
 */
import type { PublicClaim } from './claims';

export type Depth = 'line' | 'paragraph' | 'why';

const SUFFIX = /-(line|why)$/;

export function depthOf(sectionKey: string): Depth {
  const match = SUFFIX.exec(sectionKey);
  return match ? (match[1] as Depth) : 'paragraph';
}

/** The paragraph's key a depth belongs to: `rice-scent-why` belongs to `rice-scent`. */
export function depthBase(sectionKey: string): string {
  return sectionKey.replace(SUFFIX, '');
}

/** A line or a why is part of another section, never a passage of its own. */
export function isExtraDepth(sectionKey: string): boolean {
  return depthOf(sectionKey) !== 'paragraph';
}

const usable = (claim: PublicClaim | undefined): claim is PublicClaim =>
  Boolean(claim && claim.reviewState !== 'withdrawn' && claim.text.trim());

/**
 * What a reader can open under a marked term, deepest last: the section's
 * paragraph in full (the entry only drew a sentence from it) and its why.
 */
export function deeperFor(claimId: string, claims: readonly PublicClaim[]): PublicClaim[] {
  const marked = claims.find(claim => claim.claimId === claimId);
  if (!marked) return [];
  const base = `${marked.pageId}:${depthBase(marked.sectionKey)}`;
  const find = (id: string) => claims.find(claim => claim.claimId === id);
  return [find(base), find(`${base}-why`)].filter(usable);
}

/**
 * The span About this tea reads in with nothing tapped open, not counting
 * Adrian's own note, which is always added on top (docs/TEA_LADDERS.md, "How long").
 * Under the floor the tea's thin rungs go to the top of the research list.
 */
export const ABOUT_WORDS = { floor: 200, target: 300, ceiling: 400 } as const;

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export interface Opener { id: string; depth: Depth; words: number }

/**
 * Which openers start open: the whys, in reading order, while the page is under
 * its target and the next one still fits the ceiling. A full paragraph opens only
 * on a tap, because the entry already told its gist and would read twice.
 */
export function openOnLoad(baseWords: number, openers: readonly Opener[], words: { target: number; ceiling: number } = ABOUT_WORDS): Set<string> {
  const open = new Set<string>();
  let total = baseWords;
  for (const opener of openers.filter(o => o.depth === 'why')) {
    if (total >= words.target) break;
    if (total + opener.words > words.ceiling) continue;
    open.add(opener.id);
    total += opener.words;
  }
  return open;
}
