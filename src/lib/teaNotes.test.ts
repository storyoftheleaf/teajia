import { describe, expect, it } from 'vitest';
import { countWaitingNotes } from './teaNotes';
import type { Note } from './notesStore';

const note = (part: Partial<Note>): Note => ({ id: 'n', accountId: 'a', text: 'Words', sourceType: 'voice', authorId: 'u', authorName: 'You', visibility: 'private', createdAt: '2026-12-22T10:00:00Z', synced: true, ...part });

describe('notes waiting on a tea', () => {
  it('counts his unused words on the tea, and carries a sample’s notes to its Stock tea', () => {
    const counts = countWaitingNotes([
      note({ teaKey: 'oolong' }), note({ teaKey: 'oolong', sourceType: 'manual' }),
      note({ teaKey: 'oolong', usedAt: '2026-12-22T11:00:00Z' }), note({ teaKey: 'oolong', practical: true }), note({ teaKey: 'oolong', deleted: true }), note({ teaKey: 'oolong', sourceType: 'tasting' }),
      note({ compassEntryId: 'sample' }), note({ compassEntryId: 'bought' }), note({ compassEntryId: 'bought', teaKey: 'red' }),
      note({ teaKey: 'oolong', authorId: 'colleague', visibility: 'network' }),
    ], [{ id: 'sample' }, { id: 'bought', draftProductId: 'red' }], 'u');
    expect(Object.fromEntries(counts)).toEqual({ oolong: 2, sample: 1, bought: 2, red: 2 });
  });
});
