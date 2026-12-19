// A guest who has asked for a seat may ask the host to pour a tea: one from
// the shop, or one they name. The host accepts it if there is time and space
// (Adrian, 2026-12-02). Shown on the guest's own pass and seat page only.
import { useEffect, useState } from 'react';
import { useSettled } from '../../hooks/useSettled';
import { Button } from '../shared/Button';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import {
  askForTea, myTeaRequests, searchAskableTeas, withdrawTeaRequest,
  type AskableTea, type GuestTeaRequest,
} from '../../lib/teaRequests';

const ANSWER: Record<GuestTeaRequest['status'], string> = {
  asked: 'Asked',
  accepted: 'On the table',
  declined: 'Not this time',
};

export function AskForATea({ token, hostName }: { token: string; hostName?: string | null }) {
  const [requests, setRequests] = useState<GuestTeaRequest[] | null>(null);
  const [limit, setLimit] = useState(3);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<AskableTea[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    myTeaRequests(token).then(data => {
      if (!live) return;
      setRequests(Array.isArray(data.requests) ? data.requests : null);
      setLimit(data.open_limit);
    }, () => { if (live) setRequests(null); });
    return () => { live = false; };
  }, [token]);

  const words = useSettled(query.trim());
  useEffect(() => {
    if (!open || words.length < 2) { setMatches([]); return; }
    let live = true;
    searchAskableTeas(token, words).then(teas => { if (live) setMatches(teas); }, () => { if (live) setMatches([]); });
    return () => { live = false; };
  }, [open, words, token]);

  // A seat that cannot ask (turned down, or the sit is over) shows nothing.
  if (requests === null) return null;

  const openCount = requests.filter(request => request.status === 'asked').length;
  const host = hostName?.trim() || 'the host';

  async function send(tea: { product_id: string } | { name: string }) {
    setSending(true);
    setError(null);
    try {
      setRequests(await askForTea(token, tea));
      setQuery('');
      setMatches([]);
      setOpen(false);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function withdraw(id: string) {
    setError(null);
    try { setRequests(await withdrawTeaRequest(token, id)); } catch (failure) { setError((failure as Error).message); }
  }

  const typed = query.trim();
  return (
    <section aria-labelledby="ask-for-a-tea" className="border-t border-tea-border pt-4" data-testid="ask-for-a-tea">
      <h2 id="ask-for-a-tea" className="text-ui-11 uppercase tracking-widest text-tea-gold">A tea you would like</h2>
      <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-1`}>
        Ask {host} to pour it. If there is time and space, it joins the table.
      </p>

      {requests.length > 0 && (
        <ul className="mt-3 divide-y divide-tea-border border-y border-tea-border">
          {requests.map(request => (
            <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0 break-words font-display text-ui-18 text-tea-text">{request.name}</span>
              <span className="flex items-center gap-3">
                <span className={`text-ui-12 uppercase tracking-widest ${request.status === 'accepted' ? 'text-tea-gold' : 'text-tea-text-sec'}`}>
                  {ANSWER[request.status]}
                </span>
                {request.status === 'asked' && (
                  <Button variant="quiet" size="sm" type="button" className="tap-target" onClick={() => withdraw(request.id)}>
                    Take back
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <div className="mt-3 flex flex-col gap-2">
          <label htmlFor="ask-tea-name" className="text-ui-11 uppercase tracking-widest text-tea-text-sec">The tea</label>
          <input id="ask-tea-name" type="text" autoComplete="off" value={query} maxLength={120}
            onChange={event => setQuery(event.target.value)}
            placeholder="A name, or a tea from the shop"
            className="w-full rounded-md border border-tea-border bg-tea-bg px-3 py-3 font-display text-ui-18 text-tea-text focus:border-tea-gold focus:outline-none" />
          {matches.length > 0 && (
            <ul className="divide-y divide-tea-border rounded-md border border-tea-border" aria-label="Teas in the shop">
              {matches.map(tea => (
                <li key={tea.id}>
                  <button type="button" disabled={sending} onClick={() => send({ product_id: tea.id })}
                    className="tap-target flex w-full flex-wrap items-baseline justify-between gap-2 px-3 py-2 text-left hover:bg-tea-elevated">
                    <span className="font-display text-ui-18 text-tea-text">{tea.name}</span>
                    <span className="text-ui-12 text-tea-text-sec">{[tea.year, tea.type].filter(Boolean).join(' · ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="quiet" type="button" className="tap-target" onClick={() => { setOpen(false); setQuery(''); }}>Cancel</Button>
            <Button type="button" className="tap-target" loading={sending} disabled={typed.length < 2}
              onClick={() => send({ name: typed })}>
              Ask for it
            </Button>
          </div>
        </div>
      ) : openCount < limit && (
        <Button variant="secondary" type="button" className="tap-target mt-3" onClick={() => setOpen(true)}>
          Ask for a tea
        </Button>
      )}
      {error && <p role="alert" className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-2`}>{error}</p>}
    </section>
  );
}
