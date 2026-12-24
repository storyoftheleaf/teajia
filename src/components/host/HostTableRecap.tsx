// The recap, written on the table's own page (Adrian, 2026-12-15). A host
// outside a shop had only a link into Manage, which they cannot open. One box
// of words: the guests who came read them on their after-sit page as soon as
// they are saved; "Publish" also makes them the table's public recap, where
// the table is one that may be shown. A table that goes by its link has no
// public recap page, so it offers Save alone (guest walk, 2026-12-16).
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button } from '../shared/Button';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api } from '../../lib/api';
import { PART_QUERY, partView } from '../../lib/closedPart';
import { LoadFailed } from '../shared/LoadFailed';
import { recapPath } from '../../lib/publicSitConnections';
import { hostThanksKey } from '../../lib/tableThanks';
import { hostSmallText, hostText } from './hostTableParts';

/** The recap's query, so saving who came (which finishes the table) can read it again. */
export const hostedTableRecapKey = (tableId: string) => ['hosted-table-recap', tableId];

export function HostTableRecap({ tableId }: { tableId: string }) {
  const queryClient = useQueryClient();
  const key = hostedTableRecapKey(tableId);
  const recap = useQuery({ queryKey: key, queryFn: () => api.tables.recap(tableId), ...PART_QUERY });
  const [draft, setDraft] = useState<{ tableId: string; words: string } | null>(null);
  const saved = recap.data?.words ?? '';
  const words = draft?.tableId === tableId ? draft.words : saved;
  const save = useMutation({
    mutationFn: (sent: { tableId: string; words: string; publish: boolean }) =>
      api.tables.saveRecap(sent.tableId, sent.words, sent.publish),
    retry: false,
    onSuccess: (data, sent) => {
      queryClient.setQueryData(hostedTableRecapKey(sent.tableId), data);
      void queryClient.invalidateQueries({ queryKey: hostThanksKey(sent.tableId) });
      // A slow reply must not replace words the host has added since pressing Save.
      setDraft(current => current?.tableId === sent.tableId && current.words === sent.words ? null : current);
    },
  });
  const submit = (publish: boolean) => save.mutate({ tableId, words, publish });
  const view = partView(recap);
  if (view.state === 'failed' && !recap.data) {
    return <LoadFailed sentence="Could not open the recap just now." onRetry={view.retry} />;
  }
  if (!recap.data) return null;
  if (!recap.data.finished) return <p className={hostSmallText} data-host-recap="early">Save who came, and the recap opens here.</p>;
  const published = recap.data.published;
  const changed = words.trim() !== saved.trim();
  const empty = !words.trim();
  // No page to publish to: the guests read the words on their after page, and Save is the whole of it.
  const linkOnly = recap.data.has_page === false;
  return (
    <form className="space-y-3" data-host-recap onSubmit={event => { event.preventDefault(); submit(published); }}>
      <label htmlFor="host-recap-words" className={`${TYPOGRAPHY_CLASSES.label} block text-tea-text-sec`}>The recap</label>
      <textarea id="host-recap-words" value={words} onChange={event => setDraft({ tableId, words: event.target.value })} rows={5} maxLength={12000}
        placeholder="What was poured, and what stayed with you."
        className="w-full rounded-md border border-tea-border bg-tea-surface px-3 py-3 font-body text-ui-15 leading-relaxed text-tea-text focus:border-tea-gold focus:outline-none" />
      <p className={hostSmallText}>Your guests who came read this on their own page.{!linkOnly && ' Publish it to show it with the table.'}</p>
      {save.isError && <p className={hostSmallText} role="alert">{save.error.message}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {published && recap.data.shown !== false && !changed && <Link className={`${hostText} tap-target mr-auto underline`} to={recapPath(recap.data.slug)}>See the recap</Link>}
        {(linkOnly || !published) && !changed && saved && !save.isPending && <p className={`${hostSmallText} mr-auto`} role="status">Saved.</p>}
        {linkOnly ? (
          <Button type="submit" className="tap-target" disabled={save.isPending || empty || !changed}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        ) : (
          <>
            {published
              ? <Button type="button" variant="quiet" className="tap-target" disabled={save.isPending || empty} onClick={() => submit(false)}>Take it back</Button>
              : <Button type="submit" variant="secondary" className="tap-target" disabled={save.isPending || empty || !changed}>Save</Button>}
            <Button type={published ? 'submit' : 'button'} className="tap-target" disabled={save.isPending || empty || (published && !changed)}
              onClick={published ? undefined : () => submit(true)}>
              {save.isPending ? 'Saving…' : published ? 'Save changes' : 'Publish'}
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
