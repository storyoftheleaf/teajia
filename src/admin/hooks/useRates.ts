import { useQuery } from '@tanstack/react-query';
import { api, getTokenClaims } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import type { ExchangeRate } from '../types';
import { loadLastKnownRates, saveLastKnownRates } from '../lastKnownRates';

// Its own file: every price on the shop and the home page reads the rates, and
// the rest of useAdminData (product mapping, reconcilers) need not come with
// them in the first download (2026-12-15).

export const useAccountQueryScope = () => {
  const activeAccountId = useAppStore((state) => state.activeAccountId);
  return {
    accountScope: activeAccountId ?? 'no-account',
    userScope: getTokenClaims()?.sub ?? 'anonymous',
  };
};

export const useRates = () => {
  const { accountScope, userScope } = useAccountQueryScope();
  return useQuery({
    queryKey: ['rates', accountScope, userScope],
    queryFn: async () => {
      try {
        const data = await api.rates.list();
        const live = (data || []).map((r: any) => ({
          currency: r.currency,
          rateToUSD: Number(r.rate_to_usd),
          // Carried so a surface can say how old the number is. The shop
          // converts its freight rate through this on every request.
          lastUpdated: r.last_updated ?? null,
        })).filter((r: ExchangeRate) => Number.isFinite(r.rateToUSD) && r.rateToUSD > 0) as ExchangeRate[];
        if (live.length > 0) {
          saveLastKnownRates(live);
          return live;
        }
        // An empty table is not an answer worth adopting over a real one.
        return loadLastKnownRates();
      } catch {
        return loadLastKnownRates();
      }
    },
    // Matched to the worker's daily refresh. There is nothing to gain by asking
    // more often than the table changes, and a session open across the daily
    // boundary should still pick the new rate up, so: one hour of cache on a
    // number that moves once a day.
    // A persisted successful [] is not a usable rate reading. Refetch it on
    // mount too; initialDataUpdatedAt only covers the separate memory fallback.
    staleTime: query => Array.isArray(query.state.data) && query.state.data.length === 0 ? 0 : 1000 * 60 * 60,
    initialData: () => {
      const remembered = loadLastKnownRates();
      // An empty initial value is considered fresh for staleTime too, which
      // prevents a first-time shopper from fetching any exchange rates.
      return remembered.length > 0 ? remembered : undefined;
    },
    // The remembered rates are for the first paint, not for the hour. Without
    // this React Query dates them "now", and the hour above covers them: a
    // browser that has never read the table holds an EMPTY list as fresh data
    // and does not ask. Measured on 2026-09-21 against the live site with a
    // brand-new browser: zero requests to the rates endpoint on the home page
    // and on the shop, nothing cached, so a first-time visitor had no currency
    // to choose from until something else evicted the query. Dating the memory
    // at zero asks straight away and only paints from it meanwhile. It is
    // also why the anchored-navigation test in inventory-scroll.spec.ts was
    // "known failing": a cold Playwright browser is that first-time visitor.
    initialDataUpdatedAt: 0,
  });
};
