import { Button } from '../shared/Button';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../lib/api';
import { privateSessionReflectionArchiveKey } from '../../lib/memberRecordsApi';
import { useAppStore } from '../../lib/store';

export function PrivateSessionReflection({ token, seatScoped = false }: { token: string; seatScoped?: boolean }) {
  const accountId = useAppStore(state => state.activeAccountId);
  const userId = useAppStore(state => state.activeUserId);
  const location = useLocation();
  const queryClient = useQueryClient();
  const key = [accountId, userId, token].join(':');
  return <ReflectionEditor key={key} token={token} accountId={accountId} userId={userId} seatScoped={seatScoped}
    returnTo={location.pathname + location.search} onSaved={() => {
      queryClient.invalidateQueries({ queryKey: privateSessionReflectionArchiveKey(userId) });
    }} />;
}

function ReflectionEditor({ token, accountId, userId, seatScoped, returnTo, onSaved }: {
  token: string; accountId: string | null; userId: string | null; seatScoped: boolean; returnTo: string; onSaved: () => void;
}) {
  const [reflection, setReflection] = useState('');
  const restored = useRef(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const query = useQuery({
    queryKey: ['private-session-reflection', accountId, userId, token, seatScoped],
    queryFn: () => api.sessionReflections.get(token, seatScoped),
    enabled: Boolean(userId),
    // An edit in Your tables can change this note while the seat is closed.
    // Never seed the editor with an older draft on return.
    gcTime: 0,
    retry: false,
  });
  useEffect(() => {
    if (!restored.current && query.data) {
      setReflection(query.data.reflection);
      restored.current = true;
    }
  }, [query.data]);

  const save = async () => {
    setSaving(true);
    setFeedback('');
    try {
      await api.sessionReflections.save(token, reflection, seatScoped);
      setFeedback('Private reflection saved');
      onSaved();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Could not save your reflection.');
    } finally { setSaving(false); }
  };
  const notCreated = query.error instanceof ApiError && query.error.status === 404;
  return (
    <section aria-label="Private reflection" className="mt-6 border-t border-tea-border pt-4">
      <h2 className="h2 text-tea-text mb-2">Private reflection</h2>
      {!userId ? (
        <Link to="/signin" state={{ sitReturn: { path: returnTo } }} className="tap-target inline-flex text-ui-13 text-tea-text-sec">
          Sign in to keep a private reflection
        </Link>
      ) : query.isLoading ? <p className="text-ui-13 text-tea-text-sec">Loading reflection…</p> : query.isError && !notCreated ? (
        <Button variant="plain" type="button" onClick={() => void query.refetch()} className="tap-target text-ui-13 text-tea-text-sec">Retry reflection</Button>
      ) : (
        <>
          <label className="block text-ui-13 text-tea-text-sec">
            Only you can read this
            <textarea readOnly={saving} value={reflection} onChange={event => { restored.current = true; setReflection(event.target.value); setFeedback(''); }}
              maxLength={12000} rows={4} className="mt-2 block w-full rounded-md border border-tea-border bg-tea-surface p-3 text-ui-14 text-tea-text" />
          </label>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <Link to="/account/sits" className="tap-target text-ui-13 text-tea-text-sec">Your tables</Link>
            <Button variant="plain" type="button" onClick={save} disabled={saving} className="tap-target btn-primary">{saving ? 'Saving…' : 'Save reflection'}</Button>
          </div>
          {feedback && <p role="status" className="mt-2 text-ui-13 text-tea-text-sec">{feedback}</p>}
        </>
      )}
    </section>
  );
}
