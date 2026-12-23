import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useAuth } from '../hooks/useAuth';
import { authPagePath } from '../lib/authNavigation';
import { ApiError } from '../lib/api';
import { Check } from 'lucide-react';

type Step = 'code' | 'identity';

const CODE_LENGTH = 6;
const TOTAL_STEPS = 2;
const completeCode = (value: string) => value.length === CODE_LENGTH && /^\d+$/.test(value);

function joinFailure(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 409) return 'This email already has an account. Sign in to join the tasting.';
    if (error.status === 403) return 'Use the email you signed in with.';
    if (error.status === 404 || error.status === 410) return 'This code is unavailable. Ask the host for their current code.';
    if (error.status === 400 && error.message === 'Session is full') return 'This tasting is full.';
    if (error.status === 429) return 'Too many attempts. Wait a minute and try again.';
  }
  return 'Couldn’t join the tasting. Check your connection and try again.';
}

function CodeCells({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  const setDigit = (idx: number, digit: string) => {
    const cleaned = digit.replace(/\D/g, '');
    if (completeCode(cleaned)) {
      onChange(cleaned);
      inputs.current[CODE_LENGTH - 1]?.focus();
      return;
    }
    if (digit && !cleaned) return;
    const chars = value.padEnd(CODE_LENGTH, ' ').split('');
    chars[idx] = cleaned.slice(-1) || ' ';
    onChange(chars.join('').trimEnd());
    if (cleaned) inputs.current[idx + 1]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (value[idx]?.trim()) setDigit(idx, '');
      else inputs.current[idx - 1]?.focus();
    }
    if (e.key === 'ArrowLeft' && idx > 0) inputs.current[idx - 1]?.focus();
    if (e.key === 'ArrowRight' && idx < CODE_LENGTH - 1) inputs.current[idx + 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    inputs.current[Math.min(pasted.length, CODE_LENGTH - 1)]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-1 mx-auto max-w-xs" onPaste={handlePaste}>
      {Array.from({ length: CODE_LENGTH }).map((_, i) => (
        <input
          key={i}
          ref={(el) => { inputs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          value={value[i]?.trim() ?? ''}
          onFocus={e => e.currentTarget.select()}
          onChange={(e) => setDigit(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          className="min-w-0 w-full h-12 text-center text-ui-28 bg-transparent border-b border-tea-border focus:border-tea-gold focus:outline-none text-tea-text font-display font-normal tracking-[0.05em] caret-tea-gold"
          aria-label={`Digit ${i + 1}`}
        />
      ))}
    </div>
  );
}

/** The page under its own tab name; it kept Home's. */
export default function JoinPage() {
  return (
    <>
      <Helmet><title>Join a tasting · Teajia</title></Helmet>
      <JoinSteps />
    </>
  );
}

function JoinSteps() {
  const navigate = useNavigate();
  const { code: codeFromUrl } = useParams<{ code?: string }>();
  const { redeemJoinCode, isAuthenticated } = useAuth();

  const [step, setStep] = useState<Step>('code');
  const [code, setCode] = useState((codeFromUrl ?? '').replace(/\D/g, '').slice(0, CODE_LENGTH));
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const joining = useRef(false);
  const [confirmed, setConfirmed] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (codeFromUrl && completeCode(codeFromUrl)) {
      setCode(codeFromUrl);
      setStep('identity');
    }
  }, [codeFromUrl]);

  const goToIdentity = () => {
    if (!completeCode(code)) return;
    setError(null);
    setStep('identity');
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (joining.current || !completeCode(code)) return;
    setError(null);
    if (!firstName.trim()) { setError('First name required'); return; }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) { setError('Enter a valid email'); return; }

    joining.current = true;
    setSubmitting(true);
    try {
      const result = await redeemJoinCode({ code, first_name: firstName.trim(), email: cleanEmail });
      setSessionId(result.session_id);
      setConfirmed(true);
    } catch (err) {
      joining.current = false;
      setError(joinFailure(err));
      setSubmitting(false);
    }
  };

  const emailPreview = (() => {
    const trimmed = email.trim();
    if (!trimmed.includes('@')) return null;
    const [, domain] = trimmed.split('@');
    if (!domain || !domain.includes('.')) return 'Double-check the domain';
    return null;
  })();

  const currentStepNumber = step === 'code' ? 1 : 2;

  // Confirmation state
  if (confirmed && sessionId) {
    return (
      <div className="max-w-md mx-auto px-4 pt-12 pb-nav-gap animate-[fadeIn_0.4s_ease-out]">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-full bg-tea-gold/10 flex items-center justify-center mx-auto mb-5">
            <Check size={28} className="text-tea-gold" />
          </div>
          <h1 className="h2">You're in</h1>
          <p className="subtitle mt-2">Welcome to the tasting, {firstName.trim()}.</p>
        </div>

        <button
          type="button"
          onClick={() => navigate(`/session/${sessionId}`, { replace: true })}
          className="btn-primary btn-primary-lg w-full"
        >
          Enter the Tasting
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 pt-12 pb-nav-gap w-full">
      <p className="text-center label-caps text-tea-text-dim mb-8">
        Step {currentStepNumber} of {TOTAL_STEPS} · Tasting
      </p>

      {step === 'code' && (
        <div>
          <div className="text-center mb-10">
            <h1 className="h2">Enter your code</h1>
            <p className="subtitle mt-2">Six digits from your host.</p>
          </div>

          <CodeCells
            value={code}
            onChange={(v) => { setCode(v); if (error) setError(null); }}
          />

          {error && (
            <p className="mt-6 text-center text-ui-13 text-tea-error">{error}</p>
          )}

          <div className="mt-10 flex justify-center">
            <button
              type="button"
              disabled={!completeCode(code)}
              onClick={goToIdentity}
              className="btn-primary"
            >
              Continue
            </button>
          </div>
          {/* Someone who came here without a code is not left at a closed door. */}
          <p className="mt-8 text-center text-ui-14 text-tea-text-sec">
            No code?{' '}
            <Link to="/events" className="text-tea-text underline decoration-tea-border underline-offset-4 hover:text-tea-gold-lt">See the tables</Link>
          </p>
        </div>
      )}

      {step === 'identity' && (
        <form onSubmit={submit} aria-busy={submitting}>
          <div className="text-center mb-8">
            <h1 className="h2">Your name</h1>
            <p className="subtitle mt-2">
              Code <span className="text-tea-text not-italic">{code}</span>
            </p>
          </div>

          <div className="space-y-6">
            <label className="block">
              <span className="block label-caps text-tea-text-sec mb-1.5">First name</span>
              <input
                autoFocus
                type="text"
                autoComplete="given-name"
                disabled={submitting}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full bg-transparent border-b border-tea-border focus:border-tea-gold focus:outline-none py-2 text-tea-text text-ui-17"
              />
            </label>

            <label className="block">
              <span className="block label-caps text-tea-text-sec mb-1.5">Email</span>
              <input
                type="email"
                disabled={submitting}
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value.toLowerCase())}
                className="w-full bg-transparent border-b border-tea-border focus:border-tea-gold focus:outline-none py-2 text-tea-text text-ui-17 lowercase"
              />
              {emailPreview && (
                <span className="mt-2 block text-ui-12 text-tea-text-dim">{emailPreview}</span>
              )}
            </label>

            <p className="text-ui-12 text-tea-text-dim">
              We will save your notes to this email so you can come back to them later.
            </p>
          </div>

          {error && (
            <p role="alert" className="mt-6 text-center text-ui-13 text-tea-error">{error}</p>
          )}

          <div className="mt-10 flex justify-between items-center gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => { setError(null); setStep('code'); }}
              className="px-3 py-2 text-xs text-tea-text-sec hover:text-tea-text transition-colors"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={submitting || !firstName.trim() || !email.includes('@')}
              className="btn-primary"
            >
              {submitting ? 'Joining…' : 'Join the Tasting'}
            </button>
          </div>

          {!isAuthenticated && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => navigate(authPagePath('signin', `/join/${code}`))}
              className="mt-8 mx-auto block link-text tap-target hover:opacity-80 transition-opacity"
            >
              Already on Teajia? Sign in
            </button>
          )}
        </form>
      )}
    </div>
  );
}
