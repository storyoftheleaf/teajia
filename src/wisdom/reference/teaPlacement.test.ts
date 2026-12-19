import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GENERATED_TEA_REFERENCE_PAGES } from './generatedPages';
import { GENERATED_CLAIMS } from './generatedClaims';
import { listingFacts } from './listingFacts';
import { kitPagesFor } from './teaMatching';
import { namePagesFor, teaPlacement, typesOfClass, gradeChoices } from './teaPlacement';

const pages = GENERATED_TEA_REFERENCE_PAGES;
const kitIds = new Set<string>(pages.filter(page => page.kind === 'tea_family' || page.kind === 'tea_type').map(page => page.id));

describe('where a tea sits (Adrian, 2026-11-30)', () => {
  it('keeps Ya Bao out of white tea, whatever shelf it is on', () => {
    expect(teaPlacement(['Ya Bao Cake', '芽苞'], 'White').ownClass?.id).toBe('ya-bao');
    expect(teaPlacement(['Yaobao', '芽苞'], 'White').ownClass?.id).toBe('ya-bao');
    const facts = listingFacts({ type: 'White', form: 'Cake', name: 'Ya Bao Cake', originRegion: 'Yunnan' });
    expect(facts.type).toBeUndefined();
    expect(facts.ownClass).toBe('ya-bao');
    expect(kitPagesFor(facts, GENERATED_CLAIMS, pages)).toEqual([]);
  });

  it('lets a word used across types leave the record type alone', () => {
    expect(teaPlacement(['600 Year Gushu Red'], 'Red').type).toBe('Red');
    expect(teaPlacement(['Wuliangshan Gushu Shou'], 'Shou').type).toBe('Shou');
  });

  it('agrees when the name puts the tea where the record does, and refuses both when they differ', () => {
    expect(teaPlacement(['Banzhang Gongting'], 'Shou').type).toBe('Shou');
    const conflict = teaPlacement(['Banzhang Gongting'], 'Green');
    expect(conflict.type).toBeUndefined();
    expect(conflict.conflict?.id).toBe('gong-ting');
  });

  it('reads a class through its parents to the record types it holds', () => {
    expect(typesOfClass('liu-bao', pages)).toEqual(['Dark']);
    expect(typesOfClass('puer', pages)).toEqual(['Sheng', 'Shou']);
    expect(typesOfClass('tieguanyin', pages)).toEqual(['Oolong']);
  });

  it('gives every name-word page a researched place in the hierarchy', () => {
    for (const page of pages.filter(candidate => candidate.kind === 'leaf_grade' || candidate.kind === 'named_tea')) {
      const classOf = (page as { classOf?: string }).classOf;
      expect(classOf, page.id).toBeTruthy();
      if (classOf !== 'any' && classOf !== 'own') expect(typesOfClass(classOf!, pages).length, page.id).toBeGreaterThan(0);
    }
  });
});

/** Every approved entry on the shop, checked against the one rule: no family speaks for a tea that is not in it. */
describe('approved entries follow the hierarchy', () => {
  const directory = path.resolve(__dirname, '../../../data/tea-reference/entries');
  const files = readdirSync(directory).filter(name => name.endsWith('.json'))
    .map(name => JSON.parse(readFileSync(path.join(directory, name), 'utf8')))
    .filter(file => file.status === 'approved');

  it('reads the entries', () => expect(files.length).toBeGreaterThan(100));

  for (const file of files) {
    const record = file.record as { id: string; name: string; chineseName?: string; type?: string };
    const placement = teaPlacement([record.name, record.chineseName], listingFacts({ type: record.type }).type);
    if (!placement.ownClass && !placement.conflict) continue;
    it(`${record.name} takes no family's words`, () => {
      const kitUses = (file.claimUses as { claimId: string }[]).filter(use => kitIds.has(use.claimId.split(':')[0]));
      expect(kitUses).toEqual([]);
      if (placement.ownClass && file.entry.notice) expect(file.entry.notice.styleName).toBe(placement.ownClass.label);
    });
  }

  it('carries no brewing on any entry', () => {
    expect(files.filter(file => 'brewing' in file.entry).map(file => file.record.name)).toEqual([]);
  });
});

describe('name pages', () => {
  it('find a grade word by its other spellings', () => {
    expect(namePagesFor(['Yabao loose buds'], pages).map(page => page.id)).toContain('ya-bao');
  });
});

describe('gradeChoices', () => {
  const pages = [
    { id: 'puer', kind: 'tea_family', label: 'Pu’er' },
    { id: 'shou', kind: 'tea_type', label: 'Shou', parentId: 'puer' },
    { id: 'gushu', kind: 'leaf_grade', label: 'Gushu', classOf: 'any' },
    { id: 'gong-ting', kind: 'leaf_grade', label: 'Gong Ting', classOf: 'shou' },
    { id: 'ya-bao', kind: 'leaf_grade', label: 'Ya Bao', classOf: 'own' },
  ];
  it('offers the grades of the tea\'s family first, then those used across types, never a tea of its own', () => {
    expect(gradeChoices('Shou', pages).map(page => page.id)).toEqual(['gong-ting', 'gushu']);
    expect(gradeChoices('Oolong', pages).map(page => page.id)).toEqual(['gushu']);
    expect(gradeChoices(undefined, pages).map(page => page.id)).toEqual(['gushu']);
  });
});
