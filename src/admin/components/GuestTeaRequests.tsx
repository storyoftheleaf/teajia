// The teas guests have asked for on this session (worker/src/teaRequests.ts).
// Accept adds the tea to the end of the pouring order; nothing is sent to the
// guest, who sees the answer on their own pass.
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../components/shared/Button';
import { answerTeaRequest, hostTeaRequests } from '../../lib/teaRequests';
import { usePrivateQueryScope } from '../hooks/usePrivateQueryScope';
import { useToast } from './Toast';

export const GuestTeaRequests: React.FC<{ eventId: string; onAccepted: () => void }> = ({ eventId, onAccepted }) => {
  const scope = usePrivateQueryScope();
  const { showToast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const requests = useQuery({
    queryKey: ['event-tea-requests', eventId, ...scope.key],
    enabled: !!eventId && scope.ready,
    queryFn: () => hostTeaRequests(eventId),
  });
  const rows = scope.ready ? requests.data ?? [] : [];
  if (rows.length === 0) return null;

  async function answer(id: string, value: 'accept' | 'decline') {
    setBusy(id);
    try {
      await answerTeaRequest(eventId, id, value);
      await requests.refetch();
      if (value === 'accept') onAccepted();
    } catch (error) {
      showToast((error as Error)?.message || 'That did not go through.', 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="guest-tea-requests" className="mb-5 border-b border-tea-border pb-4" data-testid="guest-tea-requests">
      <h3 id="guest-tea-requests" className="text-ui-11 uppercase tracking-widest text-tea-gold">Asked for by guests</h3>
      <ul className="mt-2 divide-y divide-tea-border">
        {rows.map(row => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block break-words font-display text-ui-18 text-tea-text">{row.name}</span>
              {row.asked_by && <span className="text-ui-12 text-tea-text-sec">{row.asked_by}</span>}
            </span>
            {row.status === 'asked' ? (
              <span className="flex flex-wrap items-center gap-2">
                <Button variant="quiet" size="sm" type="button" className="tap-target" disabled={busy === row.id}
                  onClick={() => answer(row.id, 'decline')}>Not this time</Button>
                <Button size="sm" type="button" className="tap-target" loading={busy === row.id}
                  onClick={() => answer(row.id, 'accept')}>Pour it</Button>
              </span>
            ) : (
              <span className="text-ui-12 uppercase tracking-widest text-tea-text-sec">
                {row.status === 'accepted' ? 'On the menu' : 'Not this time'}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
