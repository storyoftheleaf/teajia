import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HostTablePage from './HostTablePage';
import HostedTablePage from './HostedTablePage';
import { shareLine } from '../components/tasting/TastingShareStep';

// The switch is on by default now; this check holds it shut to see the closed door.
vi.mock('../lib/fewHosts', async importOriginal => {
  const actual = await importOriginal<typeof import('../lib/fewHosts')>();
  return { ...actual, fewHostsOpen: () => false };
});

// The public landing page explains an interruption. A private table must
// still be indistinguishable from a missing one, even with an id in the URL.
describe('closed doors stay quiet, never blank', () => {
  it('explains an interruption at the public hosting link and offers a way back', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/account/host']}><HostTablePage /></MemoryRouter>,
    );
    expect(html).toContain('New tables are temporarily unavailable.');
    expect(html).toContain('>Back<');
    expect(html).not.toContain('Page not found');
    expect(html).not.toMatch(/<form|<input|Sign in or create an account/);
  });

  it('keeps a private table hidden while FEW_HOSTS is closed', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/account/host/private-table']}>
        <Routes><Route path="/account/host/:id" element={<HostedTablePage />} /></Routes>
      </MemoryRouter>,
    );
    expect(html).toContain('Page not found');
    expect(html).not.toContain('New tables are temporarily unavailable.');
    expect(html).not.toContain('private-table');
  });
});

// A10-2: the line after a share says what the worker recorded.
describe('the tasting share line', () => {
  it('names the Tea Table only when the worker put it there', () => {
    expect(shareLine(true, true)).toBe('On your page and the Tea Table.');
    expect(shareLine(true, false)).toBe('On your page. The Tea Table could not take it just now.');
    expect(shareLine(false, false)).toBe('On your page.');
  });
});
