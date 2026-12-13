// Who pours with the host (Adrian, 2026-12-13): the host asks someone, by the
// name they know them by, to share their teas at the gathering. Each person
// gets their own link (/pour/:token) to pass on themselves; the site sends
// nothing. The host sees each answer and the hours they locked in, and may
// take an invite back. Server: worker/src/gatheringPourers.ts.
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../shared/Button';
import { ShareLinkRow } from '../shared/ShareLinkRow';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api } from '../../lib/api';
import { clockWords } from '../../lib/tableWords';
import type { GatheringPourer } from '../../lib/hostingApi';
import { hostSmallText, type HostTablePartProps } from './hostTableParts';

const pourersKey = (tableId: string) => ['host-table', tableId, 'pourers'] as const;

/** The pourer's answer as the host reads it. */
export function pourerWords(pourer: GatheringPourer): string {
  if (pourer.status === 'yes') {
    return pourer.arrive_from && pourer.arrive_until
      ? `Joining, there from ${clockWords(pourer.arrive_from)} to ${clockWords(pourer.arrive_until)}`
      : 'Joining';
  }
  return pourer.status === 'no' ? 'Not this time' : 'Asked';
}

export function PourInvites({ tableId, detail }: HostTablePartProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const list = useQuery({ queryKey: pourersKey(tableId), queryFn: () => api.tables.pourers(tableId) });
  const keep = (answer: { pourers: GatheringPourer[] }) => queryClient.setQueryData(pourersKey(tableId), answer);
  const invite = useMutation({
    mutationFn: (who: string) => api.tables.invitePourer(tableId, who),
    retry: false,
    onSuccess: answer => { keep(answer); setName(''); },
  });
  const takeBack = useMutation({
    mutationFn: (pourerId: string) => api.tables.withdrawPourer(tableId, pourerId),
    retry: false,
    onSuccess: keep,
  });
  if (detail.table.lifecycle_status === 'cancelled' || detail.table.lifecycle_status === 'completed') return null;
  const pourers = list.data?.pourers ?? [];
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!invite.isPending) invite.mutate(name.trim());
  };
  const title = detail.table.title;

  return (
    <section aria-labelledby="host-part-pourers" className="space-y-3" data-testid="pour-invites">
      <h3 id="host-part-pourers" className={TYPOGRAPHY_CLASSES.h3}>Who pours with you</h3>
      <p className={hostSmallText}>Ask someone to bring their teas. They choose the hours they’ll be there, and guests can buy what they pour.</p>
      {pourers.length > 0 && (
        <ul className="space-y-3">
          {pourers.map(pourer => (
            <li key={pourer.id} className="rounded-card border border-tea-border bg-tea-surface p-3" data-testid="pourer-row">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="font-body text-ui-15 text-tea-text">{pourer.name || 'Someone'}</p>
                <p className="font-sans text-ui-12 tabular-nums text-tea-text-sec" data-testid="pourer-status">{pourerWords(pourer)}</p>
              </div>
              {pourer.needs && <p className="mt-1 font-body text-ui-13 italic text-tea-text-sec">{pourer.needs}</p>}
              {pourer.status === 'invited' && (
                <ShareLinkRow className="mt-2" url={`${window.location.origin}/pour/${pourer.token}`}
                  message={`You're invited to share your teas with us at ${title}. Will you join?`} />
              )}
              <div className="mt-1 flex justify-end">
                <button type="button" className="tap-target text-ui-12 text-tea-text-sec underline underline-offset-4"
                  disabled={takeBack.isPending} onClick={() => takeBack.mutate(pourer.id)}>
                  Take back
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Their name</span>
          <input value={name} onChange={event => setName(event.target.value)} maxLength={80} placeholder="Their name"
            className="btn-field block min-h-tap w-full min-w-0" data-testid="pourer-name" />
        </label>
        <Button type="submit" variant="secondary" disabled={invite.isPending} data-testid="pourer-invite">Make their invite</Button>
      </form>
      {(invite.isError || takeBack.isError) && <p className="text-ui-13 text-tea-text-sec" role="alert">That didn’t go through. Try again.</p>}
    </section>
  );
}
