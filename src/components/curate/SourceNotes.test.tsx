import { describe, expect, it } from 'vitest';
import { noteWhen } from './SourceNotes';
import { latestNote } from '../shared/NoteThread';
import type { Note } from '../../lib/notesStore';

const note = (id: string, createdAt: string): Note => ({
  id, accountId: 'a', compassEntryId: 'e', text: id, sourceType: 'voice', authorId: 'u', authorName: 'You',
  visibility: 'private', createdAt, synced: true,
});

describe("the newest note beside Source's photo", () => {
  it('is the one written last, wherever it sits in the thread', () => {
    const notes = [note('b', '2026-12-03T14:12:00.000Z'), note('a', '2026-12-01T16:40:00.000Z'), note('c', '2026-12-03T13:50:00.000Z')];
    expect(latestNote(notes)?.id).toBe('b');
    expect(latestNote([])).toBeUndefined();
  });

  it('says when it was written as a day word and a time', () => {
    const now = new Date(2026, 11, 3, 18, 0);
    expect(noteWhen(new Date(2026, 11, 3, 14, 12).toISOString(), now)).toMatch(/^Today 14:12$/);
    expect(noteWhen(new Date(2026, 11, 2, 9, 5).toISOString(), now)).toMatch(/^Yesterday 09:05$/);
    const older = noteWhen(new Date(2026, 11, 1, 16, 40).toISOString(), now);
    expect(older).toMatch(/16:40$/);
    expect(older).not.toMatch(/Today|Yesterday|2026/);
    expect(noteWhen('not a date', now)).toBe('');
  });
});
