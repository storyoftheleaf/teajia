import type { TastingData } from '../types';

/**
 * A single captured note within a tasting session. May originate from a voice
 * transcription, typed entry, or promoted community entry. Starred notes are
 * the admin's published voice on the product's tasting profile.
 */
export interface NoteEntry {
  id: string;
  text: string;
  /** If true, the note has been curated and should render publicly. */
  starred?: boolean;
  /** Which section of the session the note was captured in. */
  section?: 'flavor' | 'aroma' | 'feeling' | 'body' | 'finish' | 'general';
  /** ISO timestamp of when the note was first captured. */
  capturedAt?: string;
  /** When the note was promoted from a community source, its attribution. */
  sourceAuthor?: { initial?: string; accountName?: string };
  sourceJournalEntryId?: string;
}

let counter = 0;
function generateId(): string {
  counter += 1;
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    try {
      return crypto.randomUUID();
    } catch {
      // fall through
    }
  }
  return `note-${Date.now()}-${counter}`;
}

/**
 * Normalizes the polymorphic notes array on TastingData into a consistent
 * list of NoteEntry objects. Plain strings from legacy records are wrapped
 * with a generated id so editing and starring have a stable handle.
 */
export function normalizeNotes(tasting: TastingData | undefined | null): NoteEntry[] {
  if (!tasting?.notes?.length) return [];
  return tasting.notes.map((raw): NoteEntry => {
    if (typeof raw === 'string') {
      return { id: generateId(), text: raw };
    }
    return {
      id: raw.id || generateId(),
      text: raw.text ?? '',
      starred: raw.starred,
      section: raw.section,
      capturedAt: raw.capturedAt,
      sourceAuthor: raw.sourceAuthor,
      sourceJournalEntryId: raw.sourceJournalEntryId,
    };
  });
}

/** Returns only the starred (published) notes, preserving order. */
export function starredNotes(tasting: TastingData | undefined | null): NoteEntry[] {
  return normalizeNotes(tasting).filter(n => n.starred);
}

/**
 * Returns the plain text content of every note in tasting.notes, losing the
 * structured metadata. Use this when feeding notes into legacy APIs (server
 * fields typed as string[] like tea_reviews.voice_notes) or when rendering
 * a simple bullet list that doesn't need star/section info.
 */
export function notesAsStrings(tasting: TastingData | undefined | null): string[] {
  return normalizeNotes(tasting).map(n => n.text).filter(Boolean);
}
