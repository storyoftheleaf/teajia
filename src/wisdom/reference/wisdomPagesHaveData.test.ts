import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The generated pages start empty until something loads them (wisdomData.ts).
 * Tea Types was built from them without loading them, so the live page said no
 * tea type existed (2026-12-23). The shared hook now waits for the data.
 */
describe('the Wisdom catalogue waits for its data', () => {
  it('the shared hook loads the generated pages and rebuilds when they arrive', () => {
    const hook = readFileSync(join(process.cwd(), 'src/wisdom/reference/client.ts'), 'utf8');
    expect(hook).toMatch(/const wisdomReady = useWisdomData\(\)/);
    expect(hook).toMatch(/productsQuery\.data, products, wisdomReady\]/);
  });

  it('no Wisdom page builds the generated catalogue for itself', () => {
    const dir = join(process.cwd(), 'src/pages/wisdom');
    const own = readdirSync(dir)
      .filter(name => /\.tsx?$/.test(name) && !/\.test\./.test(name))
      .filter(name => /buildGeneratedTeaReferenceCatalogue/.test(readFileSync(join(dir, name), 'utf8')));
    expect(own).toEqual([]);
  });
});
