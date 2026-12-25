// Whether a shop sees a person's first name beside what they do with its teas
// (Adrian, 2026-12-25): chosen at sign-up, changed in account settings, private
// until they say. The rule is worker/src/shownName.ts. PLACEHOLDER words.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_URL, authedFetch, getTokenClaims } from './api';

/** Beside the box, on sign-up and in the account. */
export const SHOWN_NAME_LABEL = 'Shops may see my first name when I open, keep or taste their teas. Otherwise they see “someone”.';
/** The line under Kept teas, true either way. */
export const KEPT_LINE_PRIVATE = 'This list is yours. A shop sees only that someone kept its tea.';
export const KEPT_LINE_SHOWN = 'This list is yours. A shop sees your first name when you keep its tea.';

const url = () => `${API_URL}/api/me/shown-name`;
const read = (body: { shown?: unknown } | null) => body?.shown === true;

/** The person's own answer, and the way to change it. */
export function useShownName(enabled = true) {
  const queryClient = useQueryClient();
  const key = ['account', 'shown-name', getTokenClaims()?.sub ?? 'anonymous'];
  const answer = useQuery({ queryKey: key, enabled, retry: false, queryFn: async () => read(await authedFetch(url())) });
  const change = useMutation({
    mutationFn: async (shown: boolean) => read(await authedFetch(url(), { method: 'PUT', body: JSON.stringify({ shown }) })),
    onSuccess: shown => queryClient.setQueryData(key, shown),
  });
  return { answer, change };
}
