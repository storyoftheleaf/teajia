import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Icons } from '../components/Icons';
import { api, API_URL, ApiError } from '../lib/api';
import { authPagePath, authReturnTo } from '../lib/authNavigation';
import {
  clearSitOAuthReturn, holdSitOAuthReturn, readSitOAuthReturn, readSitSignInReturn, sitOAuthReturn,
} from '../lib/sitSignInReturn';
import { googleSignInHref } from '../lib/googleSignInNonce';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useHeldTitle } from '../hooks/useHeldTitle';
import { clearInvoiceJoinReturn, invoiceJoinReturn, keepTeaserFor } from '../lib/keepTeaser';
import { KeepTeaserHead } from '../components/auth/KeepTeaserHead';
import { SIGNUP_EMAIL_CONSENT_LABEL } from '../lib/emailConsent';
import { emailConsentApi, holdSignupEmailConsent, useSignupEmailConsent } from '../lib/emailConsentApi';
import { EmailConsentBox } from '../components/shared/EmailConsentBox';
import { GoogleDoor } from '../components/auth/GoogleDoor';

const inputClass = "w-full bg-tea-surface border border-tea-border rounded-md min-h-tap px-3 py-2 text-ui-16 text-tea-text focus:border-tea-gold focus:ring-2 focus:ring-tea-gold/30 focus:outline-none transition-colors placeholder-tea-text-dim";
const labelClass = `${TYPOGRAPHY_CLASSES.label} block text-tea-text-sec mb-1`;

export default function SignInPage() {
  useHeldTitle('Sign in · Teajia');
  const navigate = useNavigate();
  const auth = useAuth();
  const { state } = useLocation() as { state?: { from?: string; sitReturn?: unknown } };
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo');
  const [oauthNonce] = useState(() => crypto.randomUUID());
  // Keep the resolved destination through the redirect render after storage is cleared.
  const sitReturn = useMemo(() => readSitSignInReturn(state?.sitReturn) ?? readSitOAuthReturn(returnTo),
    [state?.sitReturn, returnTo]);
  const sitPath = sitReturn?.path;
  const recapCredential = sitReturn?.afterSitCredential;
  const invoiceReturn = useMemo(() => invoiceJoinReturn(returnTo), [returnTo]);
  const destination = authReturnTo(sitPath, invoiceReturn, returnTo, state?.from);
  const googleReturn = sitPath ? sitOAuthReturn(oauthNonce) : invoiceReturn && returnTo ? returnTo : destination;
  const returnPath = new URL(destination, window.location.origin).pathname;
  const returnHint = returnPath.startsWith('/event/')
    ? 'After signing in, you’ll return to your reservation.'
    : returnPath.startsWith('/admin')
      ? 'After signing in, you’ll return to Manage.'
      : returnPath.startsWith('/account/orders')
        ? 'After signing in, you’ll return to your orders.'
        : returnPath.startsWith('/account/settings')
          ? 'After signing in, you’ll return to Settings.'
          : null;
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  // Sent here by an invoice's "Log in to keep": the page shows the teas, and
  // starts on the emailed code, which signs in a returning person and makes
  // the account for a new one, with one box and no password.
  const [keeping] = useState(() => keepTeaserFor(destination));
  const [passwordMode, setPasswordMode] = useState(!keeping && searchParams.get('method') !== 'code');
  // How the page picks between the two (Adrian, 2026-12-16). It opens on the
  // password from a plain sign-in and on the emailed code from Keep or
  // ?method=code. On the code side the first press asks the worker "password
  // first": an address that already has a password gets the password box and
  // no email, with "Email me a code instead" under it; any other address is
  // sent its code at once, as before.
  const [passwordOffered, setPasswordOffered] = useState(false);
  // A newcomer from an invoice joins here, so the sign-up box comes with them.
  const emailUpdates = useSignupEmailConsent();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [requestRetryable, setRequestRetryable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  // One request per press. `loading` disables the button, but state lands a
  // render late, so a second Enter or a password manager's own submit can slip
  // in before it does. A ref is set the moment the first one starts.
  const inFlight = useRef(false);

  // What is in the boxes when the form is sent, not what React last heard.
  // A password manager can fill an input without an event React listens for,
  // so state keeps whatever was typed before and the request carries that:
  // one refused sign-in, then a second that works once the state catches up.
  // Reading the form itself makes the request match the screen.
  const submitted = (e: React.FormEvent<HTMLFormElement>) => {
    const form = new FormData(e.currentTarget);
    const read = (name: string, fallback: string) => {
      const value = form.get(name);
      return typeof value === 'string' ? value : fallback;
    };
    return { identifier: read('identifier', identifier).trim(), password: read('password', password) };
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotLoading(true);
    try {
      await api.auth.forgotPassword(forgotEmail.trim());
      setForgotSent(true);
    } catch (err: unknown) {
      setForgotError((err as Error)?.message || 'Could not send reset email. Please try again.');
    } finally {
      setForgotLoading(false);
    }
  };

  // Every method completes here; only the caller's destination varies.
  useEffect(() => {
    if (!auth.isAuthenticated) return;
    clearSitOAuthReturn(returnTo);
    clearInvoiceJoinReturn(returnTo);
    navigate(destination, { replace: true, state: recapCredential ? { afterSitCredential: recapCredential } : undefined });
  }, [auth.isAuthenticated, destination, navigate, recapCredential, returnTo]);

  const handlePasswordSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    const entered = submitted(e);
    setIdentifier(entered.identifier);
    setPassword(entered.password);
    inFlight.current = true;
    setError('');
    setLoading(true);
    try {
      await auth.login(entered.identifier, entered.password);
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Sign in failed. Please check your credentials.');
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  const handleCodeRequest = async (e?: React.FormEvent<HTMLFormElement>, codeOnly = false) => {
    e?.preventDefault();
    if (inFlight.current) return;
    const contact = e ? submitted(e).identifier : identifier.trim();
    setIdentifier(contact);
    inFlight.current = true;
    setError('');
    setRequestRetryable(false);
    setLoading(true);
    try {
      const answer = await api.verify.requestCode(contact, 'signin', { passwordFirst: !codeOnly && !passwordOffered });
      if (answer?.password === true) {
        setPasswordOffered(true);
        setPasswordMode(true);
      } else {
        setCodeSent(true);
      }
    } catch (err: unknown) {
      const message = (err as Error)?.message || 'Could not send code. Try again.';
      // Not configured is permanent until the shop sets up email, so the
      // page names the two ways in that do work instead of leaving a dead end.
      const notConfigured = err instanceof ApiError && err.data?.code === 'email_not_configured';
      setError(notConfigured ? `${message} Sign in with your password or Google instead.` : message);
      setRequestRetryable(!(err instanceof ApiError) || err.data?.retryable !== false);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  const handleCodeConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setError('');
    setLoading(true);
    try {
      await auth.signInWithCode(identifier.trim(), code);
      if (keeping) void emailConsentApi.finishSignup(emailUpdates.checked, 'code').catch(() => undefined);
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Incorrect code. Please try again.');
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  return (
    <div className={`w-full max-w-sm mx-auto px-5 ${keeping ? 'pt-4' : 'pt-6'} sm:pt-10 pb-nav-gap auth-page`}>
      {keeping ? <KeepTeaserHead keeping={keeping} className="mb-3" /> : (
      <header className="mb-5">
        <h1 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text`}>Sign in</h1>
        <p className={`${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec mt-1`}>Welcome back.</p>
        {returnHint && <p className="text-ui-12 text-tea-text-sec mt-2">{returnHint}</p>}
      </header>
      )}

      {keeping && <div className="mb-3" data-testid="signin-email-consent">
        <EmailConsentBox id="signin-email-updates" checked={emailUpdates.checked} onChange={emailUpdates.choose} label={SIGNUP_EMAIL_CONSENT_LABEL} />
      </div>}

      <GoogleDoor
        href={googleSignInHref(`${API_URL}/api/auth/google?return=${encodeURIComponent(authPagePath('signin', googleReturn))}`)}
        onClick={() => {
          if (sitReturn) holdSitOAuthReturn(googleReturn, sitReturn);
          if (keeping) holdSignupEmailConsent(emailUpdates.checked);
        }}
      >
        Continue with Google
      </GoogleDoor>
      <div className="my-2.5 flex items-center gap-3" aria-hidden="true">
        <div className="h-px flex-1 bg-tea-border" />
        <span className="text-ui-12 text-tea-text-dim">or</span>
        <div className="h-px flex-1 bg-tea-border" />
      </div>

      <form onSubmit={passwordMode ? handlePasswordSubmit : (codeSent ? handleCodeConfirm : handleCodeRequest)} className="space-y-3" aria-busy={loading}>
        <div>
          {/* From Keep the box names itself, so the form stands one line shorter. */}
          <label className={keeping ? 'sr-only' : labelClass} htmlFor="signin-identifier">{passwordMode && !passwordOffered ? 'Email or Username' : 'Email address'}</label>
          <input
            id="signin-identifier" name="identifier" type={passwordMode ? 'text' : 'email'}
            value={identifier}
            onChange={e => {
              setIdentifier(e.target.value);
              setError('');
              if (codeSent && !passwordMode) { setCodeSent(false); setCode(''); }
              // Another address has not been asked about yet.
              if (passwordOffered) { setPasswordOffered(false); setPasswordMode(false); setPassword(''); }
            }}
            autoComplete={passwordMode ? 'username' : 'email'} autoCapitalize="none" spellCheck={false}
            className={inputClass} placeholder={passwordMode && !passwordOffered ? 'email or username' : keeping ? 'Email address' : 'you@example.com'} required
            aria-invalid={Boolean(error)} aria-describedby={error ? 'signin-error' : undefined}
          />
        </div>
        {passwordMode && (
          <div>
            <label className={labelClass} htmlFor="signin-password">{passwordOffered ? 'Your password for this email' : 'Password'}</label>
            <div className="relative">
              <input
                id="signin-password" name="password" type={showPassword ? 'text' : 'password'} value={password}
                onChange={e => { setPassword(e.target.value); setError(''); }}
                className={`${inputClass} pr-12`} autoComplete="current-password" required autoFocus={passwordOffered}
                aria-invalid={Boolean(error)} aria-describedby={error ? 'signin-error' : undefined}
              />
              <button type="button" onClick={() => setShowPassword(v => !v)}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-tea-text-sec transition-colors hover:text-tea-text"
                aria-label={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? <Icons.EyeSlash className="h-4 w-4" /> : <Icons.Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}
        {!passwordMode && codeSent && (
          <div>
            <label className={labelClass} htmlFor="signin-code">Verification code</label>
            <input id="signin-code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}"
              value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
              className={`${inputClass} text-center tracking-[0.28em]`} placeholder="123456" required autoFocus
              aria-invalid={Boolean(error)} aria-describedby="signin-code-help" />
            <p id="signin-code-help" className="mt-2 text-ui-12 text-tea-text-sec" role="status">Sent to {identifier}. Check spam if it hasn’t arrived.</p>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <button type="button" onClick={() => { setCodeSent(false); setCode(''); setError(''); }}
                className="tap-target min-h-tap text-ui-13 text-tea-text-sec transition-colors hover:text-tea-text">Change email</button>
              <button type="button" onClick={() => { setCode(''); void handleCodeRequest(); }} disabled={loading}
                className="tap-target min-h-tap text-ui-13 text-tea-text-sec transition-colors hover:text-tea-text disabled:opacity-50">Send a new code</button>
            </div>
          </div>
        )}
        {error && (
          <div id="signin-error" role="alert" className="flex items-start gap-2 rounded-md bg-tea-error/5 p-3 text-ui-13 text-tea-error">
            <Icons.AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {!passwordMode && error && !codeSent && requestRetryable && (
          <button type="button" onClick={() => void handleCodeRequest()} disabled={loading}
            className="tap-target min-h-tap text-ui-13 text-tea-text-sec transition-colors hover:text-tea-text">Try again</button>
        )}
        <button type="submit" disabled={loading || (!passwordMode && codeSent && code.length !== 6)}
          className="btn-primary btn-primary-lg flex w-full">
          {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-tea-border border-t-current" aria-hidden="true" />}
          {loading ? (passwordMode || codeSent ? 'Signing in…' : 'Sending code…') : (passwordMode || codeSent ? 'Sign in' : 'Email me a code')}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <button type="button" data-testid="signin-other-way" disabled={loading} onClick={() => {
          setCodeSent(false); setCode(''); setError(''); setForgotOpen(false);
          // Offered the password and wanting the code after all: send it now, to the address already typed.
          if (passwordMode && passwordOffered) { setPasswordMode(false); void handleCodeRequest(undefined, true); return; }
          setPasswordMode(value => !value);
        }} className="tap-target min-h-tap text-ui-13 text-tea-text-sec transition-colors hover:text-tea-text">
          {passwordMode ? (passwordOffered ? 'Email me a code instead' : 'Use email code instead') : 'Use password instead'}
        </button>
        {passwordMode && (
          <button type="button" aria-expanded={forgotOpen} aria-controls="password-recovery" onClick={() => {
            setForgotOpen(v => !v); setForgotError('');
            if (!forgotOpen && !forgotEmail) setForgotEmail(identifier.includes('@') ? identifier.trim() : '');
          }} className="tap-target min-h-tap text-ui-13 text-tea-text-sec transition-colors hover:text-tea-text">Forgot password?</button>
        )}
      </div>

      {passwordMode && forgotOpen && (
        <section id="password-recovery" aria-label="Password recovery" className="mt-2 border-t border-tea-border pt-4">
          {forgotSent ? (
            <div role="status" className="text-ui-13 text-tea-text-sec">
              <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>Check your email</h2>
              <p className="mt-1">If an account exists for that address, we’ve sent a password reset link.</p>
            </div>
          ) : (
            <form onSubmit={handleForgotSubmit} className="space-y-3" aria-busy={forgotLoading}>
              <div>
                <label className={labelClass} htmlFor="recovery-email">Recovery email</label>
                <input id="recovery-email" type="email" value={forgotEmail} onChange={e => { setForgotEmail(e.target.value); setForgotError(''); }}
                  autoComplete="email" className={inputClass} placeholder="you@example.com" required
                  aria-invalid={Boolean(forgotError)} aria-describedby={forgotError ? 'recovery-error' : undefined} />
              </div>
              {forgotError && <p id="recovery-error" role="alert" className="text-ui-13 text-tea-error">{forgotError}</p>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => { setForgotOpen(false); setForgotError(''); }}
                  className="tap-target min-h-tap text-ui-13 text-tea-text-sec transition-colors hover:text-tea-text">Cancel</button>
                <button type="submit" disabled={forgotLoading || !forgotEmail.trim()}
                  className="btn-primary">{forgotLoading ? 'Sending…' : 'Send reset link'}</button>
              </div>
            </form>
          )}
        </section>
      )}
      {/* From Keep the emailed code makes the account, so there is no second door to offer. */}
      {!keeping && <div className="mt-3 border-t border-tea-border pt-2">
        <button type="button" onClick={() => {
          if (sitReturn) holdSitOAuthReturn(googleReturn, sitReturn);
          navigate(authPagePath('signup', googleReturn));
        }}
          className="min-h-tap w-full text-center text-ui-13 text-tea-text-sec transition-colors hover:text-tea-text">
          New to Teajia? <span className="underline decoration-tea-border underline-offset-4">Create an account</span>
        </button>
      </div>}
    </div>
  );
}
