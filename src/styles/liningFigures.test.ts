import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// GUARD: every number on the site sits on one baseline (lining figures).
//
// Adrian, 2026-10-08 and again 2026-12-15: old-style figures (Cormorant's and
// Lora's default, where 3, 4, 5, 7 and 9 drop below the line) are banned as a
// number font. body sets `font-variant-numeric: lining-nums` and
// `font-feature-settings: 'lnum' 1` in tailwind.css, and every element
// inherits it, except two ways it is lost:
//
//   1. Asking for old-style figures (`oldstyle-nums`, `'onum'`).
//   2. The `font:` shorthand. It resets font-variant-numeric and
//      font-feature-settings to normal, so a year set with
//      `font: 15px/1.4 var(--font-body)` drops back to old-style figures
//      (the tea page's 1990 did, until 2026-12-15). Write font-size,
//      line-height and font-family on their own. `font: inherit` is fine.

const SRC = fileURLToPath(new URL('../', import.meta.url));
const ROOT = resolve(SRC, '..');

const files: { rel: string; text: string }[] = [];
(function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) { walk(abs); continue; }
    if (!/\.(tsx?|css)$/.test(name) || name.endsWith('.d.ts')) continue;
    const rel = relative(ROOT, abs).split('\\').join('/');
    if (/\.(test|spec)\.(ts|tsx)$/.test(rel)) continue;
    files.push({ rel, text: readFileSync(abs, 'utf8') });
  }
})(SRC);

const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('lining figures only', () => {
  it('nothing asks for old-style figures', () => {
    const hits = files.flatMap(f => (/oldstyle-nums|['"]onum['"]/.test(stripComments(f.text)) ? [f.rel] : []));
    expect(hits).toEqual([]);
  });

  it('no stylesheet uses the font shorthand, which drops lining figures', () => {
    const hits = files
      .filter(f => f.rel.endsWith('.css'))
      .flatMap(f => [...stripComments(f.text).matchAll(/(?<![-\w])font:\s*([^;}]+)/g)]
        .filter(m => m[1].trim() !== 'inherit')
        .map(m => `${f.rel}: font: ${m[1].trim()}`));
    expect(hits).toEqual([]);
  });
});
