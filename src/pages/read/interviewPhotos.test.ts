import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The photographs in Porcelain and Tea are Yan Jinwen's own, lent for his
 * interview (Adrian, 2026-12-30: "these are his own photos usable for the
 * interview"). They show in the interview and on the cards that open it, and
 * dress no other page.
 */
const OPENS_THE_INTERVIEW = ['src/pages/read/ReadIndex.tsx', 'src/pages/start/startWays.ts'];
const PHOTO = /\/read\/porcelain-and-tea\/[\w-]+\.(?:jpe?g|webp|png)/g;

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const path = join(dir, entry.name);
  if (entry.isDirectory()) return files(path);
  return /\.(tsx?|css)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [path] : [];
});

describe("Yan Jinwen's photographs", () => {
  it('stay with his interview', () => {
    const uses = files('src').flatMap(path => [...readFileSync(path, 'utf8').matchAll(PHOTO)].map(match => ({ path, photo: match[0] })));
    expect(uses.filter(use => !OPENS_THE_INTERVIEW.includes(use.path))).toEqual([]);
    // Those two files show only the mended bowl, on the card that opens the interview.
    expect(new Set(uses.map(use => use.photo))).toEqual(new Set(['/read/porcelain-and-tea/gold-mended-bowl.jpg']));
  });

  // An unpublished piece's files answer 404 to a visitor (functions/readAssetDelivery.ts),
  // so its photographs look right to the owner and broken to everyone else.
  it('and no other page borrows a photograph from the essay, whose files are held back until it is published', () => {
    const borrowed = files('src').filter(path => !path.startsWith('src/pages/read/') && /\/read\/essay\/[\w-]+\.(?:jpe?g|webp|png)/.test(readFileSync(path, 'utf8')));
    expect(borrowed).toEqual([]);
  });
});
