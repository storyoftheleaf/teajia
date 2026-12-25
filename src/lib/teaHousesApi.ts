/**
 * The tea house portfolio's routes (worker/src/teaHouses.ts), kept out of
 * api.ts, which is past its length ceiling. Shapes in src/lib/teaHousesContract.ts.
 */
import { useQuery } from '@tanstack/react-query';
import { API_URL, authedFetch, fetchWithTimeout, handleResponse } from './api';
import { teaHousesOpen } from './teaHouses';
import { REVOCABLE_QUERY } from './revocableQuery';
import { teaTableOpen } from './teaTable';
import type { TeaTableRecap } from './teaTableContract';
import type { TeaHouseBuild, TeaHouseManage, TeaHousePage, TeaHousePart, TeaHouseWork } from './teaHousesContract';

const house = (id: string) => encodeURIComponent(id);

export const teaHousesApi = {
  work: async (): Promise<TeaHouseWork> =>
    handleResponse(await fetchWithTimeout(`${API_URL}/api/tea-houses/work`, { cache: 'no-store' })),
  page: async (slug: string): Promise<TeaHousePage> =>
    handleResponse(await fetchWithTimeout(`${API_URL}/api/tea-houses/work/${encodeURIComponent(slug)}`, { cache: 'no-store' })),
  // Tea spaces, step 3: the one page of spaces (worker/src/teaSpacesPage.ts).
  spaces: async (): Promise<TeaSpacesAnswer> =>
    handleResponse(await fetchWithTimeout(`${API_URL}/api/tea-spaces`, { cache: 'no-store' })),
  // One shown tea space's own page (worker/src/teaSpacePages.ts).
  space: async (id: string): Promise<{ space: PublicTeaSpace }> =>
    handleResponse(await fetchWithTimeout(`${API_URL}/api/tea-spaces/${encodeURIComponent(id)}`, { cache: 'no-store' })),
  build: async (): Promise<TeaHouseBuild> =>
    handleResponse(await fetchWithTimeout(`${API_URL}/api/tea-houses/build`, { cache: 'no-store' })),
  manage: {
    list: (): Promise<TeaHouseManage> => authedFetch(`${API_URL}/api/admin/tea-houses`),
    savePart: (houseId: string, part: TeaHousePart, words: string, photographs: string[]): Promise<TeaHouseManage> =>
      authedFetch(`${API_URL}/api/admin/tea-houses/${house(houseId)}/parts/${part}`, {
        method: 'PUT', body: JSON.stringify({ words, photographs }),
      }),
    removePart: (houseId: string, part: TeaHousePart): Promise<TeaHouseManage> =>
      authedFetch(`${API_URL}/api/admin/tea-houses/${house(houseId)}/parts/${part}`, { method: 'DELETE' }),
    show: (houseId: string, shown: boolean): Promise<TeaHouseManage> =>
      authedFetch(`${API_URL}/api/admin/tea-houses/${house(houseId)}/page`, { method: 'PUT', body: JSON.stringify({ shown }) }),
    order: (houses: string[]): Promise<TeaHouseManage> =>
      authedFetch(`${API_URL}/api/admin/tea-houses/order`, { method: 'PUT', body: JSON.stringify({ houses }) }),
  },
};

export const TEA_HOUSES_WORK_KEY = ['tea-houses', 'work'] as const;

/** A tea space as the public sees it: its look, what it is for, whose it is and its area, never the point. */
export type PublicTeaSpace = {
  id: string;
  name: string;
  /** The general vicinity its owner writes ("Penestanan"), never the address. */
  area: string | null;
  line: string | null;
  room: string | null;
  table: string | null;
  pour: string | null;
  /** What is always true for a guest arriving (shoes off, no scent): one quiet line. */
  before?: string | null;
  /** In order, the first the cover. */
  photos: string[];
  /** The house the space belongs to, when it is a house of its own ("Intaaya"), and its own links. */
  keeper?: string | null;
  keeper_links?: string[];
  /** What Teajia brought to the space; only ever on the site's own people's spaces. */
  teajia?: string | null;
  served_by: { name: string; slug: string } | null;
  /** A space Teajia set up, told as a letter (worker/src/spaceLetter.ts); only ever on its own page. */
  letter?: LetterPart[];
};

/** One part of a letter: a passage, or a photograph set into it. The first may be the cover. */
export type LetterPart =
  | { kind: 'words'; kicker: string | null; lead: string | null; text: string | null }
  | { kind: 'photo'; shape: 'cover' | 'band' | 'beside' | 'wide'; photo: string; heading: string | null; line: string | null };

/**
 * A space that is a house of its own (it names its keeper) is Teajia's work
 * there, not a place to ask for a seat (Adrian, 2026-12-07, on Intaaya: "a
 * portfolio piece of what you can do if you hire Teajia rather than an actual
 * place to book a table"). It shows under Work with Teajia, and no table is
 * set at it from here.
 */
export function isTeajiaWork(space: Pick<PublicTeaSpace, 'keeper'>): boolean {
  return Boolean(space.keeper);
}

/** Each part's photographs, in the owner's order: the photographs after the cover, shared out in turn. */
export function photosByPart(photos: readonly string[], parts: number): string[][] {
  if (parts === 0) return [];
  // Fewer photographs than parts: the first parts take one each, the room first.
  if (photos.length < parts) return Array.from({ length: parts }, (_, index) => photos.slice(index, index + 1));
  return Array.from({ length: parts }, (_, index) =>
    photos.slice(Math.floor((index * photos.length) / parts), Math.floor(((index + 1) * photos.length) / parts)));
}

/** How an outside link of a space's keeper reads: "On Instagram", or the site's own name. */
export function keeperLinkLabel(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return host === 'instagram.com' ? 'On Instagram' : host;
  } catch {
    return url;
  }
}

export type TeaSpacesAnswer = {
  houses: { name: string; slug: string; spaces: string[] }[];
  spaces: PublicTeaSpace[];
};

/** One shown tea space, read again on every open: its owner can take it off at any moment. */
export function useTeaSpace(id: string | undefined) {
  return useQuery({
    queryKey: ['tea-space', id],
    queryFn: () => teaHousesApi.space(id ?? ''),
    enabled: teaHousesOpen() && Boolean(id),
    ...TEA_HOUSE_READ,
  });
}

/**
 * The sits held at one tea space that are on the Tea table, newest first, so
 * a space's page grows from use (Adrian, 2026-12-15). Read from
 * GET /api/tea-spaces/:id/sits (worker/src/teaTable.ts readSitsAtSpace).
 */
export function useSitsAtSpace(id: string | undefined) {
  return useQuery({
    queryKey: ['tea-space', id, 'sits'],
    queryFn: async (): Promise<{ sits: TeaTableRecap[] }> =>
      handleResponse(await fetchWithTimeout(`${API_URL}/api/tea-spaces/${encodeURIComponent(id ?? '')}/sits`, { cache: 'no-store' })),
    enabled: teaHousesOpen() && teaTableOpen() && Boolean(id),
    ...TEA_HOUSE_READ,
  });
}

/**
 * The sits one tea was poured at that are on the Tea table, newest first, for
 * the tea's own page ("From the table"). Read from GET /api/products/:id/sits
 * (worker/src/teaTable.ts readSitsWithTea).
 */
export function useSitsWithTea(productId: string | undefined) {
  return useQuery({
    queryKey: ['product-sits', productId],
    queryFn: async (): Promise<{ sits: TeaTableRecap[] }> =>
      handleResponse(await fetchWithTimeout(`${API_URL}/api/products/${encodeURIComponent(productId ?? '')}/sits`, { cache: 'no-store' })),
    enabled: teaTableOpen() && Boolean(productId),
    ...TEA_HOUSE_READ,
  });
}

/** The tea spaces page: shown houses with their spaces, then every shown tea space. */
/** `wanted` false holds the read until it is needed (site search reads it only once open). */
export function useTeaSpaces(wanted = true) {
  return useQuery({
    queryKey: ['tea-spaces'],
    queryFn: () => teaHousesApi.spaces(),
    enabled: wanted && teaHousesOpen(),
    ...TEA_HOUSE_READ,
  });
}

/**
 * A house page can stop qualifying (taken down, its words taken off, the house
 * made private), so no view shows a copy kept from before: read again on every
 * open and focus, and keep nothing once the view closes (A4 review, finding 13).
 */
export const TEA_HOUSE_READ = { ...REVOCABLE_QUERY, gcTime: 0 } as const;

/** The shown houses in Adrian's order, while the portfolio is open. */
export function useTeaHouseWork() {
  return useQuery({
    queryKey: TEA_HOUSES_WORK_KEY,
    queryFn: () => teaHousesApi.work(),
    enabled: teaHousesOpen(),
    ...TEA_HOUSE_READ,
  });
}
