import { useQuery } from '@tanstack/react-query';
import { usePrivateQueryScope } from '../../admin/hooks/usePrivateQueryScope';
import { API_URL, authedFetch } from '../../lib/api';

export interface YixingDraftReview {
  description?: string;
  form?: string;
  mark?: string;
  clayChoices: string[];
  clayReason?: string;
}

export function useYixingDraftReview(stockId: string | null): YixingDraftReview | undefined {
  const scope = usePrivateQueryScope();
  const [accountId, userId] = scope.key;
  const enabled = Boolean(stockId) && scope.ready && accountId === 'acc_teajia_bali';
  const { data } = useQuery({
    queryKey: ['yixing-draft-review', stockId, ...scope.key],
    enabled,
    retry: false,
    staleTime: 30_000,
    gcTime: 30_000,
    queryFn: async ({ signal }): Promise<YixingDraftReview | null> =>
      authedFetch(API_URL + '/api/admin/yixing/draft/' + encodeURIComponent(stockId!), {
        expectedAuth: { accountId, userId }, signal, cache: 'no-store', reportIncident: false,
      }),
  });
  return enabled ? data ?? undefined : undefined;
}
