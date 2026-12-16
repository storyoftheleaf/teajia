import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AlcoveTableSection } from './AlcoveTableSection';

describe('product writing reverse links', () => {
  it('links authoritative public xref articles to the live article reader', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AlcoveTableSection
          events={[]}
          tastingCount={0}
          relatedArticles={[{ id: 'article-1', slug: 'rou-gui-field-note', title: 'Rou Gui field note' }]}
        />
      </MemoryRouter>,
    );
    expect(html).toContain('Rou Gui field note');
    expect(html).toContain('href="/article/rou-gui-field-note"');
  });

  it('opens a finished sit\'s recap when one is published, and the table\'s own page otherwise', () => {
    const event = { id: 'e1', slug: 'autumn-sit', title: 'Autumn sit', event_date: '2026-11-20', status: 'active' };
    const html = (recap_published: number) => renderToStaticMarkup(
      <MemoryRouter>
        <AlcoveTableSection events={[{ ...event, recap_published }]} tastingCount={0} relatedArticles={[]} />
      </MemoryRouter>,
    );
    expect(html(1)).toContain('href="/event/autumn-sit/recap"');
    expect(html(0)).toContain('href="/event/autumn-sit"');
    expect(html(0)).not.toContain('/recap');
  });

  it('shows a sit on the Tea table once: as its piece, not also as a row', () => {
    const sit = { kind: 'recap' as const, id: 'e1', at: '2026-11-21 10:00:00', slug: 'autumn-sit', title: 'Autumn sit',
      session_date: '2026-11-20', host: 'Teajia', writing: '', teas: [], tea_type: null };
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AlcoveTableSection
          events={[{ id: 'e1', slug: 'autumn-sit', title: 'Autumn sit', event_date: '2026-11-20', status: 'active' },
            { id: 'e2', slug: 'spring-sit', title: 'Spring sit', event_date: '2026-04-02', status: 'active' }]}
          sits={[sit]} tastingCount={0} relatedArticles={[]}
        />
      </MemoryRouter>,
    );
    expect(html).toContain('data-testid="tea-sits"');
    expect(html).toContain('Spring sit');
    // The row for the sit shown as a piece is gone (the piece itself loads lazily).
    expect(html.match(/alcove-row-btn/g)).toHaveLength(1);
  });
});
