import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Check, RefreshCw } from 'lucide-react';
import { api } from '../../../lib/api';
import { LoadFailed } from '../../../components/shared/LoadFailed';

interface ShareScreenProps {
  sessionId: string;
  completed: boolean;
}

interface HostLive {
  session: { id: string; title?: string | null };
  teas: { id: string; tea_name: string; tea_metadata: { name?: string }; position: number }[];
  members: { user_id: string; name?: string | null; user_name?: string | null }[];
}

function JoinInvitation({ sessionId }: { sessionId: string }) {
  const queryClient = useQueryClient();
  const [copy, setCopy] = useState<'copied' | 'failed' | null>(null);
  const key = ['tasting-join-code', sessionId];
  const invitation = useQuery({
    queryKey: key,
    queryFn: () => api.sessions.issueJoinCode(sessionId),
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  });

  const code = invitation.data?.code;
  const expires = Date.parse(invitation.data?.expires_at ?? '');
  const revoke = useMutation({
    mutationFn: (current: string) => api.sessions.revokeJoinCode(current),
    // Even a lost reply can mean the code changed. Remove it and ask once.
    onSettled: () => queryClient.resetQueries({ queryKey: key }),
  });

  useEffect(() => {
    if (!code || !Number.isFinite(expires) || expires <= Date.now()) return;
    const timer = window.setTimeout(() => {
      void queryClient.resetQueries({ queryKey: ['tasting-join-code', sessionId] });
    }, Math.min(expires - Date.now(), 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [code, expires, queryClient, sessionId]);

  useEffect(() => { setCopy(null); }, [code]);
  useEffect(() => {
    if (copy !== 'copied') return;
    const timer = window.setTimeout(() => setCopy(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copy]);

  if (invitation.isLoading || revoke.isPending) {
    return <p role="status" className="text-center text-ui-14 text-tea-text-sec">Getting the code…</p>;
  }
  if (!code || expires <= Date.now() || invitation.isError) {
    return <LoadFailed sentence="The tasting code couldn’t be loaded." onRetry={() => void invitation.refetch()} />;
  }

  const onCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-4 text-center">
      <div className="min-w-0">
        <p className="text-ui-11 uppercase tracking-[0.18em] text-tea-text-sec">Code</p>
        <button
          type="button"
          onClick={onCopyCode}
          className="tasting-share-code font-display font-normal leading-none select-all text-tea-text"
          aria-label="Copy code"
          aria-describedby="tasting-code"
        >
          <span id="tasting-code">{code}</span>
        </button>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <button type="button" onClick={onCopyCode} className="btn-quiet tap-target">
            {copy === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
            <span role="status">{copy === 'copied' ? 'Copied' : 'Copy'}</span>
          </button>
          <button type="button" onClick={() => revoke.mutate(code)} className="btn-quiet tap-target">
            <RefreshCw aria-hidden /> Revoke + new
          </button>
        </div>
        {copy === 'failed' && <p role="alert" className="text-ui-13 text-tea-text-sec">Couldn’t copy. Select the code above to copy it.</p>}
        {revoke.isError && <p role="alert" className="text-ui-13 text-tea-text-sec">Couldn’t confirm the change. Check the current code above.</p>}
        <p className="mt-2 text-ui-13 text-tea-text-sec break-words">
          Guests enter the code at <span className="text-tea-text">{window.location.host}/join</span>
        </p>
      </div>
      <QRCodeSVG
        value={`${window.location.origin}/join/${code}`}
        includeMargin
        bgColor="var(--tag-paper)"
        fgColor="var(--tag-ink)"
        className="tasting-share-qr"
        role="img"
        aria-label="Join this tasting by QR code"
        level="M"
      />
    </div>
  );
}

export function ShareScreen({ sessionId, completed }: ShareScreenProps) {
  const liveQuery = useQuery<HostLive>({
    queryKey: ['tasting-host-live', sessionId, 'share'],
    queryFn: () => api.sessions.hostLive(sessionId),
    refetchInterval: completed ? false : 5_000,
  });
  const teas = (liveQuery.data?.teas ?? []).slice().sort((a, b) => a.position - b.position);
  const members = liveQuery.data?.members ?? [];

  return (
    <div className="max-w-3xl mx-auto py-4 px-4 space-y-6">
      {!completed && <JoinInvitation key={sessionId} sessionId={sessionId} />}
      {liveQuery.isError && <LoadFailed sentence="The tasting list couldn’t be refreshed." onRetry={() => void liveQuery.refetch()} />}

      {/* Tea list */}
      {teas.length > 0 && (
        <div>
          <p className="text-ui-11 uppercase tracking-[0.14em] text-tea-text-sec mb-3 text-center">
            On the table
          </p>
          <ul className="max-w-sm mx-auto space-y-1.5">
            {teas.map((t, i) => (
              <li key={t.id} className="flex items-baseline gap-3 text-ui-13">
                <span className="font-display text-tea-gold-lt w-7 text-right">
                  {romanShort(i)}
                </span>
                <span className="min-w-0 break-words text-tea-text">
                  {t.tea_metadata?.name || t.tea_name}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {liveQuery.data && <div>
        <p className="text-ui-11 uppercase tracking-[0.14em] text-tea-text-sec mb-3 text-center">
          Joined ({members.length})
        </p>
        {members.length === 0 ? (
          <p className="text-ui-12 text-tea-text-sec text-center">
            {completed ? 'No guests joined.' : 'Waiting for first guest…'}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2 justify-center">
            {members.map((m) => (
              <span
                key={m.user_id}
                className="max-w-full break-words rounded-full bg-tea-elevated px-3 py-1 text-ui-12 text-tea-text"
              >
                {m.user_name || m.name || 'Guest'}
              </span>
            ))}
          </div>
        )}
      </div>}
    </div>
  );
}

const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
function romanShort(i: number): string { return ROMAN[i] ?? String(i + 1); }
