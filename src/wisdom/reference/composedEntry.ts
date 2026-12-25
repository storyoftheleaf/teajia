/**
 * One composed entry per tea: the plan in https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/tea-wisdom-composed-entry.md.
 *
 * An entry is a few paragraphs, each built from one layer of the stack (lot,
 * maker, grade, place, age, type), closed, where allowed, by what people often
 * notice about the style. No brewing: it stays on the Wisdom type pages (Adrian, 2026-11-30). Terms the writer used are marked
 * `[shown text](page:section)`; the page turns a mark into a link only when
 * the Wisdom page behind it says more than the sentence did. This lot's age is
 * marked `{age 1990} years` and worked out when it is shown (shared/teaAge.ts).
 *
 * Phase 1 entries are written by hand as the target. Phase 2's composer must
 * produce the same shape.
 */
import type { PublicClaim } from './claims';
import { withAges } from '../../../shared/teaAge';
import { wisdomHrefFor } from './listingPassages';
import { GENERATED_TEA_REFERENCE_PAGES, wisdomDerived } from './wisdomData';

/** Public page kinds, so a link goes to the page's own route (a family is not a type). */
const pageKinds = wisdomDerived(() => new Map<string, string>(GENERATED_TEA_REFERENCE_PAGES.map(page => [page.id, page.kind])));

/** The page's route, and whether that page scrolls to a section anchor. */
function pageRoute(claim: Pick<PublicClaim, 'axis' | 'pageId' | 'sectionKey'>): { path: string; anchors: boolean } {
  const id = encodeURIComponent(claim.pageId);
  switch (pageKinds().get(claim.pageId)) {
    case 'tea_family': return { path: `/wisdom/family/${id}`, anchors: false };
    case 'tea_type': return { path: `/wisdom/type/${id}`, anchors: true };
    case 'leaf_grade': return { path: `/wisdom/grade/${id}`, anchors: true };
    case 'cultivar': return { path: `/wisdom/cultivar/${id}`, anchors: true };
    case 'producer': return { path: `/wisdom/producer/${id}`, anchors: false };
    case 'major_region':
    case 'tea_area': return { path: `/wisdom/region/${id}`, anchors: false };
    case 'named_tea': return { path: `/wisdom/named/${id}`, anchors: false };
    default: {
      const path = wisdomHrefFor(claim).split('#')[0];
      return { path, anchors: claim.axis !== 'place' };
    }
  }
}

export type EntryLayer = 'lot' | 'named' | 'maker' | 'strain' | 'grade' | 'place' | 'age' | 'type';

export interface ComposedParagraph {
  layer: EntryLayer | 'notice';
  /** Plain prose with `[term](page:section)` and `{age 1990}` marks. */
  text: string;
  /** The step this paragraph tells, shown above it: "The tree", "The place" (Adrian, 2026-12-15). */
  label?: string;
  /** Wisdom sections that open under this paragraph on a tap, beyond those its marks bring. */
  opens?: readonly string[];
}

export interface ComposedEntry {
  productId: string;
  paragraphs: readonly ComposedParagraph[];
  /** The style sentence. Omitted where the listing carries no sensory copy. */
  notice?: ComposedParagraph & { styleName: string };
  /** What would make the entry richer, for the builder only. Never rendered to customers. */
  missing: readonly string[];
}

export type EntrySegment = { text: string; claimId?: undefined } | { text: string; claimId: string };

const MARK = /\[([^\]]+)\]\(([a-z0-9-]+:[a-z0-9-]+)\)/g;

/** The text as the page shows it, ages worked out for this year. `ages: 'marked'` leaves them for whoever serves it. */
export function entrySegments(source: string, { ages = 'shown' }: { ages?: 'shown' | 'marked' } = {}): EntrySegment[] {
  const text = ages === 'shown' ? withAges(source) : source;
  const segments: EntrySegment[] = [];
  let last = 0;
  for (const match of text.matchAll(MARK)) {
    if (match.index! > last) segments.push({ text: text.slice(last, match.index) });
    segments.push({ text: match[1], claimId: match[2] });
    last = match.index! + match[0].length;
  }
  if (last < text.length) segments.push({ text: text.slice(last) });
  return segments;
}

/** Every claim an entry rests on, in reading order, without repeats. */
export function entryClaimUses(entry: ComposedEntry): string[] {
  const all = [...entry.paragraphs, ...(entry.notice ? [entry.notice] : [])];
  return [...new Set(all.flatMap(paragraph => [
    ...entrySegments(paragraph.text).flatMap(s => (s.claimId ? [s.claimId] : [])),
    ...(paragraph.opens ?? []),
  ]))];
}

/**
 * Where a marked term links, or null. A term links only when its Wisdom page
 * holds at least two live sections, so the reader lands somewhere that says
 * more than the sentence they just read.
 */
export function entryLinkFor(claimId: string, claims: readonly PublicClaim[]): string | null {
  const claim = claims.find(entry => entry.claimId === claimId);
  if (!claim || claim.reviewState === 'withdrawn') return null;
  const sections = claims.filter(entry => entry.pageId === claim.pageId && entry.reviewState !== 'withdrawn');
  if (sections.length < 2) return null;
  return sectionHref(claim);
}

/**
 * The Wisdom page a section lives on. Type and grade pages anchor each section
 * by its heading (ReferenceFactSections) and scroll to it; family, region and
 * named pages open at the top.
 */
export function sectionHref(claim: Pick<PublicClaim, 'axis' | 'pageId' | 'sectionKey' | 'label'>): string {
  const route = pageRoute(claim);
  if (!route.anchors) return route.path;
  return `${route.path}#reference-${claim.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}
