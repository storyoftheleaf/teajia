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
}
export interface TeaWords { id: string; productId: string | null; sampleId: string | null; name: string; image: string | null; pieces: WordPiece[] }

export type WordsAsk = { kind: 'ask'; question: string; tea: string } | { kind: 'best' | 'write'; tea: string };
export interface WordsAnswer { say: string; lines: Array<{ tea: string; pieceId: string; name: string; at: string | null; quote: string }> }

export const WORDS_SORT_BATCH_SIZE = 20;

/** Words about the tea that are not on its page or in its writing yet. */
export const isUnused = (piece: WordPiece) => !piece.practical && !piece.onPage && !piece.usedAt;
