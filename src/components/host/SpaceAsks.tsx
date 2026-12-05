// Hosting at someone else's tea space (Adrian, 2026-12-05): the owner says yes
// each time. Each table another host asked to hold at one of your spaces waits
// here, on your hosting page, until you answer. Yes opens it; not this time
// keeps it shut. Nothing shows when nobody is asking.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../shared/Button';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { useAuth } from '../../hooks/useAuth';
import { api, type SpaceAsk } from '../../lib/api';
import { seatWords } from '../../lib/tableWords';
import { hostSmallText, hostText, tableWhen } from './hostTableParts';

export function SpaceAsksSection() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const key = ['space-asks', user?.email] as const;
  const asks = useQuery({ queryKey: key, queryFn: () => api.hosting.spaceAsks(), retry: false });
  const answer = useMutation({
    mutationFn: ({ id, yes }: { id: string; yes: boolean }) => api.hosting.answerSpaceAsk(id, yes ? 'yes' : 'no'),
    onSuccess: result => queryClient.setQueryData(key, { asks: result.asks }),
  });
  const list = asks.data?.asks ?? [];
  if (!list.length) return null;
  return (
    <section aria-labelledby="space-asks-heading" className="mb-8 space-y-3" data-testid="space-asks">
      <h2 id="space-asks-heading" className={TYPOGRAPHY_CLASSES.h2}>Asked to host at your space</h2>
      {list.map(ask => (
        <AskRow key={ask.id} ask={ask} busy={answer.isPending && answer.variables?.id === ask.id}
          onAnswer={yes => answer.mutate({ id: ask.id, yes })} />
      ))}
      {answer.isError && <p className={hostSmallText} role="alert">{answer.error.message}</p>}
    </section>
  );
}

function AskRow({ ask, busy, onAnswer }: { ask: SpaceAsk; busy: boolean; onAnswer: (yes: boolean) => void }) {
  return (
    <article className="space-y-2 border-t border-tea-border pt-3" data-testid="space-ask">
      <p className={hostText}>{ask.host} would like to host {ask.table} at {ask.space}.</p>
      <p className={hostSmallText}>{tableWhen(ask.date, ask.timezone)} · {seatWords(ask.seats)}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="quiet" className="tap-target" disabled={busy} onClick={() => onAnswer(false)}>Not this time</Button>
        <Button type="button" className="tap-target" disabled={busy} onClick={() => onAnswer(true)}>Yes</Button>
      </div>
    </article>
  );
}
