import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import './wisdomDataEager';
import { GENERATED_CLAIMS, GENERATED_TEA_REFERENCE_PAGES } from './wisdomData';
import { PAGE_LEADS, leadKey, splitLead } from './pageLeads';

const plain = (text: string) => text.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
const textOf = (pageId: string) => plain(GENERATED_CLAIMS.filter(claim => claim.pageId === pageId).map(claim => claim.text).join(' '));
const teasers = new Map(['yancha', 'dancong', 'baicha', 'minnan', 'taiwan'].flatMap(name => {
  const file = JSON.parse(readFileSync(`data/tea-wisdom-source/${name}-stories.json`, 'utf8'));
  return [...file.common, ...(file.rarer ?? [])].flatMap(entry => (entry.plant ? [[entry.plant, entry.teaser] as const] : []));
}));

describe('what a Wisdom page opens on', () => {
  it('names a section the page has, and says only words the page says', () => {
    const wrong = Object.entries(PAGE_LEADS).flatMap(([pageId, { lead, line, facts = [] }]) => {
      const keys = GENERATED_CLAIMS.filter(claim => claim.pageId === pageId).map(claim => claim.sectionKey);
      const text = textOf(pageId);
      return [
        !GENERATED_TEA_REFERENCE_PAGES.some(page => page.id === pageId) && `${pageId} is not a page`,
        lead && !keys.includes(lead) && `${pageId} has no section ${lead}`,
        line && line !== teasers.get(pageId) && !text.includes(plain(line).replace(/\.$/, '')) && `${pageId} does not say: ${line}`,
        ...facts.map(([label, words]) => !text.includes(plain(words)) && `${pageId}, ${label}: ${words}`),
      ].filter(Boolean);
    });
    expect(wrong).toEqual([]);
  });

  it('opens on the chosen story, else a legend, else a history, else the first section', () => {
    expect(leadKey('yancha', ['definition', 'history', 'history-history'])).toBe('history-history');
    expect(leadKey('x', ['definition', 'history', 'legend', 'roast-why'])).toBe('legend');
    expect(leadKey('x', ['definition', 'river-history'])).toBe('river-history');
    expect(leadKey('x', ['definition', 'making'])).toBe('definition');
  });

  it('puts the other stories before the rest and keeps every section once', () => {
    const facts = ['definition', 'making', 'history', 'smoke-history'].map(key => ({ id: `x:${key}` }));
    const { lead, rest } = splitLead('x', facts);
    expect(lead?.id).toBe('x:history');
    expect(rest.map(fact => fact.id)).toEqual(['x:smoke-history', 'x:definition', 'x:making']);
  });
});
