import { useState, useEffect, useCallback } from 'react';
import {
  api,
  AUTH_TOKEN_CHANGED_EVENT,
  AUTH_TOKEN_STORAGE_KEY,
  setToken,
  clearToken,
  hasToken,
  hydrateAccountStateFromToken,
  SESSION_EXPIRED_EVENT,
  shouldProactivelyRefreshToken,
  isTokenExpired,
  ensureTokenRefreshed,
  clearPendingSignup,
  getTokenClaims,
  observeExternalAuthChange,
  type PendingSignup,
} from '../lib/api';
import { useAppStore, type AuthUser } from '../lib/store';
import { finishHeldSignupEmailConsent } from '../lib/emailConsentApi';

export type { AuthUser };

type SessionResponse = Awaited<ReturnType<typeof api.auth.me>>;

// useAuth is mounted by the app shell, sidebar, bottom navigation, and account
// surfaces. Their mount effects used to call /api/auth/me independently. Share
// one bootstrap request for the lifetime of the current page/token so entering
// Admin cannot fan a single session check into several Worker invocations.
let sessionBootstrapPromise: Promise<SessionResponse> | null = null;

function getSessionBootstrap(): Promise<SessionResponse> {
  if (!sessionBootstrapPromise) {
    sessionBootstrapPromise = (async () => {
      if (shouldProactivelyRefreshToken()) await ensureTokenRefreshed();
      return api.auth.me();
    })().catch(error => {
      // A transient failure must remain retryable later.
      sessionBootstrapPromise = null;
      throw error;
    });
  }
  return sessionBootstrapPromise;
}

function resetSessionBootstrap() {
  sessionBootstrapPromise = null;
}

function sessionActor() {
  const claims = getTokenClaims();
  if (!claims) return null;
  const memberships = Array.isArray(claims.memberships) ? claims.memberships : [];
  return {
    userId: claims.sub,
    accountId: claims.active_account_id ?? null,
    role: claims.role,
    access: JSON.stringify([
      claims.platform_role ?? null,
      memberships.map(member => [member.account_id, member.role, [...(member.bundles ?? [])].sort()]),
    ]),
  };
}

function isSameSessionActor(actor: ReturnType<typeof sessionActor>): boolean {
  const current = sessionActor();
  return !!actor && !!current && current.userId === actor.userId && current.accountId === actor.accountId;
}

// The single session boundary for password, code, Google, signup and joins.
function establishSession(token: string) {
  setToken(token);
  resetSessionBootstrap();
  const claims = hydrateAccountStateFromToken();
  const store = useAppStore.getState();
  store.setAuthUser(claims ? {
    email: claims.email, username: claims.username ?? null, name: claims.name, role: claims.role,
  } : null);
  store.setIsSessionReady(true);
}

// Hydrate account scope, platform role, and auth user from local JWT claims once, on module load. This runs
// before any component mounts, so every `useAuth()` call sees the same
// initial state, fixes the per-component useState hydration race that
// hid the admin sidebar nav on first render after login.
(() => {
  const store = useAppStore.getState();
  const claims = hydrateAccountStateFromToken();
  if (claims && !store.authUser) {
    store.setAuthUser({
      email: claims.email,
      username: claims.username ?? null,
      name: claims.name,
      role: claims.role,
    });
  }
  if (!claims) {
    if (store.activeUserId) store.clearAccountState();
    store.setIsSessionReady(true);
  }
})();

/** Keeps the app shell aligned with the shared browser credential. */
export function useSharedAuthSession(clearPrivateQueries: () => void) {
  useEffect(() => {
    let previousActor = sessionActor();
    const applySession = (external: boolean) => {
      const actor = sessionActor();
      const personChanged = previousActor?.userId !== actor?.userId;
      const roleChanged = previousActor?.role !== actor?.role;
      const unchanged = !personChanged && !roleChanged && previousActor?.accountId === actor?.accountId
        && previousActor?.access === actor?.access;
      previousActor = actor;
      if (unchanged) return;

      resetSessionBootstrap();
      clearPrivateQueries();
      if (!external) return; // Local sign-in and sign-out already update the store.

      const store = useAppStore.getState();
      if (!actor) {
        store.clearAccountState();
        store.setAuthUser(null);
      } else {
        const claims = hydrateAccountStateFromToken();
        if (claims && (personChanged || roleChanged || !store.authUser)) {
          store.setAuthUser({
            ...(!personChanged ? store.authUser : null),
            email: claims.email, username: claims.username ?? null, name: claims.name, role: claims.role,
          });
        }
      }
      store.setIsSessionReady(true);
    };

    const onLocalToken = () => applySession(false);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_TOKEN_STORAGE_KEY && event.key !== null) return;
      observeExternalAuthChange();
      applySession(true);
    };
    window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, onLocalToken);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, onLocalToken);
      window.removeEventListener('storage', onStorage);
    };
  }, [clearPrivateQueries]);
}

interface UseAuthReturn {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  /** True once the on-mount session check (api.auth.me) has completed, or immediately
   *  if there was no token to check. Use this to gate sync hooks so they don't fire
   *  authenticated API calls before the server has validated the stored token. */
  isSessionReady: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string, username?: string | null, emailUpdates?: boolean) => Promise<PendingSignup>;
  verifySignup: (pending: PendingSignup, code: string) => Promise<void>;
  resendSignup: (pending: PendingSignup) => Promise<PendingSignup>;
  redeemJoinCode: (data: { code: string; first_name: string; email: string }) => Promise<{ session_id: string; session_title: string | null; is_new_user: boolean }>;
  logout: () => void;
  checkSession: () => Promise<void>;
  completeSignIn: (token: string) => void;
  signInWithCode: (contact: string, code: string) => Promise<void>;
}

export function useAuth(): UseAuthReturn {
  // Shared via Zustand, every component sees the same user/session state.
  // Selectors (not destructure of getState) so updates trigger re-renders.
  const user = useAppStore(s => s.authUser);
  const isSessionReady = useAppStore(s => s.isSessionReady);
  const setUser = useAppStore(s => s.setAuthUser);
  const setIsSessionReady = useAppStore(s => s.setIsSessionReady);
  const [isLoading, setIsLoading] = useState(false);

  const checkSession = useCallback(async () => {
    if (!hasToken()) {
      setUser(null);
      setIsSessionReady(true);
      return;
    }
    const actor = sessionActor();
    try {
      setIsLoading(true);
      const data = await api.auth.me();
      if (isSameSessionActor(actor)) {
        setUser({ email: data.email, username: data.username ?? null, name: data.name, role: data.role, phone: data.phone ?? null, canCreateCollections: Boolean(data.can_create_collections) });
      }
    } catch (err: any) {
      // Only clear the session when the server explicitly rejected the token.
      // Transient issues (offline, CORS hiccup, timeout, 5xx) used to boot
      // the user out here, now we keep the local session and let
      // handleResponse's silent-refresh flow decide. The SESSION_EXPIRED
      // event is what actually triggers clearing, centrally.
      const msg = typeof err?.message === 'string' ? err.message : '';
      const explicitAuthFailure = /\b(401|unauthorized|invalid token|expired)\b/i.test(msg);
      if (explicitAuthFailure && isSameSessionActor(actor)) {
        clearToken();
        setUser(null);
      }
      // Otherwise keep the current user, the token is still there and
      // another sync/api call may succeed once the network recovers.
    } finally {
      setIsLoading(false);
      // Always mark session as ready once the check completes, regardless of
      // outcome. Sync hooks can now safely fire.
      if (isSameSessionActor(actor)) setIsSessionReady(true);
    }
  }, []);

  const completeSignIn = useCallback((token: string) => {
    establishSession(token);
    // Google sign-in ends here: the sign-up page's email box, if it was left.
    finishHeldSignupEmailConsent();
    setIsSessionReady(false);
    void checkSession();
  }, [checkSession]);

  const signInWithCode = useCallback(async (contact: string, code: string) => {
    const result = await api.verify.confirmCode(contact, code, 'signin');
    if (!result?.token) throw new Error('Sign in could not be completed. Please request a new code.');
    establishSession(result.token);
  }, []);

  // Check session on mount if we have a token.
  //
  // If the token is within the refresh threshold (e.g., user hasn't opened
  // the app for a couple of weeks on a 30-day token), fire a silent refresh
  // first so we never hit the server with a soon-to-expire token.
  useEffect(() => {
    if (!hasToken()) return;
    const actor = sessionActor();
    let cancelled = false;
    (async () => {
      try {
        setIsLoading(true);
        const data = await getSessionBootstrap();
        if (!cancelled && isSameSessionActor(actor)) {
          setUser({ email: data.email, username: data.username ?? null, name: data.name, role: data.role, phone: data.phone ?? null, canCreateCollections: Boolean(data.can_create_collections) });
        }
      } catch (err: any) {
        const msg = typeof err?.message === 'string' ? err.message : '';
        if (isSameSessionActor(actor) && /\b(401|unauthorized|invalid token|expired)\b/i.test(msg)) {
          clearToken();
          setUser(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
        if (!cancelled && isSameSessionActor(actor)) setIsSessionReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // When the tab returns from background, check the session. Mobile browsers
  // pause JS for long periods, this catches tokens that rolled through the
  // refresh window while the tab was asleep so the user never sees a 401.
  // Also handles the edge case where the token crossed its exp boundary while
  // the tab was hidden (shouldProactivelyRefreshToken returns false once exp
  // has passed because secondsLeft <= 0, so we explicitly check isTokenExpired too).
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (!hasToken()) return;
      if (isTokenExpired() || shouldProactivelyRefreshToken()) {
        void ensureTokenRefreshed();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Clear React auth state when a 401 triggers session expiry
  useEffect(() => {
    const handleSessionExpired = () => {
      resetSessionBootstrap();
      useAppStore.getState().clearAccountState();
      setUser(null);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const result = await api.auth.login(identifier, password);
    establishSession(result.token);
  }, []);

  const signup = useCallback(async (email: string, password: string, name: string, username?: string | null, emailUpdates?: boolean) => {
    return api.auth.signup(email, password, name, username, emailUpdates);
  }, []);

  const verifySignup = useCallback(async (pending: PendingSignup, code: string) => {
    const result = await api.auth.verifySignup(pending, code);
    establishSession(result.token);
    clearPendingSignup();
  }, []);

  const resendSignup = useCallback(async (pending: PendingSignup) => api.auth.resendSignup(pending), []);

  const redeemJoinCode = useCallback(async (data: { code: string; first_name: string; email: string }) => {
    const result = await api.auth.redeemJoinCode(data);
    establishSession(result.token);
    return {
      session_id: result.session_id as string,
      session_title: (result.session_title ?? null) as string | null,
      is_new_user: Boolean(result.is_new_user),
    };
  }, []);

  const logout = useCallback(() => {
    resetSessionBootstrap();
    clearToken();
    useAppStore.getState().clearAccountState();
    setUser(null);
  }, []);

  return {
    user,
    isAuthenticated: !!user,
    isAdmin: user?.role === 'admin' || user?.role === 'owner',
    isLoading,
    isSessionReady,
    login,
    signup,
    verifySignup,
    resendSignup,
    redeemJoinCode,
    logout,
    checkSession,
    completeSignIn,
    signInWithCode,
  };
}
