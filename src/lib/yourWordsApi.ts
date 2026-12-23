import { API_URL, authedFetch } from './api';
import type { WordMark } from './wordMarks';
import type { TeaWords, WordsAnswer, WordsAsk } from './yourWords';

const call = (path: string, method: string, body?: unknown) => authedFetch(`${API_URL}/api/your-words${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }), retryTimeouts: method !== 'POST' });

/** Your own words about teas (worker/src/yourWords.ts). */
export const yourWordsApi = {
  read: (): Promise<{ teas: TeaWords[] }> => call('', 'GET'),
  highlight: (piece: string, marks: WordMark[]): Promise<{ marks: WordMark[] }> => call('/highlights', 'PUT', { piece, marks }),
  setPractical: (noteId: string, practical: boolean): Promise<{ ok: true }> => call('/practical', 'PUT', { note_id: noteId, practical }),
  /** Classifies the explicitly requested unsorted notes. */
  sort: (noteIds: string[]): Promise<{ sorted: string[]; practical: string[] }> => call('/sort', 'POST', { note_ids: noteIds }),
  ask: (ask: WordsAsk): Promise<WordsAnswer> => call('/ask', 'POST', ask),
};
