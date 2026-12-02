import { describe, expect, it } from 'vitest';
import { PORCELAIN_PIECE, pickMagazinePiece } from './magazinePiece';

const row = (slug: string, published_at: string, extra: Record<string, unknown> = {}) => ({
  slug, title: `Story ${slug}`, subtitle: `About ${slug}.`, status: 'published', cover_image_url: null, published_at, ...extra,
});

describe('the home page magazine plate', () => {
  it('stays on Porcelain and Tea while nothing is published, or the read failed', () => {
    expect(pickMagazinePiece(undefined)).toBe(PORCELAIN_PIECE);
    expect(pickMagazinePiece([])).toBe(PORCELAIN_PIECE);
    expect(pickMagazinePiece({ error: 'down' })).toBe(PORCELAIN_PIECE);
  });

  it('takes the newest published story, whatever order the rows come in', () => {
    const piece = pickMagazinePiece([row('older', '2026-10-01T00:00:00Z'), row('newest', '2026-11-30T00:00:00Z'), row('middle', '2026-11-01T00:00:00Z')]);
    expect(piece).toEqual({ slug: null, to: '/article/newest', title: 'Story newest', dek: 'About newest.', cover: null });
  });

  it('passes over a draft or a story with no title', () => {
    const piece = pickMagazinePiece([
      row('draft', '2026-12-01T00:00:00Z', { status: 'draft' }),
      row('untitled', '2026-11-30T00:00:00Z', { title: '  ' }),
      row('kept', '2026-11-01T00:00:00Z', { cover_image_url: 'https://example.test/cover.webp' }),
    ]);
    expect(piece.to).toBe('/article/kept');
    expect(piece.cover).toBe('https://example.test/cover.webp');
  });

  it('reads the wrapped shape too', () => {
    expect(pickMagazinePiece({ articles: [row('wrapped', '2026-11-30T00:00:00Z')] }).to).toBe('/article/wrapped');
  });
});
