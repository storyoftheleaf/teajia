import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import mapped from '../../../data/tea-wisdom-source/region-map.json';
import { eastOf, heightOf, readLand, southOf } from '../../components/shared/landData';
import '../../wisdom/reference/wisdomDataEager';
import { GENERATED_TEA_REFERENCE_PAGES } from '../../wisdom/reference/wisdomData';
import { regionMapHref } from './mapLinks';

const landFile = (id: string) => `public/land/${id}.bin`;
const land = (id: string) => {
  const bytes = gunzipSync(readFileSync(landFile(id)));
  return readLand(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
};

describe('the growing regions on the map', () => {
  it('holds only places with a page to open, each in a region, on land of its own', () => {
    const known = new Set<string>(GENERATED_TEA_REFERENCE_PAGES.map(page => page.id)), regions = new Set(mapped.regions.map(region => region.id));
    for (const place of mapped.places) {
      expect(known, place.id).toContain(place.id);
      expect(regions, place.id).toContain(place.in);
    }
    for (const region of mapped.regions) expect('told' in region, region.id).toBe(known.has(region.id));
    for (const id of ['asia', ...regions, ...mapped.places.map(place => place.id)]) expect(existsSync(landFile(id)), id).toBe(true);
    const ids = [...mapped.regions, ...mapped.places].map(one => one.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('reads the heights back: Alishan is high in its own land, the sea beside Taiwan is not', () => {
    const { lon, lat } = mapped.places.find(place => place.id === 'alishan')!;
    const height = heightOf(land('alishan'), eastOf(lon), southOf(lat));
    expect(height).toBeGreaterThan(0.8);
    expect(height).toBeLessThan(3);
    expect(heightOf(land('asia'), eastOf(123.5), southOf(23))).toBeLessThan(0.05);
  });

  it('links a place that is on it, and no other', () => {
    expect(regionMapHref('alishan')).toBe('/wisdom/regions?at=alishan');
    expect(regionMapHref('nowhere')).toBeNull();
  });
});
