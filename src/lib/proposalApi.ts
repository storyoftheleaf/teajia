/** A client's proposal, read by its private link (worker/src/clientProposals.ts). */
import { API_URL, fetchWithTimeout, handleResponse } from './api';

export type ClientProposal = {
  client_name: string;
  title: string;
  /** The day of the talk, as YYYY-MM-DD. */
  talked_on: string | null;
  cover: string | null;
  heard: string[];
  purpose: string | null;
  kept: string[];
  brings: { title: string; words: string | null; photo: string | null }[];
  steps: { when: string | null; title: string; words: string | null }[];
  after: string[];
  price: { amount: number; currency: string; covers: string | null } | null;
  whatsapp: string | null;
  like: { id: string; name: string; line: string | null; photo: string | null } | null;
};

/** The proposal behind a link, or null when the link is no longer open. */
export async function readProposal(token: string): Promise<ClientProposal | null> {
  const answer = await fetchWithTimeout(`${API_URL}/api/public/proposals/${encodeURIComponent(token)}`, { cache: 'no-store' });
  return answer.status === 404 ? null : (await handleResponse(answer)).proposal;
}
