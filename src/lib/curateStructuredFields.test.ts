import { describe, expect, it } from 'vitest';
import { readCompassStructuredPatch } from './curateStructuredFields';

describe('the plant and place facts', () => {
  it('keeps a picked plant, its age and the mountain, each with who says so', () => {
    expect(readCompassStructuredPatch({ plant_kind: 'mother_tree', plant_kind_source: 'seller', plant_age_years: 300, plant_age_source: 'seller', place_mountain: 'phoenix-mountain', place_mountain_source: 'checked' }))
      .toEqual({ plant_kind: 'mother_tree', plant_kind_source: 'seller', plant_age_years: 300, plant_age_source: 'seller', place_mountain: 'phoenix-mountain', place_mountain_source: 'checked' });
    expect(readCompassStructuredPatch({ plant_kind: null, plant_age_years: null })).toEqual({ plant_kind: null, plant_age_years: null });
  });
  it('refuses a plant that is not on the list, a part year and an unknown source', () => {
    expect(() => readCompassStructuredPatch({ plant_kind: 'ancient' })).toThrow(/plant_kind/);
    expect(() => readCompassStructuredPatch({ plant_age_years: 300.5 })).toThrow(/whole years/);
    expect(() => readCompassStructuredPatch({ plant_age_years: 0 })).toThrow();
    expect(() => readCompassStructuredPatch({ place_mountain_source: 'maybe' })).toThrow(/seller or checked/);
  });
});
