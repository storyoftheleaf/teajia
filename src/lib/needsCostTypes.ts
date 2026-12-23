// Teas with stock and no cost, for Your Table's Your shop (worker/src/needsCost.ts).
export interface NeedsCost {
  /** Every tea still waiting on its cost; `teas` is the newest few. */
  total: number;
  teas: Array<{ id: string; name: string; /** Left out for a seller who may not see where teas come from (sourceLock.ts). */ short_code?: string | null; grams: number; purchased: number | null }>;
}

export const NEEDS_COST_KEY = ['inventory', 'needs-cost'] as const;
