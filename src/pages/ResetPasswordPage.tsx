import { useRef, useState, type FormEvent } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { passwordProblem, PASSWORD_HINT } from '../../shared/passwordStrength';
import { authPagePath } from '../lib/authNavigation';
import { PasswordRecovery } from '../components/auth/PasswordRecovery';
import { Button } from '../components/shared/Button';
import { TYPOGRAPHY_CLASSES } from '../designTokens';
import { useHeldTitle } from '../hooks/useHeldTitle';

const inputClass = 'input-field min-h-tap px-3 py-2 text-ui-16';
const labelClass = `${TYPOGRAPHY_CLASSES.label} mb-1 block text-tea-text-sec`;
type Problem = { message: string; field?: 'password' | 'confirmation' };

export default function ResetPasswordPage() {
  useHeldTitle('Reset password · Teajia');
  const [search] = useSearchParams();
  const token = search.get('token') ?? '';
  // A fresh link must not inherit the old one's refusal, password or confirmation.
  return <ResetForm key={token} token={token} returnTo={search.get('returnTo')} />;
}

function ResetForm({ token, returnTo }: { token: string; returnTo: string | null }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState<'ready' | 'saving' | 'expired' | 'done'>('ready');
  const [error, setError] = useState<Problem | null>(null);
  const inFlight = useRef(false);
  const loading = status === 'saving';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !token) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get('password') ?? '');
    const weak = passwordProblem(password);
    if (weak) return setError({ message: weak, field: 'password' });
    if (password !== fields.get('confirmation')) {
      return setError({ message: 'Passwords do not match.', field: 'confirmation' });
    }

    setError(null);
    setStatus('saving');
    inFlight.current = true;
    try {
      await api.auth.resetPassword(token, password);
      setStatus('done');
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && err.message === 'Invalid or expired reset token') {
        setStatus('expired');
        return;
      }
      setStatus('ready');
      setError({
        message: err instanceof Error ? err.message : 'Could not reset your password. Try again.',
        field: err instanceof ApiError && err.data?.code === 'weak_password' ? 'password' : undefined,
      });
    } finally {
      inFlight.current = false;
    }
  }

  const recovery = !token || status === 'expired';
  return (
    <div className="auth-page mx-auto w-full max-w-sm px-5 pt-6 pb-nav-gap sm:pt-10">
      <h1 className={`${TYPOGRAPHY_CLASSES.h2} text-tea-text`}>{status === 'done' ? 'Password reset' : 'Reset password'}</h1>
      {recovery ? (
        <PasswordRecovery onHome={() => navigate('/')}>
          <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-1 text-balance text-tea-text-sec`} role={status === 'expired' ? 'alert' : undefined}>
            {status === 'expired' ? 'This link no longer works. Request a new one by email.' : 'Request a new link by email.'}
          </p>
        </PasswordRecovery>
      ) : status === 'done' ? (
        <>
          <p role="status" className={`${TYPOGRAPHY_CLASSES.bodyLight} mb-5 mt-1 text-tea-text-sec`}>You can now sign in with your new password.</p>
          <Button type="button" fullWidth onClick={() => navigate(authPagePath('signin', returnTo))}>Go to Sign In</Button>
        </>
      ) : (
        <form onSubmit={submit} className="mt-5 space-y-4" aria-busy={loading} onInput={() => setError(null)}>
          <div>
            <label htmlFor="reset-password" className={labelClass}>New password</label>
            <input id="reset-password" type="password" name="password" autoComplete="new-password"
              className={inputClass} required autoFocus readOnly={loading}
              aria-invalid={error?.field === 'password'}
              aria-describedby={error?.field === 'password' ? 'reset-error' : 'reset-hint'} />
            <p id="reset-hint" className="mt-1 text-ui-13 text-tea-text-sec">{PASSWORD_HINT}</p>
          </div>
          <div>
            <label htmlFor="reset-confirm" className={labelClass}>Confirm new password</label>
            <input id="reset-confirm" type="password" name="confirmation" autoComplete="new-password"
              className={inputClass} required readOnly={loading}
              aria-invalid={error?.field === 'confirmation'}
              aria-describedby={error?.field === 'confirmation' ? 'reset-error' : undefined} />
          </div>
          {error && <p id="reset-error" role="alert" className="text-ui-13 text-tea-error">{error.message}</p>}
          <Button type="submit" disabled={loading} fullWidth>{loading ? 'Resetting…' : 'Reset password'}</Button>
        </form>
      )}
    </div>
  );
}
