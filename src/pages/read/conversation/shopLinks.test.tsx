/**
 * A story leads to the shop for what it names (Adrian, 2026-12-02): the
 * links sit under the credit, and a piece without any carries none.
 */
import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import ConversationArticle from './ConversationArticle';
import { porcelainAndTea } from './pieces/porcelainAndTea';

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(<HelmetProvider><MemoryRouter>{node}</MemoryRouter></HelmetProvider>);

const shopNav = (html: string) => html.match(/<nav[^>]*aria-label="In the shop"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? null;

describe('the shop under a story', () => {
  it('Porcelain and Tea leads to the teaware in the shop', () => {
    const nav = shopNav(render(<ConversationArticle spec={porcelainAndTea} />));
    expect(nav).not.toBeNull();
    expect(nav).toContain('href="/shop?tab=teaware"');
    expect(nav).toContain('Old tea ware in the shop');
  });

  it('a story that names nothing in the shop shows no shop links', () => {
    const html = render(<ConversationArticle spec={{ ...porcelainAndTea, shop: undefined }} />);
    expect(shopNav(html)).toBeNull();
  });
});
