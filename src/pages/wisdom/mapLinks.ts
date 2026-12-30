import mapped from '../../../data/tea-wisdom-source/region-map.json';

export interface MapSearchLink {
  label: string;
  url: string;
}

/**
 * Opens a provider search rather than pretending the reference holds precise
 * coordinates. Apple Maps is the dependable choice for Chinese places;
 * elsewhere the familiar cross-platform Google Maps URL is used.
 */
export function mapSearchLink(parts: readonly (string | undefined)[], country: string): MapSearchLink {
  const query = [...new Set([...parts, country].filter((value): value is string => Boolean(value?.trim())))]
    .join(', ');
  if (country === 'China') {
    return { label: 'View map', url: `https://maps.apple.com/?q=${encodeURIComponent(query)}` };
  }
  return {
    label: 'View map',
    url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
  };
}

const MAPPED = new Set([...mapped.regions, ...mapped.places].map(one => one.id));
/** This place on the growing regions' own map (RegionMap), or null while nobody has placed it there. */
export const regionMapHref = (id: string): string | null => (MAPPED.has(id) ? `/wisdom/regions?at=${id}` : null);
