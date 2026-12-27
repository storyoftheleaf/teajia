import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./AdminApp.tsx', import.meta.url), 'utf8');

describe('legacy admin redirects keep the incoming query', () => {
  it('every <Navigate> in AdminApp carries location.search through carryQuery', () => {
    const tags = source.match(/<Navigate\b[^>]*?\/>/g) ?? [];
    expect(tags.length).toBeGreaterThan(10);
    for (const tag of tags) {
      // An old Curate, Sent, Collections or samples address is translated word by word, not appended to (`curatePaths.test.ts`, `sentPaths.test.ts`).
      expect(tag, tag).toMatch(/(?:carryQuery\([^)]*|salesPathFrom(?:Sent|Collections)\(|sampleBatchesFrom\(|stockPathFromCurate(?:V2)?\()location\.search\)/);
    }
  });
  it('seeds the Stock search from ?search=', () => {
    expect(source).toContain("get('search')");
    expect(source).toContain('setInventorySearchQuery(seeded)');
  });
});
