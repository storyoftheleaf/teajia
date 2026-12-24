// Launch 5, M4: on the guests part of a table in a circle, the guests who had
// a seat at an earlier table of that circle, by name, each with one tap to
// ask them to this one. The tap is the host's yes: the guest has a seat, and
// the host tells them themselves. Nothing is sent, and nothing is counted.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../shared/Button';
import { api } from '../../lib/api';
import { hostSubhead, tableQuiet, hostTableQueryKey, tableText, type HostTablePartProps } from './hostTableParts';

const circleKey = (tableId: string) => ['host-circle-guests', tableId] as const;
/** The circle this table is in, and who sat at its earlier tables. */
export const useCircleGuests = (tableId: string, enabled = true) =>
  useQuery({ queryKey: circleKey(tableId), queryFn: () => api.circles.guests(tableId), enabled, retry: false });

export function CircleGuests({ tableId, detail }: HostTablePartProps) {
  const queryClient = useQueryClient();
  const answer = useCircleGuests(tableId);
  const ask = useMutation({
    mutationFn: (attendeeId: string) => api.circles.askBack(tableId, attendeeId),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: circleKey(tableId) });
      void queryClient.invalidateQueries({ queryKey: hostTableQueryKey(tableId) });
    },
  });

  const circle = answer.data?.circle;
  if (!circle || detail.table.lifecycle_status !== 'published') return null;
  const guests = answer.data?.guests ?? [];

  if (guests.length === 0 && !ask.isSuccess && !ask.isError) return null;
  return (
    <section aria-labelledby="circle-guests-heading" className="space-y-2 border-t border-tea-border pt-4" data-testid="circle-guests">
      <h2 id="circle-guests-heading" className={`${hostSubhead} break-words`}>From {circle.name}</h2>
      {guests.length > 0 && (
        <>
          <p className={tableQuiet}>Asking one gives them a seat; tell them yourself.</p>
          <ul className="space-y-2">
            {guests.map(guest => (
              <li key={guest.attendee_id} className="flex flex-wrap items-center justify-between gap-2">
                <span className={`${tableText} min-w-0 break-words`}>{guest.name}</span>
                <Button type="button" variant="secondary" className="tap-target" disabled={ask.isPending}
                  onClick={() => ask.mutate(guest.attendee_id)}>Ask to this table</Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {ask.isSuccess && <p className={tableQuiet} role="status">{ask.data.name} has a seat.</p>}
      {ask.isError && <p className={tableQuiet} role="alert">{(ask.error as Error).message || 'Could not save. Try again.'}</p>}
    </section>
  );
}
