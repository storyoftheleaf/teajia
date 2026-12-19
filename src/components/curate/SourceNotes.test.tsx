import { describe, expect, it } from 'vitest';
import { noteWhen, notesInOrder } from '../shared/NoteThread';
import { SOURCE_NOTES_SHOWN } from './SourceNotes';
import type { Note } from '../../lib/notesStore';

const note = (id: string, createdAt: string): Note => ({
  id, accountId: 'a', compassEntryId: 'e', text: id, sourceType: 'voice', authorId: 'u', authorName: 'You',
  visibility: 'private', createdAt, synced: true,
});

describe("Source's notes at the foot of the card", () => {
  const notes = [
    note('b', '2026-12-03T14:12:00.000Z'), note('a', '2026-12-01T16:40:00.000Z'), note('c', '2026-12-03T13:50:00.000Z'),
    note('d', '2026-12-04T08:00:00.000Z'), note('e', '2026-11-30T08:00:00.000Z'),
  ];

  it('shows the newest three first, and every one on Show all', () => {
    expect(notesInOrder(notes, true, SOURCE_NOTES_SHOWN).map(n => n.id)).toEqual(['d', 'b', 'c']);
    expect(notesInOrder(notes, true).map(n => n.id)).toEqual(['d', 'b', 'c', 'a', 'e']);
    expect(notesInOrder(notes, false).map(n => n.id)).toEqual(['b', 'a', 'c', 'd', 'e']);
  });

  it('says when each was written as a day word and a time', () => {
    const now = new Date(2026, 11, 3, 18, 0);
    expect(noteWhen(new Date(2026, 11, 3, 14, 12).toISOString(), now)).toMatch(/^Today 14:12$/);
    expect(noteWhen(new Date(2026, 11, 2, 9, 5).toISOString(), now)).toMatch(/^Yesterday 09:05$/);
    const older = noteWhen(new Date(2026, 11, 1, 16, 40).toISOString(), now);
    expect(older).toMatch(/16:40$/);
    expect(older).not.toMatch(/Today|Yesterday|2026/);
    expect(noteWhen('not a date', now)).toBe('');
  });
});
