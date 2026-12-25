import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import RegionPage from './RegionPage';

// These tests read the record's own page, which a place shows until its written page exists.
// Jinzhai has a written page, so it is taken out here: it is the one place whose official
// county elevation is on the record.
vi.mock('../../wisdom/reference/generatedPages', async importOriginal => {
  const real = await importOriginal<typeof import('../../wisdom/reference/generatedPages')>();
  const pages = real.GENERATED_TEA_REFERENCE_PAGES.filter(page => page.id !== 'jinzhai-county-lu-an');
  return { ...real, GENERATED_TEA_REFERENCE_PAGES: pages, GENERATED_TEA_REFERENCE_REGISTRY: { ...real.GENERATED_TEA_REFERENCE_REGISTRY, pages } };
});

function render(path: string): string {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <HelmetProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/wisdom/region/:id" element={<RegionPage />} />
          </Routes>
        </MemoryRouter>
      </HelmetProvider>
    </QueryClientProvider>,
  );
}

describe('RegionPage origin semantics', () => {
  it('presents official Jinzhai county geography without claiming a tea-growing elevation', () => {
    const html = render('/wisdom/region/jinzhai-county-lu-an');

    expect(html).toContain('County elevation');
    expect(html).toContain('59.5-1729.1m');
    expect(html).toContain('full county range');
    expect(html).toContain('Jinzhai County People’s Government');
    expect(html).not.toContain('400-900m');
    expect(html).not.toContain('Tea-growing elevation');
    expect(html).not.toContain('Elevation and climate have not been added yet');
    expect(html).toContain('"name":"County elevation"');
  });

  it('keeps the map provider invisible behind the View map action', () => {
    const html = render('/wisdom/region/jinzhai-county-lu-an');

    expect(html).toContain('View map');
    expect(html).not.toContain('Apple Maps');
    expect(html).not.toContain('Google Maps');
  });

  it('omits the plants section when no cultivar is linked to the place', () => {
    const html = render('/wisdom/region/jinzhai-county-lu-an');

    expect(html).not.toContain('Plants from here');
    expect(html).not.toContain('Plants recorded within');
    expect(html).not.toContain('No cultivar record links');
  });
});
