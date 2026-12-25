import type { DraftReferencePage } from './claims';

/** Where a Wisdom page is read. Reference topics have no page of their own yet. */
export function wisdomPageHref(pageId: string, kind: DraftReferencePage['kind']): string | null {
  switch (kind) {
    case 'leaf_grade': return `/wisdom/grade/${pageId}`;
    case 'named_tea': return `/wisdom/named/${pageId}`;
    case 'tea_type': return `/wisdom/type/${pageId}`;
    case 'tea_family': return `/wisdom/family/${pageId}`;
    case 'cultivar': return `/wisdom/cultivar/${pageId}`;
    case 'producer': return `/wisdom/producer/${pageId}`;
    case 'major_region':
    case 'tea_area': return `/wisdom/region/${pageId}`;
    default: return null;
  }
}
