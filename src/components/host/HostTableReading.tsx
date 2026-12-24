// Something to read before coming, chosen by the host on the table's own page
// (Adrian, 2026-12-15). The invitation shows it above the teas, so a guest can
// arrive having read it. One choice, saved as it is made.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { PART_QUERY, partView } from '../../lib/closedPart';
import { LoadFailed } from '../shared/LoadFailed';
import { hostLabel, tableQuiet } from './hostTableParts';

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
      <p id="host-table-reading" className={hostLabel}>To read before coming</p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="host-table-reading">
        {choices.map(piece => (
          <button key={piece.id} type="button" role="radio" aria-checked={selected?.id === piece.id} disabled={choose.isPending}
            className="btn-secondary btn-words tap-target" onClick={() => choose.mutate(selected?.id === piece.id ? null : piece.id)}>
            {piece.title}
          </button>
        ))}
      </div>
      {choose.isError && <p className={tableQuiet} role="alert">Could not save the reading. Try again.</p>}
    </div>
  );
}
