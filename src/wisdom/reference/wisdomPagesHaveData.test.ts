import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

/**
 * The generated pages start empty until something loads them (wisdomData.ts).
 * Tea Types was built from them without loading them, so the live page said no
 * tea type existed (2026-12-23). The shared hook now waits for the data.
 */
/** The suite's setup loads the data for every test; a fresh module graph starts without it, as a browser does. */
async function freshHook() {
  vi.resetModules();
  const { useTeaReferenceCatalogue } = await import('./client');
  const { loadWisdomData } = await import('./wisdomData');
  return { useTeaReferenceCatalogue, loadWisdomData };
}

function read(useTeaReferenceCatalogue: Awaited<ReturnType<typeof freshHook>>['useTeaReferenceCatalogue']) {
  const client = new QueryClient();
  client.setQueryData(['products', 'public'], []);
  let seen: ReturnType<typeof useTeaReferenceCatalogue> | undefined;
  const Probe = () => { seen = useTeaReferenceCatalogue(); return null; };
  renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(Probe)));
  return seen!;
}

describe('the Wisdom catalogue waits for its data', () => {
  it('is still loading, never empty, until the generated pages arrive', async () => {
    const { useTeaReferenceCatalogue, loadWisdomData } = await freshHook();
    const before = read(useTeaReferenceCatalogue);
    expect(before.catalogue).toBeNull();
    expect(before.isLoading).toBe(true);

    await loadWisdomData();

    const after = read(useTeaReferenceCatalogue);
    expect(after.isLoading).toBe(false);
    expect(after.catalogue?.pages.length).toBeGreaterThan(0);
  });
});
