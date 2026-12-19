/**
 * The plant a tea came from and how old it is (mother tree, wild, old tree...),
 * carried from the product row to the page, where it is said plainly as fact
 * (docs/TEA_LADDERS.md, Adrian 2026-12-15). Values are PLANT_KINDS in
 * curateStructuredFields.ts.
 */
export interface PlantFacts {
  plantKind?: string | null;
  plantAgeYears?: number | null;
}

/**
 * The Wisdom page each plant kind is read on: one permanent page per kind
 * (Adrian, 2026-12-16), so the tea page's line and figure, the Curate ladders
 * and the page's own list of teas all point at the same place.
 */
export const PLANT_KIND_PAGE: Readonly<Record<string, string>> = {
  mother_tree: 'mother-tree', single_bush: 'single-bush', old_tree: 'gushu', wild: 'wild', garden: 'tai-di-cha',
};

/** The Wisdom page id for a plant kind, if it is one. */
export function plantPageId(kind?: string | null): string | undefined {
  return kind ? PLANT_KIND_PAGE[kind] : undefined;
}

/** Where a plant kind is read: its grade page in Wisdom. */
export function plantPageHref(kind?: string | null): string | undefined {
  const id = plantPageId(kind);
  return id ? `/wisdom/grade/${id}` : undefined;
}

/** Whether a Wisdom page is a plant kind's page (the teas it lists are the teas of that plant). */
export function isPlantPage(pageId: string): boolean {
  return Object.values(PLANT_KIND_PAGE).includes(pageId);
}
