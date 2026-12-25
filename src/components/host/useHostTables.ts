import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../lib/api';

/** The signed-in host's tables, always read fresh, shared by everything on the hosting page. */
export function useHostTables(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['host-tables-last', user?.email], queryFn: () => api.tables.list(), retry: false, staleTime: 0, enabled,
  });
}
