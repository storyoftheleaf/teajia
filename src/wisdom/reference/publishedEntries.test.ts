// @vitest-environment node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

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

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
/** "thirty-six", "Seventeen" or "36" as a number; anything else is null. */
function numberWord(word: string): number | null {
  const lower = word.toLowerCase();
  if (/^\d+$/.test(lower)) return Number(lower);
  if (ONES.includes(lower)) return ONES.indexOf(lower);
  const [tens, ones] = lower.split('-');
  if (!(tens in TENS)) return null;
  if (!ones) return TENS[tens];
  return ONES.includes(ones) && ONES.indexOf(ones) < 10 ? TENS[tens] + ONES.indexOf(ones) : null;
}

const WORD = String.raw`(\d+|[A-Za-z]+(?:-[a-z]+)?)`;
const AGE_PHRASES = [
  new RegExp(String.raw`\b${WORD} years (?:have passed|old|since|to rest|in storage)`, 'gi'),
  new RegExp(String.raw`\b(?:has had|have had|gives it|had) ${WORD} (?:real )?years`, 'gi'),
  new RegExp(String.raw`\bAt ${WORD} years`, 'g'),
];

describe('published tea entries', () => {
  it('none drops off the shop, and the generated files match the entries', () => {
    // build-pages refuses an approved entry whose claim was cut or revised.
    expect(() => execFileSync('node', ['scripts/tea-reference-markdown/build-pages.mjs', '--check'], { cwd: ROOT, stdio: 'pipe' })).not.toThrow();
  });

  it('says each age as it is this year', () => {
    // Ages are written into the words at compose time; on 1 January they go a year stale.
    // When this fails, recompose (or edit the age in) the named entries.
    const thisYear = new Date().getUTCFullYear();
    const stale = approved.flatMap(({ file }) => {
      if (!/^\d{4}$/.test(String(file.record.year ?? ''))) return [];
      const age = thisYear - Number(file.record.year);
      const text = file.entry.paragraphs.map(paragraph => plain(paragraph.text)).join(' ');
      return AGE_PHRASES.flatMap(pattern => [...text.matchAll(pattern)].flatMap(match => {
        const said = numberWord(match[1]);
        const about = /about\s*$/i.test(text.slice(Math.max(0, match.index! - 8), match.index));
        // A tree's age or a general span is far from the lot's age; a stale one is a year or three short.
        return said !== null && !about && age - said >= 1 && age - said <= 3 ? [`${file.record.name}: "${match[0]}", now ${age}`] : [];
      }));
    });
    expect(stale).toEqual([]);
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

describe('numberWord', () => {
  it('reads ages written in words or digits', () => {
    expect(numberWord('thirty-six')).toBe(36);
    expect(numberWord('Seventeen')).toBe(17);
    expect(numberWord('106')).toBe(106);
    expect(numberWord('real')).toBeNull();
  });
});
