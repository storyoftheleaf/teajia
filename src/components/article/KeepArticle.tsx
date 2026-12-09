import { useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, AUTH_TOKEN_CHANGED_EVENT, getTokenClaims, type ApiRequestInit } from '../../lib/api';
import { favouritesOpen } from '../../lib/favouritesOpen';
import { MY_FAVOURITES_KEY } from '../../lib/favouritesTypes';
import { Button } from '../shared/Button';

// Kept articles are private to the signed-in reader. The public article is
// shared, so its controls need their own session-scoped view of that state.
const readerListKey = (userId: string | null) => [...MY_FAVOURITES_KEY, 'reader', userId] as const;
type ReaderScope = NonNullable<ApiRequestInit['expectedAuth']>;

function readerId() {
  return getTokenClaims()?.sub || null;
}

function subscribeToReader(notify: () => void) {
  const storageChanged = (event: StorageEvent) => {
    if (event.key === 'teajia_token' || event.key === null) notify();
  };
  window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, notify);
  window.addEventListener('storage', storageChanged);
  return () => {
    window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, notify);
    window.removeEventListener('storage', storageChanged);
  };
}

function expectedReader(userId: string | null): ReaderScope {
  const claims = getTokenClaims();
  if (!userId || claims?.sub !== userId) throw new Error('The signed-in reader changed.');
  return { userId, accountId: claims.active_account_id ?? null };
}

export function KeepArticle({ articleId, className = '' }: { articleId: string; className?: string }) {
  const open = favouritesOpen();
  const userId = useSyncExternalStore(subscribeToReader, readerId, () => null);
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();

  const favourites = useQuery({
    queryKey: readerListKey(userId),
    queryFn: async ({ signal }) => {
      const list = await api.favourites.list({ signal, expectedAuth: expectedReader(userId) });
      return list.articles.map(article => article.id);
    },
    enabled: open && Boolean(userId),
    staleTime: 60_000,
    gcTime: 0,
  });
  const kept = favourites.data?.includes(articleId);
  const checking = Boolean(userId && kept === undefined && favourites.isPending);

  const toggle = useMutation({
    mutationFn: ({ id, keep, expectedAuth }: { id: string; keep: boolean; expectedAuth: ReaderScope }) =>
      keep ? api.favourites.keepArticle(id, { expectedAuth }) : api.favourites.unkeepArticle(id, { expectedAuth }),
    onSuccess: ({ kept }, { id, expectedAuth }) => {
      if (readerId() !== expectedAuth.userId) return;
      const key = readerListKey(expectedAuth.userId);
      qc.setQueryData<string[]>(key, current => current && (
        kept ? [...new Set([...current, id])] : current.filter(article => article !== id)
      ));
      return Promise.all([
        qc.invalidateQueries({ queryKey: key, exact: true }),
        qc.invalidateQueries({ queryKey: MY_FAVOURITES_KEY, exact: true }),
      ]);
    },
  });
  const saving = toggle.isPending && toggle.variables.expectedAuth.userId === userId;

  if (!open) return null;

  const onClick = () => {
    if (readerId() !== userId) return;
    if (!userId) {
      navigate(`/signin?returnTo=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    if (kept === undefined) {
      void favourites.refetch();
      return;
    }
    toggle.mutate({ id: articleId, keep: !kept, expectedAuth: expectedReader(userId) });
  };

  return (
    <Button
      variant="plain"
      type="button"
      onClick={onClick}
      disabled={checking || saving}
      aria-busy={checking || saving || undefined}
      aria-pressed={userId ? kept : undefined}
      data-testid="keep-article"
      className={`tap-target inline-flex items-center justify-center text-ui-12 tracking-wide text-tea-text-sec transition-colors hover:text-tea-text disabled:opacity-60 ${className}`}
    >
      {kept ? 'Kept' : 'Keep'}
    </Button>
  );
}
