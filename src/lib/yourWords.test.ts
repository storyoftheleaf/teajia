import { expect, it } from 'vitest';
import { newestAt, type WordPiece } from './yourWords';

const said = (...days: Array<string | null>) => ({ pieces: days.map(at => ({ at }) as WordPiece) });

it('finds the newest day whatever order the words are in', () => {
  expect(newestAt(said('2026-10-01T08:00:00Z', '2026-12-01T08:00:00Z', null, '2026-11-01T08:00:00Z'))).toBe('2026-12-01T08:00:00Z');
  expect(newestAt(said('2026-10-01 08:00:00'))).toBe('2026-10-01 08:00:00');
  expect(newestAt(said(null))).toBeNull();
});
