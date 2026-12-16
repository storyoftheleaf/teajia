import { API_URL, authedFetch } from '../../lib/api';

/** What the owner fills in on the logistics map (days, hubs, paperwork, answers), kept in the shop. Rates are not. */
export const logisticsMapFillsApi = {
  list: async (): Promise<{ fills: Record<string, unknown> }> => authedFetch(`${API_URL}/api/logistics-map/fills`),
  save: async (key: string, value: unknown): Promise<{ key: string; value: unknown }> =>
    authedFetch(`${API_URL}/api/logistics-map/fills`, { method: 'PUT', body: JSON.stringify({ key, value: value ?? null }) }),
};
