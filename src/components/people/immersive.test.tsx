import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Cover } from './immersive';

const render = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>);

describe('a cover that opens a photograph', () => {
  it('opens the file in a new tab, never through the router', () => {
    // Handed to the router, a same-site file address is a page that does not
    // exist: tapping a person's portrait landed on "Page not found".
    const html = render(<Cover to="https://www.teajia.com/read/porcelain-and-tea/portrait.jpg" external image="/p.jpg" height={420}>Yan Jinwen</Cover>);
    expect(html).toContain('href="https://www.teajia.com/read/porcelain-and-tea/portrait.jpg"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('stays a page link everywhere else', () => {
    const html = render(<Cover to="/people/yan-jinwen" image="/p.jpg" height={128}>Yan Jinwen</Cover>);
    expect(html).toContain('href="/people/yan-jinwen"');
    expect(html).not.toContain('target="_blank"');
  });
});
