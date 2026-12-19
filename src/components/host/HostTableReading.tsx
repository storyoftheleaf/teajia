// Something to read before coming, chosen by the host on the table's own page
// (Adrian, 2026-12-15). The invitation shows it above the teas, so a guest can
// arrive having read it. One choice, saved as it is made.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api } from '../../lib/api';
import { hostSmallText } from './hostTableParts';

export function HostTableReading({ tableId }: { tableId: string }) {
  const queryClient = useQueryClient();
  const key = ['hosted-table-reading', tableId];
  const reading = useQuery({ queryKey: key, queryFn: () => api.tables.reading(tableId) });
  const choose = useMutation({
    mutationFn: (articleId: string | null) => api.tables.setReading(tableId, articleId),
    retry: false,
    onSuccess: data => queryClient.setQueryData(key, data),
  });
  if (!reading.data || reading.data.pieces.length === 0) return null;
  return (
    <div className="space-y-2 border-t border-tea-border pt-5" data-host-reading>
      <label htmlFor="host-table-reading" className={`${TYPOGRAPHY_CLASSES.label} block text-tea-text-sec`}>To read before coming</label>
      <select id="host-table-reading" value={reading.data.reading?.id ?? ''} disabled={choose.isPending}
        onChange={event => choose.mutate(event.target.value || null)}
        className="min-h-tap w-full rounded-md border border-tea-border bg-tea-surface px-3 font-body text-ui-15 text-tea-text focus:border-tea-gold focus:outline-none">
        <option value="">Nothing</option>
        {reading.data.pieces.map(piece => <option key={piece.id} value={piece.id}>{piece.title}</option>)}
      </select>
      {choose.isError && <p className={hostSmallText} role="alert">{choose.error.message}</p>}
    </div>
  );
}
