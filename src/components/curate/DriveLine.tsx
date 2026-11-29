import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasToken } from '../../lib/api';
import { selectIsOwnerTier, useAppStore } from '../../lib/store';
import { plainFailure } from './plainFailure';
import { Button } from '../shared/Button';

export const DRIVE_KEY = ['curate', 'drive'] as const;
const KEY = DRIVE_KEY;

const RETURN_WORDS: Record<string, string> = {
  connected: 'Drive connected. Earlier photos are being copied now.',
  not_allowed: 'Only the shop’s owner can connect its Drive.',
  drive_not_granted: 'Google did not give access to Drive. Try again and leave the Drive box ticked.',
  no_refresh_token: 'Google did not give a lasting link. Try connecting again.',
  token_exchange_failed: 'Google did not finish the link. Try again.',
};

/**
 * One line in Settings: where Curate photos go. Every photo on a tea is copied to
 * the shop's Google Drive, one folder per vendor and per tea, so it can be
 * opened and edited on a computer and found by an agent without the app.
 */
export const DriveLine: React.FC = () => {
  const queryClient = useQueryClient();
  const isOwner = useAppStore(selectIsOwnerTier);
  const status = useQuery({ queryKey: KEY, queryFn: () => api.compass.driveStatus(), enabled: hasToken(), staleTime: 60_000 });
  const [note, setNote] = useState<string | null>(null);
  const backfilled = useRef(false);

  const connect = useMutation({
    mutationFn: () => api.compass.driveConnect(window.location.pathname),
    onSuccess: ({ url }) => { window.location.href = url; },
  });
  const saveNow = useMutation({
    mutationFn: () => api.compass.driveSaveNow(),
    onSuccess: (r) => {
      setNote(r.copied ? `${r.copied} photo${r.copied === 1 ? '' : 's'} copied to Drive.` : 'No photos waiting to copy. New ones go to Drive as they are taken.');
      queryClient.invalidateQueries({ queryKey: KEY });
    },
  });

  // Back from Google: say what happened, copy the earlier photos once, and tidy the address.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('drive');
    if (!result) return;
    setNote(RETURN_WORDS[result] ?? 'Drive was not connected. Try again.');
    params.delete('drive');
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
    if (result === 'connected' && !backfilled.current) {
      backfilled.current = true;
      queryClient.invalidateQueries({ queryKey: KEY });
      saveNow.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const s = status.data;
  if (!s || (!s.connected && !isOwner)) return null;

  return (
    <div id="drive" className="scroll-mt-6" data-testid="curate-drive-line">
      <div className="flex min-h-tap items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-ui-15 text-tea-text">
            {!s.connected ? 'Save photos to Google Drive' : s.needs_reconnect ? 'Google Drive needs connecting again' : 'Photos are saved to Google Drive'}
          </span>
          <span className="block truncate text-ui-12 text-tea-text-sec">
            {!s.connected ? 'A folder for each vendor and tea' : s.email ?? 'Teajia Curate folder'}
          </span>
        </span>
        {(!s.connected || s.needs_reconnect) && isOwner && (
          <Button variant="secondary" size="sm" type="button" onClick={() => connect.mutate()} disabled={connect.isPending} className="tap-target shrink-0">
            {s.needs_reconnect ? 'Reconnect' : 'Connect'}
          </Button>
        )}
        {s.connected && !s.needs_reconnect && s.folder_url && (
          <a href={s.folder_url} target="_blank" rel="noreferrer" className="tap-target inline-flex min-h-tap items-center text-ui-13 text-tea-text">
            Open folder
          </a>
        )}
        {s.connected && !s.needs_reconnect && !s.folder_url && (
          <Button variant="ghost" size="sm" type="button" onClick={() => saveNow.mutate()} disabled={saveNow.isPending} className="tap-target shrink-0">
            {saveNow.isPending ? 'Copying…' : 'Copy photos now'}
          </Button>
        )}
      </div>
      {(note || connect.isError || saveNow.isError) && (
        <p className={`text-ui-12 ${connect.isError || saveNow.isError ? 'text-tea-error' : 'text-tea-text-sec'}`}>
          {connect.isError ? plainFailure(connect.error, 'Connecting Drive') : saveNow.isError ? plainFailure(saveNow.error, 'Copying the photos') : note}
        </p>
      )}
    </div>
  );
};
