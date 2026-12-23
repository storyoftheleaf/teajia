import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MY_FAVOURITES_KEY } from '../lib/favouritesTypes';
import { api, AUTH_TOKEN_CHANGED_EVENT, AUTH_TOKEN_STORAGE_KEY, getTokenClaims } from '../lib/api';
import { acknowledgeFavorite, applyFavoriteEdits, FAVORITE_REMOVED_EVENT, favoriteRemovedFromKey, pendingFavorites, type FavoriteScope } from '../lib/favoriteEdits';
import { useAppStore } from '../lib/store';

function currentScope(): FavoriteScope | null {
  const { activeUserId, activeAccountId } = useAppStore.getState();
  const claims = getTokenClaims();
  if (!activeUserId || claims?.sub !== activeUserId || (claims.active_account_id ?? null) !== activeAccountId) return null;
  return { userId: activeUserId, accountId: activeAccountId };
}

function sameScope(left: FavoriteScope | null, right: FavoriteScope | null): boolean {
  return left?.userId === right?.userId && left?.accountId === right?.accountId;
}

export function useFavoritesSync(isAuthenticated: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!isAuthenticated) return;

    const refreshList = () => {
      void queryClient.invalidateQueries({ queryKey: MY_FAVOURITES_KEY, exact: true });
    };
    let scopedSync: ReturnType<typeof syncFavorites> | undefined;
    function reconcile() {
      const scope = currentScope();
      if (sameScope(scopedSync?.scope ?? null, scope)) return;
      scopedSync?.stop();
      scopedSync = scope ? syncFavorites(scope, refreshList) : undefined;
    }

    const unsubscribe = useAppStore.subscribe((next, previous) => {
      if (next.activeUserId !== previous.activeUserId || next.activeAccountId !== previous.activeAccountId) reconcile();
      if (next.favoriteTeas !== previous.favoriteTeas) scopedSync?.onEdit();
    });
    const refresh = () => scopedSync?.refresh();
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh(); };
    const onRemoval = (key: string | null, fromAnotherTab = false) => {
      if (!scopedSync) return;
      const { scope } = scopedSync;
      const id = favoriteRemovedFromKey(key, scope.userId);
      if (!id) return;
      if (!pendingFavorites(scope).some(edit => edit.id === id && edit.saved)) {
        useAppStore.setState(state => ({ favoriteTeas: state.favoriteTeas.filter(favorite => favorite !== id) }));
      }
      if (fromAnotherTab) refreshList();
      refresh();
    };
    const onLocalRemoval = (event: Event) => onRemoval((event as CustomEvent<string>).detail);
    const onStorage = (event: StorageEvent) => {
      if (event.key === AUTH_TOKEN_STORAGE_KEY || event.key === null) reconcile();
      else onRemoval(event.key, true);
    };
    window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, reconcile);
    window.addEventListener(FAVORITE_REMOVED_EVENT, onLocalRemoval);
    window.addEventListener('storage', onStorage);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', onVisibility);
    reconcile();

    return () => {
      unsubscribe();
      scopedSync?.stop();
      window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, reconcile);
      window.removeEventListener(FAVORITE_REMOVED_EVENT, onLocalRemoval);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAuthenticated, queryClient]);
}

function syncFavorites(scope: FavoriteScope, refreshList: () => void) {
  const controller = new AbortController();
  const { signal } = controller;
  let wantsRead = true;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retryDelay = 1000;

  const isCurrent = () => !signal.aborted && sameScope(scope, currentScope());

  function schedule(delay = 0) {
    if (timer !== undefined) clearTimeout(timer);
    if (!isCurrent() || !navigator.onLine || running) return;
    timer = setTimeout(() => { void run(); }, delay);
  }

  async function run() {
    if (!isCurrent() || !navigator.onLine) return;
    running = true;
    let failed = false;
    let wrote = false;
    if (wantsRead) {
      wantsRead = false;
      try {
        const result = await api.favorites.get(scope, signal);
        if (isCurrent() && Array.isArray(result.favorites)) {
          useAppStore.setState({ favoriteTeas: applyFavoriteEdits(result.favorites, pendingFavorites(scope)) });
        }
      } catch {
        wantsRead = true;
        failed = true;
      }
    }

    try {
      while (isCurrent() && navigator.onLine) {
        const [edit] = pendingFavorites(scope);
        if (!edit) break;
        await api.favorites.set(edit.id, edit.saved, scope, signal);
        wrote = true;
        acknowledgeFavorite(scope, edit);
      }
    } catch {
      failed = true;
    } finally {
      running = false;
      // Your Table and Favourites share one cached list. Refresh once per
      // batch after the worker has accepted the edits, including on retries.
      if (wrote && isCurrent()) refreshList();
      if (failed) {
        schedule(retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30_000);
      } else {
        retryDelay = 1000;
        if (wantsRead || pendingFavorites(scope).length > 0) schedule();
      }
    }
  }

  const pending = pendingFavorites(scope);
  if (pending.length > 0) {
    useAppStore.setState(state => ({ favoriteTeas: applyFavoriteEdits(state.favoriteTeas, pending) }));
  }
  schedule();
  return {
    scope,
    stop() { controller.abort(); if (timer !== undefined) clearTimeout(timer); },
    refresh() { wantsRead = true; schedule(); },
    onEdit() { if (pendingFavorites(scope).length > 0) schedule(); },
  };
}
