// The pour invite (Adrian, 2026-12-13, look A, "the card stack"): someone a
// host asked opens their own link. "You're invited to share your teas with
// us. Will you join?" The gathering in a few small cards (day and place, how
// it runs, to bring a tea they love), then the reply: the hours they
// will be there, locked in ("I'll be there sometime from 3 to 6"), never only
// "when I'm free"; anything they need; an email and its code, which makes the
// account. The invite only confirms. Setting up their place comes after.
// Server: worker/src/gatheringPourers.ts.
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/shared/Button';
import { GatheringTimingShown } from '../components/host/tableCard/GatheringTiming';
import { useAuth } from '../hooks/useAuth';
import { api, hasToken } from '../lib/api';
import { mediaUrl } from '../lib/mediaUrl';
import { clockWords, dayWords } from '../lib/tableWords';
import type { PourInvite } from '../lib/hostingApi';
import { teaSpacePath } from './teaHouses/teaSpacePath';

const inviteKey = (token: string) => ['pour-invite', token] as const;
const card = 'rounded-card border border-tea-border bg-tea-surface p-4';
const label = 'label-caps text-tea-text-dim';
const field = 'btn-field block min-h-tap w-full min-w-0 font-sans tabular-nums';

/** Where a pourer's hours start and end before they change them: the whole of a timetable, nothing yet for free flow. */
export function firstWindow(invite: Pick<PourInvite, 'timing_kind' | 'start' | 'until' | 'pourers_by' | 'answer'>): { from: string; until: string } {
  if (invite.answer?.arrive_from && invite.answer.arrive_until) return { from: invite.answer.arrive_from, until: invite.answer.arrive_until };
  if (invite.timing_kind === 'timetable') return { from: invite.pourers_by ?? invite.start, until: invite.until ?? '' };
  return { from: '', until: '' };
}

/** Why a window cannot be sent yet, or null when it can. */
export function windowProblem(from: string, until: string, close: string | null): string | null {
  if (!from || !until) return 'Choose when you’ll be there.';
  if (until <= from) return 'You leave after you arrive.';
  if (close && from >= close) return `It closes at ${clockWords(close)}.`;
  return null;
}

export default function PourInvitePage() {
  const { token = '' } = useParams();
  const { isSessionReady } = useAuth();
  const read = useQuery({
    queryKey: inviteKey(token),
    queryFn: () => api.tables.pourInvite(token),
    enabled: Boolean(token) && (!hasToken() || isSessionReady),
    retry: false,
  });
  let content;
  if (read.isPending) content = <p className="font-body text-ui-14 text-tea-text-sec" role="status">Opening your invite…</p>;
  else if (read.isError || !read.data) content = <Closed words="This invite is no longer open. Ask the host for a new one." />;
  else content = <Invite token={token} invite={read.data.invite} />;
  return <main className="mx-auto w-full max-w-md px-4 pb-nav-gap pt-6" data-testid="pour-invite">{content}</main>;
}

function Closed({ words }: { words: string }) {
  return (
    <div className={card}>
      <p className="font-body text-ui-15 text-tea-text">{words}</p>
      <Link to="/" className="tap-target mt-2 inline-flex font-sans text-ui-13 text-tea-readgold underline underline-offset-4">Teajia</Link>
    </div>
  );
}

function Invite({ token, invite }: { token: string; invite: PourInvite }) {
  const [changing, setChanging] = useState(false);
  if (invite.over) return <Closed words="This gathering has passed." />;
  const joined = invite.status === 'yes' && invite.answered_by_you;
  return (
    <div className="space-y-3">
      {invite.photo && <img src={mediaUrl(invite.photo)} alt="" className="h-40 w-full rounded-card object-cover" />}
      <header className="pt-1">
        {invite.host && (
          <p className="label-caps text-tea-gold">
            From {invite.host_slug
              ? <Link to={`/people/${encodeURIComponent(invite.host_slug)}`} className="tap-target underline underline-offset-4">{invite.host}</Link>
              : invite.host}
          </p>
        )}
        <h1 className="mt-1 font-body text-ui-20 leading-snug text-tea-text">
          {joined
            ? `Thank you${invite.invited_name ? `, ${invite.invited_name}` : ''}. You’re sharing your teas with us.`
            : `${invite.invited_name ? `${invite.invited_name}, you’re` : 'You’re'} invited to share your teas with us. Will you join?`}
        </h1>
        <p className="mt-2 font-body text-ui-15 text-tea-text">
          {invite.slug
            ? <Link to={`/event/${encodeURIComponent(invite.slug)}`} className="tap-target underline underline-offset-4" data-testid="pour-gathering">{invite.title}</Link>
            : invite.title}
        </p>
        {invite.words && <p className="font-body text-ui-14 italic text-tea-text-sec">{invite.words}</p>}
      </header>
      <section className={`${card} grid grid-cols-2 gap-3`} aria-label="When and where">
        <div><p className={label}>Day</p><p className="mt-1 font-body text-ui-14 text-tea-text">{dayWords(invite.date)}</p></div>
        <div>
          <p className={label}>Place</p>
          <p className="mt-1 font-body text-ui-14 text-tea-text">
            {invite.space
              ? <Link to={teaSpacePath(invite.space.id)} className="tap-target underline underline-offset-4">{invite.space.name}</Link>
              : invite.area ?? 'The host will tell you'}
          </p>
        </div>
      </section>
      {invite.timing_kind && invite.until ? (
        <GatheringTimingShown flow={invite.timing_kind} start={invite.start} until={invite.until} moments={invite.moments} pourer pourersBy={invite.pourers_by} />
      ) : (
        <section className={card} aria-label="When it begins">
          <p className={label}>Begins</p>
          <p className="mt-1 font-sans text-ui-14 tabular-nums text-tea-text">{clockWords(invite.start)}</p>
        </section>
      )}
      <section className={card} aria-label="Your teas">
        <p className="font-body text-ui-15 text-tea-text">Bring a tea you love.</p>
        <p className="mt-1 font-body text-ui-14 text-tea-text-sec">Guests will see what you poured, and its story stays with the gathering. After your yes you’ll have your own place on Teajia to keep your teas in.</p>
      </section>
      {joined && !changing
        ? <Joined invite={invite} onChange={() => setChanging(true)} />
        : <Reply token={token} invite={invite} onDone={() => setChanging(false)} />}
    </div>
  );
}

function Joined({ invite, onChange }: { invite: PourInvite; onChange: () => void }) {
  const from = invite.answer?.arrive_from;
  const until = invite.answer?.arrive_until;
  return (
    <section className={`${card} space-y-3`} aria-label="Your reply" data-testid="pour-joined">
      <p className="font-body text-ui-15 text-tea-text">
        You’re joining{from && until ? <>, there from <span className="font-sans tabular-nums">{clockWords(from)}</span> to <span className="font-sans tabular-nums">{clockWords(until)}</span></> : null}.
      </p>
      <p className="font-body text-ui-14 text-tea-text-sec">Next, add a tea you’ll pour. One name is enough to begin; a photo and a few words can come later.</p>
      <div className="flex flex-wrap gap-2">
        <Link to="/account/cellar?add=1" className="btn-primary">Add a tea</Link>
        <Link to="/account" className="btn-secondary">Your Table</Link>
      </div>
      <button type="button" className="tap-target font-sans text-ui-12 text-tea-text-sec underline underline-offset-4" onClick={onChange}>Change my hours</button>
    </section>
  );
}

function Reply({ token, invite, onDone }: { token: string; invite: PourInvite; onDone: () => void }) {
  const queryClient = useQueryClient();
  const auth = useAuth();
  const signedIn = Boolean(auth.user);
  const first = firstWindow(invite);
  const [from, setFrom] = useState(first.from);
  const [until, setUntil] = useState(first.until);
  const [needs, setNeeds] = useState(invite.answer?.needs ?? '');
  const [name, setName] = useState(auth.user?.name || invite.invited_name || '');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState('');
  const problem = windowProblem(from, until, invite.until);

  const keep = (answer: { invite: PourInvite }) => { queryClient.setQueryData(inviteKey(token), { invite: answer.invite }); onDone(); };
  const yes = useMutation({
    mutationFn: async () => {
      if (!signedIn) {
        if (!codeSent) {
          await api.verify.requestCode(email.trim(), 'signin');
          setCodeSent(true);
          return null;
        }
        await auth.signInWithCode(email.trim(), code.trim());
      }
      return api.tables.answerPourInvite(token, { answer: 'yes', arrive_from: from, arrive_until: until, needs: needs.trim() || undefined, name: name.trim() || undefined });
    },
    retry: false,
    onMutate: () => setError(''),
    onSuccess: answer => { if (answer) keep(answer); },
    onError: (err: unknown) => setError((err as Error)?.message || 'That didn’t go through. Try again.'),
  });
  const no = useMutation({
    mutationFn: () => api.tables.answerPourInvite(token, { answer: 'no' }),
    retry: false,
    onSuccess: keep,
    onError: (err: unknown) => setError((err as Error)?.message || 'That didn’t go through. Try again.'),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!problem && !yes.isPending) yes.mutate();
  };
  if (invite.status === 'no' && !yes.isPending) {
    return (
      <section className={card} aria-label="Your reply" data-testid="pour-declined">
        <p className="font-body text-ui-15 text-tea-text">Not this time. Thank you for letting {invite.host ?? 'the host'} know.</p>
      </section>
    );
  }

  return (
    <form className={`${card} space-y-4`} aria-label="Your reply" onSubmit={submit} data-testid="pour-reply">
      <div>
        <p className={label}>When you’ll be there</p>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="block">
            <span className="font-sans text-ui-12 text-tea-text-sec">From</span>
            <input type="time" className={field} value={from} onChange={event => setFrom(event.target.value)} required data-testid="pour-from" />
          </label>
          <label className="block">
            <span className="font-sans text-ui-12 text-tea-text-sec">Until</span>
            <input type="time" className={field} value={until} onChange={event => setUntil(event.target.value)} required data-testid="pour-until" />
          </label>
        </div>
      </div>
      <label className="block">
        <span className="font-sans text-ui-12 text-tea-text-sec">Anything you need there <i>(if you like)</i></span>
        <input className={`${field} font-body`} value={needs} maxLength={300} onChange={event => setNeeds(event.target.value)} placeholder="Hot water, a low table" data-testid="pour-needs" />
      </label>
      <label className="block">
        <span className="font-sans text-ui-12 text-tea-text-sec">Your name</span>
        <input className={`${field} font-body`} value={name} maxLength={80} onChange={event => setName(event.target.value)} autoComplete="name" data-testid="pour-name" />
      </label>
      {!signedIn && (
        <label className="block">
          <span className="font-sans text-ui-12 text-tea-text-sec">{codeSent ? `The code we sent to ${email.trim()}` : 'Your email, for a code that confirms it’s you'}</span>
          {codeSent
            ? <input className={field} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" required data-testid="pour-code" />
            : <input type="email" className={`${field} font-body`} value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required data-testid="pour-email" />}
        </label>
      )}
      {(problem && (from || until)) && <p className="font-sans text-ui-12 text-tea-text-sec" data-testid="pour-window-problem">{problem}</p>}
      {error && <p className="font-sans text-ui-13 text-tea-text" role="alert">{error}</p>}
      <Button className="btn-words" type="submit" fullWidth disabled={Boolean(problem) || yes.isPending} data-testid="pour-yes">
        {!signedIn && !codeSent ? 'Yes, send my code' : problem ? 'Yes, I’ll join' : `Yes, I’ll join, ${clockWords(from)} to ${clockWords(until)}`}
      </Button>
      <div className="flex flex-wrap justify-between gap-2">
        {codeSent && !signedIn
          ? <button type="button" className="tap-target font-sans text-ui-12 text-tea-text-sec underline underline-offset-4" onClick={() => { setCodeSent(false); setCode(''); }}>Use another email</button>
          : <span />}
        <button type="button" className="tap-target font-sans text-ui-12 text-tea-text-sec underline underline-offset-4" disabled={no.isPending}
          onClick={() => no.mutate()} data-testid="pour-no">Not this time</button>
      </div>
    </form>
  );
}
