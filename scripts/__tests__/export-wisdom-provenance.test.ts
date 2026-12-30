import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';

const projectRoot = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(projectRoot, path), 'utf8');
const temporaryRoots: string[] = [];

function runExport() {
  const outDir = mkdtempSync(join(tmpdir(), 'teajia-wisdom-export-test-'));
  temporaryRoots.push(outDir);
  const result = spawnSync(process.execPath, [resolve(projectRoot, 'scripts/export-wisdom-dataset.mjs'), '2026-08-09'], {
    cwd: projectRoot,
    env: { ...process.env, WISDOM_EXPORT_ROOT: outDir },
    encoding: 'utf8',
  });
  expect(result.status, result.stderr).toBe(0);
  return outDir;
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

// Adrian, 2026-12-30: "I don't want this whole thing to be an open dataset,
// it's just inviting people to rip off everything I've done."
describe('the tea research is read on its pages, never handed out as data', () => {
  it('serves nothing from public/wisdom but the site map', () => {
    expect(readdirSync(resolve(projectRoot, 'public/wisdom'))).toEqual(['sitemap.xml']);
  });

  it('sends the old data addresses to the pages, ahead of the catch-all', () => {
    const rules = read('_redirects').split('\n').filter(line => line.startsWith('/'));
    expect(rules).toContain('/wisdom/tea-wisdom.json /wisdom 301');
    expect(rules).toContain('/wisdom/region/:id.json /wisdom/region/:id 301');
    expect(rules.at(-1)).toBe('/* /index.html 200');
  });

  it('offers no data files and no free license to machines', () => {
    expect(read('public/llms.txt')).not.toMatch(/CC BY|creative commons|open data|dataset|\/wisdom\/\S*\.(json|csv)/i);
  });
});

describe('the Wisdom export', () => {
  it('writes the site map and the records the connector reads, and nothing else', () => {
    expect(readdirSync(runExport()).sort()).toEqual(['sitemap.xml', 'wisdomRecords.json']);
  });

  it('matches the committed records', () => {
    expect(readFileSync(join(runExport(), 'wisdomRecords.json'), 'utf8'), 'run node scripts/export-wisdom-dataset.mjs')
      .toBe(read('worker/src/wisdomRecords.json'));
  });

  it('never carries internal research or verification state', () => {
    expect(read('worker/src/wisdomRecords.json')).not.toMatch(/privateEvidenceRef|"trust"|verifiedByUserId|contentHash/);
  });
});
