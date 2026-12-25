import { useQuery } from '@tanstack/react-query';
import { api, hasToken, type CurateImportDetail } from '../../lib/api';

/** A list still waiting: neither finished nor set aside. */
export const importUnfinished = (detail: CurateImportDetail) => detail.batch.review_state !== 'completed' && detail.batch.review_state !== 'abandoned';

/** The one read of the unfinished lists. On its own so a count of them does not
 *  load the panel they are confirmed in (`useSavedImports`). */
export function useIncompleteImports(accountId: string | null, on = true) {
  return useQuery({
    queryKey: ['curate-imports', 'incomplete', accountId],
    queryFn: () => api.curateImports.listIncomplete(),
    enabled: on && hasToken() && !!accountId,
  });
}
