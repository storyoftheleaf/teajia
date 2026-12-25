import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { authPagePath, authReturnTo } from '../lib/authNavigation';
import { clearSitOAuthReturn, readSitOAuthReturn } from '../lib/sitSignInReturn';
import { googleSignInHref } from '../lib/googleSignInNonce';
import { Icons } from '../components/Icons';
import { passwordProblem, PASSWORD_HINT, PASSWORD_MIN_LENGTH } from '../../shared/passwordStrength';
import { API_URL, clearPendingSignup, restorePendingSignup, type PendingSignup } from '../lib/api';
import { useHeldTitle } from '../hooks/useHeldTitle';
import { clearInvoiceJoinReturn, invoiceJoinReturn, keepTeaserFor } from '../lib/keepTeaser';
import { KeepTeaserHead } from '../components/auth/KeepTeaserHead';
import { SIGNUP_EMAIL_CONSENT_LABEL } from '../lib/emailConsent';
import { holdSignupEmailConsent, useSignupEmailConsent } from '../lib/emailConsentApi';
import { SHOWN_NAME_LABEL } from '../lib/shownName';
import { EmailConsentBox } from '../components/shared/EmailConsentBox';
import { GoogleDoor } from '../components/auth/GoogleDoor';
import { inputClass } from '../components/auth/inputClass';

const labelClass = "block label-caps text-tea-text-sec mb-1";

export default function SignUpPage() {
  useHeldTitle('Create an account · Teajia');
  const navigate = useNavigate();
  const auth = useAuth();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo');
  const sitReturn = readSitOAuthReturn(returnTo);
  const invoiceReturn = invoiceJoinReturn(returnTo);
  const destination = authReturnTo(sitReturn?.path, invoiceReturn, returnTo);
  const signInPath = authPagePath('signin', sitReturn || invoiceReturn ? returnTo : destination);
  // Sent here by an invoice's Keep: the page shows the teas being kept.
  const [keeping] = useState(() => keepTeaserFor(destination));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [whatOpen, setWhatOpen] = useState(false);
  const [pendingSignup, setPendingSignup] = useState<PendingSignup | null>(() => restorePendingSignup());
  const [verificationCode, setVerificationCode] = useState('');
  const [isEditingSignup, setIsEditingSignup] = useState(false);
  const [verificationExpired, setVerificationExpired] = useState(() => Boolean(pendingSignup && pendingSignup.expiresAt <= Date.now()));
  const [codeResent, setCodeResent] = useState(false);
  const [verificationFailures, setVerificationFailures] = useState(0);
  const { checked: emailUpdates, choose: chooseEmailUpdates } = useSignupEmailConsent();
  const [firstNameShown, setFirstNameShown] = useState(false);

  useEffect(() => {
    if (!pendingSignup) return;
    const remaining = pendingSignup.expiresAt - Date.now();
    if (remaining <= 0) {
      setVerificationExpired(true);
    } else {
      setVerificationExpired(false);
    }
    const expiryTimer = remaining > 0 ? window.setTimeout(() => {
      setVerificationExpired(true);
    }, remaining) : undefined;
    const recoveryTimer = window.setTimeout(() => {
      clearPendingSignup();
      setPendingSignup(null);
      setVerificationCode('');
    }, Math.max(0, pendingSignup.recoverableUntil - Date.now()));
    return () => {
      if (expiryTimer) window.clearTimeout(expiryTimer);
      window.clearTimeout(recoveryTimer);
    };
  }, [pendingSignup]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const weak = passwordProblem(password, { email, name });
    if (weak) { setError(weak); return; }
    setLoading(true);
    try {
      const pending = await auth.signup(email, password, name, null, emailUpdates, firstNameShown);
      setPendingSignup(pending);
      setVerificationCode('');
      setIsEditingSignup(false);
      setVerificationFailures(0);
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Account creation failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingSignup || verificationCode.length !== 6 || verificationExpired || verificationFailures >= 3) return;
    setError('');
    setLoading(true);
    try {
      await auth.verifySignup(pendingSignup, verificationCode);
      clearSitOAuthReturn(returnTo);
      clearInvoiceJoinReturn(returnTo);
      navigate(destination, { replace: true, state: sitReturn?.afterSitCredential
        ? { afterSitCredential: sitReturn.afterSitCredential } : undefined });
    } catch (err: unknown) {
      setVerificationFailures(count => count + 1);
      setError((err as Error)?.message || 'Verification failed. Check the code and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendSignup = async () => {
    if (!pendingSignup) return;
    setError('');
    setCodeResent(false);
    setLoading(true);
    try {
      const rotated = await auth.resendSignup(pendingSignup);
      setPendingSignup(rotated);
      setVerificationCode('');
      setVerificationFailures(0);
      setVerificationExpired(false);
      setCodeResent(true);
    } catch (err: unknown) {
      setError((err as Error)?.message || 'A new code could not be sent. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (pendingSignup && !isEditingSignup) {
    return (
      <div className="max-w-md mx-auto px-4 pt-12 pb-nav-gap-lg auth-page">
        <div className="text-center mb-8">
          <p className="label-caps text-tea-gold mb-2">One last step</p>
          <h1 className="h2">Check your email</h1>
          <p id="signup-code-help" className="subtitle mt-2">
            Enter the six-digit code sent to <span className="text-tea-text">{pendingSignup.email}</span>.
          </p>
        </div>
        <form onSubmit={handleVerifySignup} className="space-y-4">
          <div>
            <label htmlFor="signup-verification-code" className={labelClass}>Verification code</label>
            <input
              id="signup-verification-code"
              type="text"
              value={verificationCode}
              onChange={e => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className={`${inputClass} text-center tracking-[0.35em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              aria-describedby="signup-code-help"
              autoFocus
              required
            />
          </div>
          {error && <p role="alert" className="text-ui-12 text-tea-gold">{error}</p>}
          {(verificationExpired || verificationFailures >= 3) && (
            <p aria-live="polite" className="text-ui-12 text-tea-text-sec">
              {verificationExpired ? 'This code expired.' : 'That code can no longer be tried.'} Request a new code to continue.
            </p>
          )}
          <button
            type="submit"
            disabled={loading || verificationCode.length !== 6 || verificationExpired || verificationFailures >= 3}
            className="btn-primary w-full"
          >
            {loading ? 'Verifying…' : 'Verify email'}
          </button>
          <button
            type="button"
            onClick={() => void handleResendSignup()}
            disabled={loading}
            className="w-full py-2 text-ui-13 text-tea-text-sec hover:text-tea-text transition-colors"
          >
            Resend code
          </button>
          {codeResent && <p role="status" className="text-center text-ui-13 text-tea-text">A new code is on its way. The last one no longer works.</p>}
          <button
            type="button"
            onClick={() => { setEmail(pendingSignup.email); setIsEditingSignup(true); setError(''); }}
            className="w-full py-2 text-ui-13 text-tea-text-sec hover:text-tea-text transition-colors"
          >
            Edit email
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className={`max-w-md mx-auto px-4 ${keeping ? 'pt-4 sm:pt-10' : 'pt-6 sm:pt-12'} pb-nav-gap-lg auth-page`}>
      {keeping ? (
        <KeepTeaserHead keeping={keeping} />
      ) : (
      <div className="text-center mb-4">
        <p className="label-caps text-tea-gold mb-2">Teajia</p>
        <h1 className="h2">Join Teajia</h1>
        <p className="subtitle mt-2">Create your account to begin.</p>

        <button
          type="button"
          onClick={() => setWhatOpen(v => !v)}
          className="mt-1 inline-flex min-h-[40px] items-center gap-1 text-ui-11 text-tea-text-dim hover:text-tea-text-sec transition-colors"
        >
          <Icons.Info className="w-3.5 h-3.5" />
          What is Teajia?
          <Icons.ChevronDown className={`w-3 h-3 transition-transform duration-200 ${whatOpen ? 'rotate-180' : ''}`} />
        </button>
        {whatOpen && (
          <p className="mt-2 max-w-xs mx-auto text-ui-12 text-tea-text-sec leading-relaxed font-body italic">
            A curated tea platform, sourcing, education, and private sessions. Every order is a personal conversation; every cup has a story.
          </p>
        )}
      </div>
      )}

      <div className="mb-3" data-testid="signup-email-consent">
        <EmailConsentBox id="signup-email-updates" checked={emailUpdates} onChange={chooseEmailUpdates} label={SIGNUP_EMAIL_CONSENT_LABEL} />
        <EmailConsentBox id="signup-shown-name" checked={firstNameShown} onChange={setFirstNameShown} label={SHOWN_NAME_LABEL} />
      </div>

      {API_URL && (
        <div className="mb-3">
          <GoogleDoor
            href={googleSignInHref(`${API_URL}/api/auth/google?return=${encodeURIComponent(signInPath)}`)}
            onClick={() => holdSignupEmailConsent(emailUpdates, firstNameShown)}
          >
            Continue with Google
          </GoogleDoor>

          <div className="flex items-center gap-3 mt-3">
            <div className="flex-1 h-px bg-tea-border" />
            <span className="text-ui-11 uppercase tracking-[0.22em] text-tea-text-dim">Or</span>
            <div className="flex-1 h-px bg-tea-border" />
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="signup-name" className={labelClass}>Name</label>
          <input
            id="signup-name"
            autoComplete="name"
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            className={inputClass}
            placeholder="your name"
            required
            autoFocus
          />
        </div>

        <div>
          <label htmlFor="signup-email" className={labelClass}>Email</label>
          <input
            id="signup-email"
            autoComplete="email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className={inputClass}
            placeholder="your email"
            required
          />
        </div>

        <div>
          <label htmlFor="signup-password" className={labelClass}>Password</label>
          <div className="relative">
            <input
              id="signup-password"
              autoComplete="new-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              className={`${inputClass} pr-10`}
              placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(v => !v)}
              className="tap-target absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-tea-text-sec hover:text-tea-text transition-colors"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <Icons.EyeSlash className="w-4 h-4" /> : <Icons.Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-ui-12 text-tea-text-dim mt-1">{PASSWORD_HINT}</p>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 p-3 rounded-md bg-tea-error/5 border border-tea-error/20">
            <Icons.AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-tea-error" />
            <span className="text-ui-12 text-tea-error">{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-primary btn-primary-lg w-full"
        >
          {loading ? (
            <div className="w-4 h-4 border-2 border-tea-bg/30 border-t-tea-bg rounded-full animate-spin" />
          ) : (
            'Create account'
          )}
        </button>
      </form>

      <div className="mt-4 text-center">
        {pendingSignup && isEditingSignup && (
          <button
            type="button"
            onClick={() => { setIsEditingSignup(false); setError(''); }}
            className="block w-full mb-4 text-ui-13 text-tea-text-sec hover:text-tea-text transition-colors"
          >
            Back to verification
          </button>
        )}
        <button
          onClick={() => navigate(signInPath)}
          className="link-text py-3 -my-3 hover:opacity-80 transition-opacity"
        >
          Already have an account? Sign in
        </button>
      </div>
    </div>
  );
}
