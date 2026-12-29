import React from 'react';
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import YixingPotsPage from './YixingPotsPage';

const page = (path: string) => renderToStaticMarkup(
  <HelmetProvider><MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/wisdom/yixing-pots" element={<YixingPotsPage />} />
    <Route path="/wisdom/yixing-pots/:id" element={<YixingPotsPage />} />
  </Routes></MemoryRouter></HelmetProvider>,
);
const headings = (html: string) => [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map(match => match[1].replace(/<[^>]*>/g, ''));

it('opens every story in the list, with what to look for before the telling', () => {
  const links = [...page('/wisdom/yixing-pots').matchAll(/href="(\/wisdom\/yixing-pots\/[^"]+)"/g)].map(match => match[1]);
  expect(links.length).toBeGreaterThan(1);
  for (const link of links) {
    expect(headings(page(link)).slice(0, 4), link).toEqual(['What to look for', 'The story', 'How we know', 'Sources']);
  }
});

it('says so when a story is not there, with the way back', () => {
  const html = page('/wisdom/yixing-pots/nothing-here');
  expect(html).toContain('Not found');
  expect(html).toContain('href="/wisdom/yixing-pots"');
});
