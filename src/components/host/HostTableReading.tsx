// Something to read before coming, chosen by the host on the table's own page
// (Adrian, 2026-12-15). The invitation shows it above the teas, so a guest can
// arrive having read it. One choice, saved as it is made.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api } from '../../lib/api';
import { PART_QUERY, partView } from '../../lib/closedPart';
import { LoadFailed } from '../shared/LoadFailed';
import { hostSmallText } from './hostTableParts';

function isChoice(piece: { id: string; title: string }) {
  return typeof piece?.id === 'string' && typeof piece.title === 'string';
}

export function HostTableReading({ tableId }: { tableId: string }) {
  const queryClient = useQueryClient();
  const key = ['hosted-table-reading', tableId];
  const reading = useQuery({ queryKey: key, queryFn: () => api.tables.reading(tableId), ...PART_QUERY });
  const view = partView(reading, data => Array.isArray(data?.pieces) && data.pieces.every(isChoice)
    && (data.reading === null || isChoice(data.reading)));
  const choose = useMutation({
    mutationFn: (articleId: string | null) => api.tables.setReading(tableId, articleId),
    retry: false,
    onSuccess: data => queryClient.setQueryData(key, data),
  });
  if (view.state === 'failed') {
    return <LoadFailed sentence="Could not load the reading choices." onRetry={view.retry} />;
  }
  if (view.state !== 'ready') return null;
  const { reading: selected, pieces } = view.data;
  // The list contains just the latest 40. An earlier selection still goes to guests.
  const choices = selected && !pieces.some(piece => piece.id === selected.id) ? [selected, ...pieces] : pieces;
  if (choices.length === 0) return null;
  return (
    <div className="space-y-2 border-t border-tea-border pt-5" data-host-reading>
      <label htmlFor="host-table-reading" className={`${TYPOGRAPHY_CLASSES.label} block text-tea-text-sec`}>To read before coming</label>
      <select id="host-table-reading" value={selected?.id ?? ''} disabled={choose.isPending}
        onChange={event => choose.mutate(event.target.value || null)}
        className="min-h-tap w-full rounded-md border border-tea-border bg-tea-surface px-3 font-body text-ui-15 text-tea-text focus:border-tea-gold focus:outline-none">
        <option value="">Nothing</option>
        {choices.map(piece => <option key={piece.id} value={piece.id}>{piece.title}</option>)}
      </select>
      {choose.isError && <p className={hostSmallText} role="alert">Could not save the reading. Try again.</p>}
    </div>
  );
}
