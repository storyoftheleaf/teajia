/**
 * The photos Adrian puts on Wisdom pages himself, one per page id. They are kept in the
 * page-photo store the rest of the site uses (`api.storyContent`, one entry for all of
 * Wisdom), so the map, the cards and the plate read them in one small request.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { StoryContent } from '../read/storyEdit';

const STORE = 'wisdom-photos';
const KEY = ['wisdom-photos'];
const NONE: StoryContent = {};

export function useWisdomPhotos() {
  return useQuery<StoryContent>({ queryKey: KEY, queryFn: () => api.storyContent.get(STORE), staleTime: 5 * 60_000, retry: 1 });
}

/** The store's photos with one page's photo put in, or taken off when `url` is null. */
export function withPagePhoto(content: StoryContent, pageId: string, url: string | null): StoryContent {
  const { [pageId]: _was, ...others } = content.photos ?? {};
  return { ...content, photos: url ? { ...others, [pageId]: { url, crop: { scale: 1, x: 0.5, y: 0.5 } } } : others };
}

/** Puts a photo on a page, or takes it off, and shows it to everyone at once. */
export function useSaveWisdomPhoto(pageId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (photo: File | null) => {
      const url = photo ? await api.uploadImage(photo, { filename: photo.name }) : null;
      // Read again just before writing, so a photo saved from another window is kept.
      const next = withPagePhoto((await api.storyContent.get(STORE)) ?? NONE, pageId, url);
      const { review_digest } = await api.storyContent.saveDraft(STORE, next);
      await api.storyContent.publish(STORE, review_digest);
      return next;
    },
    onSuccess: next => client.setQueryData(KEY, next),
  });
}
