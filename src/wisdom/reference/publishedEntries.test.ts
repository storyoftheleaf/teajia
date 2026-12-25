// @vitest-environment node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ageProblems, withAges } from '../../../shared/teaAge';

// Guards from the final review of every shop tea's writing (2026-12-16,
// /mnt/project-files/tea-notes/final-review.md, "Schema risks"). The compose
// checks run once, when an entry is written; these run on what is published.
const ROOT = path.resolve(__dirname, '../../..');
const ENTRIES = path.join(ROOT, 'data/tea-reference/entries');

interface EntryFile {
  status: string;
  record: { id: string; name: string; year: number | string | null };
  entry: { paragraphs: { text: string }[]; notice?: { text: string } };
}

const approved: { name: string; file: EntryFile }[] = fs.readdirSync(ENTRIES)
  .filter(name => name.endsWith('.json'))
  .map(name => ({ name, file: JSON.parse(fs.readFileSync(path.join(ENTRIES, name), 'utf8')) as EntryFile }))
  .filter(({ file }) => file.status === 'approved');

const plain = (text: string) => text.replace(/\[([^\]]+)\]\([a-z0-9-]+:[a-z0-9-]+\)/g, '$1');
const wholeText = (file: EntryFile) => [...file.entry.paragraphs.map(paragraph => paragraph.text), file.entry.notice?.text ?? ''].map(plain).join(' ');

describe('published tea entries', () => {
  it('none drops off the shop, and the generated files match the entries', () => {
    // build-pages refuses an approved entry whose claim was cut or revised.
    expect(() => execFileSync('node', ['scripts/tea-reference-markdown/build-pages.mjs', '--check'], { cwd: ROOT, stdio: 'pipe' })).not.toThrow();
  });

  it('leaves each tea’s age to be worked out when the page is shown', () => {
    // An age typed as a number goes stale on 1 January; shared/teaAge.ts writes the marked ones.
    const found = approved.flatMap(({ file }) => file.entry.paragraphs.flatMap(paragraph => (
      ageProblems(paragraph.text, file.record.year).map(problem => `${file.record.name}: ${problem}`))));
    expect(found).toEqual([]);
  });

  it('reads as whole sentences this year, next January and ten years on', () => {
    for (const year of [2026, 2027, 2036]) {
      const found = approved.filter(({ file }) => /[{}]|(?<!-)\bone years\b|\bzero\b/.test(withAges(wholeText(file), year))).map(({ file }) => file.record.name);
      expect(found).toEqual([]);
    }
  });

  it('carries no dash, hedge, price, label reading or superlative', () => {
    const rules: [string, RegExp][] = [
      ['dash', /[—–]/],
      ['hedge', /(seller|grower|vendor)['’]s word|the (seller|grower|vendor) (says|tells|claims)|reportedly|allegedly/i],
      ['price', /US\$|\$\s?\d|\b\d+\s?(yuan|NT|RMB|USD|AUD)\b|\bcosts? \d/i],
      ['label reading', /\b(handwritten label|the label reads)\b/i],
      ['superlative', /\b(prized|prizes|finest|world-class)\b/i],
    ];
    const found = approved.flatMap(({ file }) => rules.flatMap(([rule, pattern]) => {
      const match = pattern.exec(wholeText(file));
      return match ? [`${file.record.name}: ${rule} "${match[0]}"`] : [];
    }));
    expect(found).toEqual([]);
  });
});
