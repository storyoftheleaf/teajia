import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { PublicSitRecap } from '../../lib/publicSitRecap';
import type { TeaTableRecap } from '../../lib/teaTableContract';
import { SitPiece } from './TablePieces';

// A sit on the Tea table names the people who poured, each opening their page
// when it is published, and the tea space it was held in when that is shown.
const item = {
  kind: 'recap', id: 'r1', at: '2026-12-09', slug: 'autumn-sit', title: 'Autumn sit', session_date: '2026-12-09',
  writing: '', host: 'The Shop', teas: [], galleryPhoto: null,
} as unknown as TeaTableRecap;

const recap = (more: Partial<PublicSitRecap>): PublicSitRecap => ({
  slug: 'autumn-sit', title: 'Autumn sit', event_date: '2026-12-09', people: [], note: null, galleryPhoto: null,
  teas: [], table: [], guestBook: [], ...more,
});

function piece(answer: PublicSitRecap | null, sit: TeaTableRecap = item) {
  const client = new QueryClient();
  client.setQueryData(['public-sit-recap', 'autumn-sit'], answer);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}><MemoryRouter><SitPiece item={sit} /></MemoryRouter></QueryClientProvider>,
  );
}

describe('a sit on the Tea table', () => {
  it('uses the day at the table across midnight and preserves the stored day on older cards', () => {
    const earlier = { ...item, session_date: '2026-11-20T18:00:00Z' };
    expect(piece(null, earlier)).toContain('20 November');
    expect(piece(null, { ...earlier, session_day: '2026-11-21' })).toContain('21 November');
  });
  it('links the host and a published pourer, leaves an unpublished one as words, and opens the space', () => {
    const html = piece(recap({
      people: [{ slug: 'lin', name: 'Lin', role: 'lead_host' }],
      poured_with: [{ name: 'Mei Lin', slug: 'mei-lin' }, { name: 'Jun', slug: null }],
      space: { id: 'garden', name: 'The garden room' },
    }));
    expect(html).toContain('href="/people/lin"');
    expect(html).toContain('href="/people/mei-lin"');
    expect(html).toContain('Jun');
    expect(html).not.toContain('/people/null');
    expect(html).toContain('href="/tea-houses/space/garden"');
    expect(html).toContain('The garden room');
    // The shop's name is not a person: it is not shown beside the people the recap names.
    expect(html).not.toContain('The Shop');
  });

  it('keeps the shop’s name as plain words when the recap names nobody, and no place when none is shown', () => {
    const html = piece(recap({}));
    expect(html).toContain('Poured by <span>The Shop</span>');
    expect(html).not.toContain('href="/people/');
    expect(html).not.toContain('/tea-houses/space/');
  });
});
