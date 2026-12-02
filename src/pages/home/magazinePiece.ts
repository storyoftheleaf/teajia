import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { mediaUrl } from '../../lib/mediaUrl';

/**
 * The piece the home page's "From the magazine" plate shows: the newest story
 * published from Manage (the public /api/articles list, newest first, the same
 * list search reads), and Porcelain and Tea until there is one. Adrian,
 * 2026-12-02: the plate follows what is published by itself.
 */
export interface MagazinePiece {
  /** The story-content slug whose published portrait may replace the photograph; only the built-in piece has one. */
  slug: string | null;
  to: string;
  title: string;
  dek: string;
  /** The cover photograph, or null for the plate's own stand-in. */
  cover: string | null;
}

export const PORCELAIN_PIECE: MagazinePiece & { slug: string } = {
  slug: 'porcelain-and-tea',
  to: '/read/porcelain-and-tea',
  title: 'Porcelain and Tea',
  dek: 'When we repair objects, we are also repairing ourselves.',
  cover: null,
};

interface PublishedArticleRow {
  slug?: string | null;
  title?: string | null;
  subtitle?: string | null;
  status?: string | null;
  cover_image_url?: string | null;
  published_at?: string | null;
}

function rowsOf(data: unknown): PublishedArticleRow[] {
  if (Array.isArray(data)) return data as PublishedArticleRow[];
  const wrapped = (data as { articles?: unknown } | null)?.articles;
  return Array.isArray(wrapped) ? (wrapped as PublishedArticleRow[]) : [];
}

/** The newest published story in the rows, or Porcelain and Tea when there is none. */
export function pickMagazinePiece(data: unknown): MagazinePiece {
  const newest = rowsOf(data)
    .filter(row => row.status === 'published' && row.slug && row.title?.trim())
    .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''))[0];
  if (!newest) return PORCELAIN_PIECE;
  return {
    slug: null,
    to: `/article/${encodeURIComponent(newest.slug as string)}`,
    title: (newest.title as string).trim(),
    dek: newest.subtitle?.trim() ?? '',
    cover: mediaUrl(newest.cover_image_url) ?? null,
  };
}

/** The plate's piece, read once; a failed or slow read leaves Porcelain and Tea in place. */
export function useMagazinePiece(): MagazinePiece {
  const { data } = useQuery({
    queryKey: ['articles', 'published', 'home'],
    queryFn: () => api.articles.listPublished(5, 0),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  return pickMagazinePiece(data);
}
