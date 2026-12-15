/** The named places on a Curate tea's photo strip (Adrian, 2026-12-15): the
 *  label first, then the dry leaf and the cup, in the order photos arrive.
 *  A photo with no place is Other. One photo holds a place at a time. */
export const PHOTO_PLACES = ['label', 'leaf', 'cup'] as const;
export type PhotoPlace = typeof PHOTO_PLACES[number];
export type PhotoRoles = Partial<Record<string, PhotoPlace>>;
export const PHOTO_PLACE_WORDS: Record<PhotoPlace, string> = { label: 'Label', leaf: 'Dry leaf', cup: 'Cup' };

const isPlace = (value: unknown): value is PhotoPlace => PHOTO_PLACES.includes(value as PhotoPlace);

/** Stored roles, kept only where the place is a known one (a JSON string or object). */
export function readPhotoRoles(raw: unknown): PhotoRoles {
  let value = raw;
  if (typeof value === 'string') { try { value = JSON.parse(value); } catch { return {}; } }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const roles: PhotoRoles = {};
  for (const [url, place] of Object.entries(value as Record<string, unknown>)) if (url && isPlace(place)) roles[url] = place;
  return roles;
}

/** The photo holding a place, if it is still one of the tea's photos. */
export function photoInPlace(roles: PhotoRoles | null | undefined, photos: string[], place: PhotoPlace): string | undefined {
  return photos.find(url => roles?.[url] === place);
}

/** Put a photo in a place (null: back to Other). Whoever held the place goes to Other;
 *  places of photos no longer on the tea are dropped. */
export function placePhoto(roles: PhotoRoles | null | undefined, photos: string[], url: string, place: PhotoPlace | null): PhotoRoles {
  const next: PhotoRoles = {};
  for (const photo of photos) {
    const held = roles?.[photo];
    if (held && photo !== url && held !== place) next[photo] = held;
  }
  if (place) next[url] = place;
  return next;
}

/** A reframed photo keeps its place under its new address. */
export function carryPhotoPlace(roles: PhotoRoles | null | undefined, oldUrl: string, newUrl: string): PhotoRoles {
  const next: PhotoRoles = { ...(roles ?? {}) };
  if (next[oldUrl]) { next[newUrl] = next[oldUrl]; delete next[oldUrl]; }
  return next;
}

/** The shot a shop row shows for a tea: its dry leaf. A photo whose file name says
 *  leaf wins (`…-leaf.webp`); failing that the lead photo, which is usually the
 *  leaf in a bowl, so `tight` asks the row to crop into its middle, past the rim. */
export function leafPhotoOf(image: string | null | undefined, more?: readonly string[] | null): { url: string; tight: boolean } | null {
  const photos = [image, ...(more ?? [])].filter((url): url is string => Boolean(url));
  const leaf = photos.find(url => /(^|[-_/.])leaf([-_.]|$)/i.test(url.split('?')[0].split('/').pop() ?? ''));
  if (leaf) return { url: leaf, tight: false };
  return photos[0] ? { url: photos[0], tight: true } : null;
}
