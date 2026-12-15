// Where a tea sits in the hierarchy: family > type > the tea itself (Adrian, 2026-11-30).
//
// A tea's record type is a shelf in the shop, written by whoever added it. The words in
// its name can say more: Ya Bao is its own tea, not a white tea, whatever shelf it is on.
// Every name-word page (leaf_grade, named_tea) states, from research, where a tea it
// names sits (`class:` in its front matter):
//   - a family or type id: the tea truly belongs there (Gong Ting sits under Shou);
//   - `any`: a word used across types (Gushu, Pre-Qingming); the record's type stands;
//   - `own`: a tea of its own, under no family (Ya Bao); no family kit speaks for it.
// A tea never takes a family's words (story, what people notice) unless its name agrees.
// When the name places the tea under one family and the record under another, neither
// is used until someone researches which is right. Read by listingFacts, so the shop,
// the composer and the needs check all follow the one rule.
import { findMarkById, matchNamedIn } from '../producers';
import { GENERATED_TEA_REFERENCE_PAGES } from './generatedPages';

export interface PlacementPage {
  id: string;
  kind: string;
  label: string;
  nativeName?: string;
  parentId?: string;
  classOf?: string;
}

export interface TeaPlacement {
  /** The record type when the name agrees with it (or says nothing); undefined otherwise. */
  type?: string;
  /** A name-word page that makes the tea its own kind (Ya Bao). */
  ownClass?: PlacementPage;
  /** A name-word page that places the tea under a family the record's type is not in. */
  conflict?: PlacementPage;
}

/** The record types each family or type page holds. Pu’er holds both its types. */
const TYPES_OF: Record<string, readonly string[]> = {
  white: ['White'], green: ['Green'], yellow: ['Yellow'], red: ['Red'], oolong: ['Oolong'], dark: ['Dark'],
  puer: ['Sheng', 'Shou'], sheng: ['Sheng'], shou: ['Shou'],
};

const NAME_WORD_KINDS = new Set(['leaf_grade', 'named_tea']);

/** The record types a class id belongs to, found by walking up its parents. */
export function typesOfClass(classId: string, pages: readonly PlacementPage[]): readonly string[] {
  const byId = new Map(pages.map(page => [page.id, page]));
  const seen = new Set<string>();
  let current: string | undefined = classId;
  while (current && !seen.has(current)) {
    if (TYPES_OF[current]) return TYPES_OF[current];
    seen.add(current);
    current = byId.get(current)?.parentId;
  }
  return [];
}

/** The name-word pages a tea's names carry, plus its confirmed named tea's page. */
export function namePagesFor<P extends PlacementPage>(names: readonly (string | null | undefined)[], pages: readonly P[], namedTeaId?: string): P[] {
  const wordPages = pages.filter(page => NAME_WORD_KINDS.has(page.kind))
    // A mark row shares its page's id, so its other spellings (Yabao) count too.
    .map(page => ({ page, id: page.id, name: page.label, chineseName: page.nativeName, altNames: [...(findMarkById(page.id)?.altNames ?? [])] }));
  const found = matchNamedIn(wordPages, ...names).map(entry => entry.page);
  const named = namedTeaId ? pages.find(page => page.id === namedTeaId && NAME_WORD_KINDS.has(page.kind)) : undefined;
  return [...new Set([...(named ? [named] : []), ...found])];
}

export function teaPlacement(
  names: readonly (string | null | undefined)[],
  recordType: string | undefined,
  options: { pages?: readonly PlacementPage[]; namedTeaId?: string } = {},
): TeaPlacement {
  const pages = options.pages ?? (GENERATED_TEA_REFERENCE_PAGES as readonly PlacementPage[]);
  const namePages = namePagesFor(names, pages, options.namedTeaId);
  const ownClass = namePages.find(page => page.classOf === 'own');
  if (ownClass) return { ownClass };
  const conflict = recordType === undefined ? undefined : namePages.find(page => (
    page.classOf && page.classOf !== 'any' && !typesOfClass(page.classOf, pages).includes(recordType)
  ));
  if (conflict) return { conflict };
  return recordType === undefined ? {} : { type: recordType };
}

/**
 * The grades a tea of this type can be given: the Wisdom Base's grade pages
 * (leaf_grade) used across types (`any`) or under this type's family. A grade is
 * picked from these, never typed (Adrian, 2026-12-15: "we're trying to categorize
 * these ... not places that I can just type a random thing that won't match").
 * A new grade is a new Wisdom page first. A tea of its own (`own`) is not a grade.
 */
export function gradeChoices<P extends PlacementPage>(type: string | null | undefined, pages: readonly P[]): P[] {
  return pages.filter(page => page.kind === 'leaf_grade' && page.classOf && page.classOf !== 'own'
    && (page.classOf === 'any' || (!!type && typesOfClass(page.classOf, pages).includes(type))))
    .sort((a, b) => (a.classOf === 'any' ? 1 : 0) - (b.classOf === 'any' ? 1 : 0) || a.label.localeCompare(b.label));
}
