/** Named places for a Curate tea's photos (label, dry leaf, cup), stored in
 *  tea_compass_entries.photo_roles. The sheet no longer shows them (Adrian,
 *  2026-12-15: order matters more than labels; he drags photos into order),
 *  but the stored roles are still read and kept as they are. */
export const PHOTO_PLACES = ['label', 'leaf', 'cup'] as const;
export type PhotoPlace = typeof PHOTO_PLACES[number];
export type PhotoRoles = Partial<Record<string, PhotoPlace>>;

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

/** The shot a shop row shows for a tea: its dry leaf, the photo whose file name
 *  says leaf (`…-leaf.webp`). No such photo, no leaf: a bowl or cup shot is never
 *  cropped into, so the row shows only leaves (Adrian, 2026-12-15). */
export function shopLeafPhoto(image: string | null | undefined, more?: readonly string[] | null): string | null {
  const photos = [image, ...(more ?? [])].filter((url): url is string => Boolean(url));
  return photos.find(url => /(^|[-_/.])leaf([-_.]|$)/i.test(url.split('?')[0].split('/').pop() ?? '')) ?? null;
}

/** The one dry-leaf picture each tea type has (public/photos/pour-leaves): the pour pad's tiles and the Wisdom web. */
export const typeLeafPhoto = (type: string): string => `/photos/pour-leaves/${type.toLowerCase()}.jpg`;
