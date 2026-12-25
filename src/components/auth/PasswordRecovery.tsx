import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api } from '../../lib/api';
import { Button } from '../shared/Button';

/** The same private request on sign-in and when an old reset link no longer works. */
export function PasswordRecovery({ open = true, suggestedEmail = '', onCancel, onHome, children }: {
  open?: boolean;
  suggestedEmail?: string;
  onCancel?: () => void;
  onHome?: () => void;
  children?: ReactNode;
}) {
  const [draft, setDraft] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const inFlight = useRef(false);
  const email = draft ?? suggestedEmail;

  async function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const address = String(new FormData(event.currentTarget).get('email') ?? '').trim();
    if (!address) return;
    inFlight.current = true;
    setDraft(address);
    setError('');
    setLoading(true);
    try {
      await api.auth.forgotPassword(address);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email. Please try again.');
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  if (!open) return null;
  const home = onHome && <Button type="button" variant="quiet" onClick={onHome}>Go home</Button>;
  return (
    <section id="password-recovery" aria-label="Password recovery" className={onCancel ? 'mt-2 border-t border-tea-border pt-4' : undefined}>
      {sent ? (
        <>
          <div role="status" className="text-ui-13 text-tea-text-sec">
            <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-tea-text`}>Check your email</h2>
            <p className="mt-1">If an account exists for that address, we’ve sent a password reset link.</p>
          </div>
          {home}
        </>
      ) : (
        <form onSubmit={request} className="space-y-3" aria-busy={loading}>
          {children}
          <div>
            <label className={`${TYPOGRAPHY_CLASSES.label} mb-1 block text-tea-text-sec`} htmlFor="recovery-email">Recovery email</label>
            <input id="recovery-email" name="email" type="email" value={email} readOnly={loading}
              onChange={event => { setDraft(event.target.value); setError(''); }}
              autoComplete="email" className="input-field min-h-tap px-3 py-2 text-ui-16" placeholder="you@example.com" required
              aria-invalid={Boolean(error)} aria-describedby={error ? 'recovery-error' : undefined} />
          </div>
          {error && <p id="recovery-error" role="alert" className="text-ui-13 text-tea-error">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {onCancel && <Button type="button" variant="quiet" onClick={() => { setError(''); onCancel(); }}>Cancel</Button>}
            {home}
            <Button type="submit" disabled={loading || !email.trim()}>{loading ? 'Sending…' : 'Send reset link'}</Button>
          </div>
        </form>
      )}
    </section>
  );
}
