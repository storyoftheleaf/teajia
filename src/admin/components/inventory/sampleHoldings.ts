import type { QueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';
import { syncCompassEntries } from '../../../lib/teaCompassSync';
import type { SampleHolding } from './phone/PhoneSamplesList';

/** Stock's Samples, on the table and on the phone: every Curate tea not on the
 *  shelf: noted, wanted, asked for, held (Adrian, 2026-12-22). One key, one read. */
export const notInStockHoldingsQuery = (accountId: string | null) => ({
  queryKey: ['curate-samples-only', accountId, 'not-in-stock'],
  queryFn: (): Promise<SampleHolding[]> => api.curateWorkspace.allHoldings(false).then(list => list.filter(holding => !(Number(holding.stock_grams) > 0))),
});

/** After a Curate record was written over Stock: send it, then read Samples again. */
export const refreshSamples = (client: QueryClient) => {
  void syncCompassEntries().catch(() => {}).then(() => client.invalidateQueries({ queryKey: ['curate-samples-only'] }));
};
