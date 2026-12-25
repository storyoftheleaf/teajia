import { serverStampDate } from './serverStamp';
import type { WordMark } from './wordMarks';

/** What worker/src/yourWords.ts answers and the Your words page reads. */

/** note: left on a tea, spoken or typed. tasting: written in a tasting. page: only on the tea's shop page. */
export interface WordPiece {
  /** Where it is kept, e.g. note:<id>. */
  id: string;
  text: string;
  at: string | null;
  how: 'voice' | 'typed' | 'tasting' | 'page';
  /** The note behind it, when there is one: only a note can be marked used or practical. */
  noteId: string | null;
  usedAt: string | null;
  onPage: boolean;
  /** A note that asks for something to be done; null while unsorted. */
  practical: boolean | null;
  marks: WordMark[];
  /** On a subject, the short point these words support. Claude's wording, never the writer's. */
  point?: string;
}
export interface TeaWords { id: string; productId: string | null; sampleId: string | null; name: string; image: string | null; pieces: WordPiece[] }

export type WordsAsk = { kind: 'ask'; question: string } | { kind: 'best' | 'write'; tea: string };
export interface WordsAnswer { say: string; lines: Array<{ tea: string; name: string; at: string | null; quote: string }> }

/** A subject such as tasting language, rather than one tea. */
export const isSubject = (tea: Pick<TeaWords, 'id'>) => tea.id.startsWith('subject:');

/** When the newest words were said. A subject is not kept in date order. */
export const newestAt = (tea: Pick<TeaWords, 'pieces'>): string | null => {
  const time = (at: string) => serverStampDate(at)?.getTime() ?? 0;
  return tea.pieces.reduce<string | null>((newest, { at }) => at && (!newest || time(at) > time(newest)) ? at : newest, null);
};

/** Words about the tea that are not on its page or in its writing yet. */
export const isUnused = (piece: WordPiece) => !piece.practical && !piece.onPage && !piece.usedAt;
