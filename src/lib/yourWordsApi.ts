import { API_URL, authedFetch } from './api';
import type { WordMark } from './wordMarks';
import type { TeaWords, WordsAnswer, WordsAsk } from './yourWords';

const call = (path: string, method: string, body?: unknown) => authedFetch(`${API_URL}/api/your-words${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }), retryTimeouts: method !== 'POST' });

/** Your own words about teas (worker/src/yourWords.ts). */
export const yourWordsApi = {
  read: (): Promise<{ teas: TeaWords[] }> => call('', 'GET'),
  highlight: (piece: string, marks: WordMark[]): Promise<{ marks: WordMark[] }> => call('/highlights', 'PUT', { piece, marks }),
  setPractical: (noteId: string, practical: boolean): Promise<{ ok: true }> => call('/practical', 'PUT', { note_id: noteId, practical }),
  // The old /sort ignores the selection. Never send even a scoped request there.
  sort: (tea: string, noteIds: string[], expectedAuth: { accountId: string; userId: string }): Promise<{ sorted: string[]; practical: string[] }> =>
    authedFetch(`${API_URL}/api/your-words/sort-tea`, {
      method: 'POST', body: JSON.stringify({ tea, note_ids: noteIds }), expectedAuth, retryTimeouts: false,
    }),
  ask: (ask: WordsAsk): Promise<WordsAnswer> => call('/ask', 'POST', ask),
};
