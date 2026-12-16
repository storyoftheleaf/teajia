import { describe, expect, it } from 'vitest';
import { chipPreview, chipsOfKind } from './ChipKindPage';
import { chipKindOf } from '../../wisdom/reference/depths';
import { GENERATED_CLAIMS } from '../../wisdom/reference/generatedClaims';

describe('Read by kind', () => {
  it('lists every live section of one kind and nothing else', () => {
    for (const kind of ['why', 'tcm', 'history', 'mind', 'thought'] as const) {
      const rows = chipsOfKind(kind);
      const expected = GENERATED_CLAIMS.filter(claim => claim.reviewState !== 'withdrawn' && claim.text.trim() && chipKindOf(claim.sectionKey) === kind);
      expect(rows.map(row => row.claimId).sort()).toEqual(expected.map(claim => claim.claimId).sort());
      expect(rows.every(row => row.to.startsWith('/wisdom/'))).toBe(true);
    }
    expect(chipsOfKind('why').length).toBeGreaterThan(0);
  });

  it('previews plain prose without marks or citations', () => {
    expect(chipPreview('A [mother tree](dancong:mother-tree) is old. [cite:x-2022] It is tall. It is wide.')).toBe('A mother tree is old. It is tall.');
    expect(chipPreview('Leaf held 3.43% against 2.81%. It is old. More.')).toBe('Leaf held 3.43% against 2.81%. It is old.');
  });
});
