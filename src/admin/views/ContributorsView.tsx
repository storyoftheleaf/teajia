import React, { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UsersRound } from 'lucide-react';
import { useStepParam } from '../../hooks/useStepParam';
import { useAdminBack } from '../hooks/useAdminBack';
import { api, ApiError } from '../../lib/api';
import { ContributorEditorPanel } from '../components/ContributorEditorPanel';
import { FAMILY_PAGE_WORDS } from '../../lib/familyContract';

/**
 * Why the list did not load, in a sentence that says what to do. It used to
 * say only "Could not load the hosts." whatever went wrong, which left a
 * lapsed sign-in, the wrong shop and a network blip all looking the same.
 */
export function contributorsLoadError(error: unknown): string {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 401) return 'Your sign-in has expired. Sign in again, then come back here.';
  if (status === 403) return 'Hosts are looked after from a shop you own. Switch to that shop in Your Table, then retry.';
  if (status && status >= 500) return 'The shop had a problem answering. Retry in a moment.';
  if (!status) return 'The shop did not answer. Check the connection, then retry.';
  return error instanceof Error ? error.message : 'Could not load the hosts.';
}

/** People › Hosts: the shop's hosts, each opening their own page to edit. People draws the title and New host. */
export const ContributorsView: React.FC = () => {
  const queryClient = useQueryClient();
  // The open host is in the address, so Back closes them.
  const [open, setOpen] = useStepParam('host');
  const close = useAdminBack('/admin/people?tab=hosts');
  const query = useQuery({
    queryKey: ['admin-contributors'],
    queryFn: () => api.people.listAdminContributors(),
    select: result => result.contributors,
    retry: false,
  });
  const contributors = query.data ?? [];
  const loaded = query.isSuccess;
  // Held as it was when opened: the list reads again behind the editor, and
  // must not replace what is being written.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const selected = useMemo(() => (open === 'new' ? null : contributors.find(c => c.id === open)), [open, loaded]);

  const saved = async () => {
    close();
    await queryClient.invalidateQueries({ queryKey: ['admin-contributors'] });
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-tea-bg pb-nav-gap">
      <div className="mx-auto max-w-7xl px-4 pb-6 pt-4 md:px-6 lg:px-10"><div className="max-w-3xl">
        {query.isLoading ? (
          <div role="status" aria-label="Loading hosts" className="mt-8 space-y-2">{[0, 1, 2].map(item => <div key={item} className="h-16 animate-pulse border-b border-tea-border bg-tea-surface/40" />)}</div>
        ) : query.isError ? (
          <div className="py-20 text-center"><p className="text-ui-14 text-tea-text">Could not load the hosts.</p><p className="mx-auto mt-2 max-w-[44ch] text-ui-13 leading-relaxed text-tea-text-sec" data-testid="contributors-load-reason">{contributorsLoadError(query.error)}</p><button type="button" onClick={() => query.refetch()} className="tap-target mt-3 text-ui-13 text-tea-gold hover:text-tea-gold-lt">Retry</button></div>
        ) : contributors.length === 0 ? (
          <div className="py-20 text-center"><UsersRound size={28} className="mx-auto text-tea-text-dim" /><p className="mt-4 text-ui-14 text-tea-text">No hosts yet.</p><p className="mt-1 text-ui-13 text-tea-text-sec">Create the first editorial identity when its voice and profile are ready.</p><button type="button" onClick={() => setOpen('new')} className="tap-target mt-5 text-ui-13 text-tea-gold hover:text-tea-gold-lt">New host</button></div>
        ) : (
          <div className="room-list divide-y divide-tea-border">
            {contributors.map(contributor => (
              <button key={contributor.id} type="button" aria-label={`Edit ${contributor.display_name}`} onClick={() => setOpen(contributor.id)} className="tap-target group flex w-full items-start justify-between gap-4 py-4 text-left hover:bg-tea-accent-sub sm:px-2">
                <div className="min-w-0"><p className="text-ui-15 font-medium text-tea-text group-hover:text-tea-gold">{contributor.display_name}</p><p className="mt-1 text-ui-12 text-tea-text-sec">{[contributor.page_tier ? FAMILY_PAGE_WORDS[contributor.page_tier] : contributor.role, contributor.location_line].filter(Boolean).join(' · ') || 'Profile details not yet added'}</p></div>
                <div className="shrink-0 text-right"><p className="text-ui-11 text-tea-text-sec">{contributor.has_pending_draft ? (contributor.is_published === 1 ? 'Published · review changes' : 'Awaiting review') : contributor.is_published === 1 ? 'Published' : 'Draft'}</p>{contributor.face_of_account_id && <p className="mt-1 text-ui-10 text-tea-text-dim">Account host</p>}</div>
              </button>
            ))}
          </div>
        )}
      </div></div>
      {selected !== undefined && <ContributorEditorPanel contributor={selected} onClose={close} onSaved={saved} onWordChanged={() => void queryClient.invalidateQueries({ queryKey: ['admin-contributors'] })} />}
    </div>
  );
};
