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
