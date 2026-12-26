import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./AdminApp.tsx', import.meta.url), 'utf8');

describe('legacy admin redirects keep the incoming query', () => {
  it('every <Navigate> in AdminApp carries location.search through carryQuery', () => {
    const tags = source.match(/<Navigate\b[^>]*?\/>/g) ?? [];
    expect(tags.length).toBeGreaterThan(10);
    // An old Curate address is translated once, on arrival (`curatePaths.test.ts`).
    expect(source).toContain('useState(() => stockPathFromCurate(location.search))');
    for (const tag of tags) {
      if (tag === '<Navigate to={arrival} replace />') continue;
      // An old Sent or Collections address is translated word by word, not appended to (`sentPaths.test.ts`).
      expect(tag, tag).toMatch(/(?:carryQuery\([^)]*|salesPathFrom(?:Sent|Collections)\()location\.search\)/);
    }
  });
  it('seeds the Stock search from ?search=', () => {
    expect(source).toContain("get('search')");
    expect(source).toContain('setInventorySearchQuery(seeded)');
  });
});
