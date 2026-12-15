// Whether anything waits on the signed-in person (worker/src/myNeedsYou.ts),
// for the dot on the person icon. Adrian, 2026-12-15: "inside the app you
// should get alerts right away". Read every half minute while the page is in
// view, and again on coming back to it; the same answer feeds Your Table.
import { useQuery } from '@tanstack/react-query';
import { MY_NEEDS_YOU_KEY } from '../lib/myNeedsYouTypes';
import { fetchMyNeedsYou } from '../lib/myNeedsYouApi';
import { hasToken } from '../lib/api';
import { useAuth } from './useAuth';

export const NEEDS_YOU_POLL_MS = 30_000;

/** The one read of what waits on the person; Your Table's Needs you and the dot share it. */
export function useMyNeedsYou() {
  const { user, isSessionReady } = useAuth();
  return useQuery({
    queryKey: MY_NEEDS_YOU_KEY,
    queryFn: fetchMyNeedsYou,
    enabled: Boolean(user) && isSessionReady && hasToken(),
    refetchInterval: NEEDS_YOU_POLL_MS,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
    retry: false,
  });
}

export function useNeedsYouWaiting(): boolean {
  const { data } = useMyNeedsYou();
  return (data?.waiting ?? 0) > 0;
}
