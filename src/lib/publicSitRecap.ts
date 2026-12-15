import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicSessionTea, SessionGuestItem, SessionPerson, SessionPhotograph, SessionSignature } from '../../shared/sessionTea';
import { API_URL, authedFetch, fetchWithTimeout } from './api';
import { REVOCABLE_QUERY } from './revocableQuery';
import { useAppStore } from './store';

export type PublicRecapTea = PublicSessionTea & { items: SessionGuestItem[] };

export type PublicSitRecap = {
  slug: string;
  title: string;
  event_date: string;
  people: SessionPerson[];
  /**
   * "Poured with": the sit's public co-hosts and guest hosts, by the name the
   * host credited. `slug` is set only when that person's page is published.
   * Absent on an older answer, and on a casual sit.
   */
  poured_with?: { name: string; slug: string | null }[];
  note: { text: string; by: SessionSignature | null } | null;
  galleryPhoto: string | null;
  teas: PublicRecapTea[];
  table: SessionPhotograph[];
  guestBook: { text: string; by: SessionSignature }[];
};

/** A photograph path from the worker is relative to the API. */
export function sessionPhotoSrc(src: string): string {
  return src.startsWith('/api/') ? API_URL + src : src;
}

export function usePublicSitRecap(slug: string) {
  return useQuery({
    queryKey: ['public-sit-recap', slug],
    enabled: Boolean(slug),
    queryFn: async ({ signal }): Promise<PublicSitRecap | null> => {
      const response = await fetchWithTimeout(`${API_URL}/api/public/sit-recaps/${encodeURIComponent(slug)}`, {
        signal, cache: 'no-store', reportIncident: false,
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Could not open this recap.');
      return (await response.json()).recap as PublicSitRecap;
    },
    // A recap can be taken down or hidden.
    ...REVOCABLE_QUERY,
    retry: false,
  });
}

/** What a guest may name on a photograph of a sit they were at (worker/src/sitTablePhotos.ts). */
export type SitTagOptions = {
  teas: { id: string; name: string }[];
  space: { id: string; name: string } | null;
  people: { id: string; name: string }[];
};
export type SitTag = { kind: 'tea' | 'space' | 'person'; ref: string };

export type RecapSeat = {
  seated: boolean;
  tags?: SitTagOptions;
  teas?: { id: string; name: string }[];
  own?: { note: string; status: string; tea_id: string | null; public_recap: number } | null;
};

const seatPath = (slug: string) => `${API_URL}/api/me/sit-recaps/${encodeURIComponent(slug)}/guest-book`;

/** Whether the signed-in visitor sat at this table (the existing seat check), and their entry. */
export function useRecapSeat(slug: string) {
  const userId = useAppStore(state => state.activeUserId);
  return useQuery({
    queryKey: ['recap-seat', slug, userId],
    enabled: Boolean(slug && userId),
    queryFn: () => authedFetch(seatPath(slug), { cache: 'no-store', background: true, reportIncident: false }) as Promise<RecapSeat>,
    retry: false,
  });
}

export function useSendRecapNote(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { note: string; teaId: string | null; publicRecap: boolean }) =>
      authedFetch(seatPath(slug), { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['recap-seat', slug] }),
  });
}

/**
 * Put photographs on a sit you were at, each with the same words and tags.
 * They show at once (Adrian, 2026-12-15); the recap is read again after.
 */
export function useAddSitPhotos(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { photos: Blob[]; words: string; tags: SitTag[] }) => {
      for (const photo of input.photos) {
        const body = new FormData();
        body.append('image', photo, 'sit-photo.jpg');
        body.append('photo_id', crypto.randomUUID());
        if (input.words) body.append('words', input.words);
        body.append('tags', JSON.stringify(input.tags));
        await authedFetch(`${API_URL}/api/me/sit-recaps/${encodeURIComponent(slug)}/photos`,
          { method: 'POST', body, cache: 'no-store', retryTimeouts: true });
      }
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['public-sit-recap', slug] });
      void client.invalidateQueries({ queryKey: ['tea-table'] });
    },
  });
}
