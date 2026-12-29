/**
 * The depths of a Wisdom section (docs/TEA_LADDERS.md, sections 2 and 4).
 *
 * A section `{#key}` is the paragraph. `{#key-line}` is its one-sentence form,
 * `{#key-why}` the science behind it, `{#key-tcm}` what Chinese medicine says,
 * `{#key-history}` its history, `{#key-mind}` what psychology says, and
 * `{#key-thought}` a reflection. On a tea page every one stays closed until tapped
 * (Adrian, 2026-12-15: "we should not hit people with" them, they are for whoever
 * wants to learn more as they read). Each chip names its kind in a word (Adrian,
 * 14:27: "it could be psychology, it could be history... have it look different"),
 * and every kind opens the same way, in one note place per paragraph, a box
 * under the row of chips.
 */
import type { PublicClaim } from './claims';
import { entrySegments, type ComposedEntry } from './composedEntry';

export type Depth = 'line' | 'paragraph' | 'why' | 'tcm' | 'history' | 'mind' | 'thought';

const SUFFIX = /-(line|why|tcm|history|mind|thought)$/;

/** The kinds of chip under a paragraph, in the order they sit: mark, name, and the word the chip's class carries. */
export const CHIP_KINDS = {
  why: { mark: '+', name: 'Science' },
  tcm: { mark: '☯', name: 'Chinese medicine' },
  history: { mark: '❦', name: 'History' },
  mind: { mark: '◎', name: 'Mind' },
  thought: { mark: '✦', name: 'Thought' },
} as const;
export type ChipKind = keyof typeof CHIP_KINDS;
const CHIP_ORDER = Object.keys(CHIP_KINDS) as ChipKind[];

/** Where a chip sorts under its paragraph: a full paragraph and science first, then the kinds in order. */
export function chipRank(sectionKey: string): number {
  const kind = chipKindOf(sectionKey);
  return kind ? CHIP_ORDER.indexOf(kind) : 0;
}

export function chipKindOf(sectionKey: string): ChipKind | null {
  const depth = depthOf(sectionKey);
  return depth in CHIP_KINDS ? (depth as ChipKind) : null;
}

export function depthOf(sectionKey: string): Depth {
  const match = SUFFIX.exec(sectionKey);
  return match ? (match[1] as Depth) : 'paragraph';
}

/** The paragraph's key a depth belongs to: `rice-scent-why` belongs to `rice-scent`. */
export function depthBase(sectionKey: string): string {
  return sectionKey.replace(SUFFIX, '');
}

/** A one-line version is for tea pages: on its own page, the paragraph beside it already says it. */
export function repeatsParagraph(sectionKey: string, sections: readonly { key: string }[]): boolean {
  return depthOf(sectionKey) === 'line' && sections.some(section => section.key === depthBase(sectionKey));
}

/** A line, why, thought or Chinese medicine note is part of another section, never a passage of its own. */
export function isExtraDepth(sectionKey: string): boolean {
  return depthOf(sectionKey) !== 'paragraph';
}

const usable = (claim: PublicClaim | undefined): claim is PublicClaim =>
  Boolean(claim && claim.reviewState !== 'withdrawn' && claim.text.trim());

/**
 * What a reader can open under a marked term: the section's paragraph in full
 * (the entry only drew a sentence from it), then each chip kind in order.
 */
export function deeperFor(claimId: string, claims: readonly PublicClaim[]): PublicClaim[] {
  const marked = claims.find(claim => claim.claimId === claimId);
  if (!marked) return [];
  const base = `${marked.pageId}:${depthBase(marked.sectionKey)}`;
  const find = (id: string) => claims.find(claim => claim.claimId === id);
  return [find(base), ...CHIP_ORDER.map(kind => find(`${base}-${kind}`))].filter(usable);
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

/**
 * What opens under each paragraph of a tea's entry (and its notice), once per
 * claim across the entry, in reading order: a marked term brings what lies under
 * it, a whole section opens only when named in `opens`, and a section the
 * paragraph already tells in its own words is left out. Science first, then the
 * kinds in order. At most two per paragraph (docs/TEA_LADDERS.md, "A chip earns
 * its place"; guard chipRule.test.ts).
 */
export function entryOpeners(entry: ComposedEntry, claims: readonly PublicClaim[]): PublicClaim[][] {
  const seen = new Set<string>();
  const byId = new Map(claims.map(claim => [claim.claimId, claim]));
  const all = [...entry.paragraphs, ...(entry.notice ? [entry.notice] : [])];
  return all.map(paragraph => {
    const marked = entrySegments(paragraph.text).flatMap(segment => (segment.claimId ? deeperFor(segment.claimId, claims) : []))
      .filter(claim => depthOf(claim.sectionKey) !== 'paragraph');
    const named = (paragraph.opens ?? []).flatMap(id => (byId.has(id) ? [byId.get(id)!] : []));
    const openers = [...named, ...marked]
      .filter((claim, index, list) => list.findIndex(other => other.claimId === claim.claimId) === index)
      .filter(claim => !seen.has(claim.claimId) && !paragraph.text.includes(claim.text.slice(0, 60)))
      .map((claim, index) => ({ claim, index, rank: chipRank(claim.sectionKey) }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map(({ claim }) => claim);
    openers.forEach(claim => seen.add(claim.claimId));
    return openers;
  });
}
