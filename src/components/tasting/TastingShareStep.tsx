import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/api';
import { familyApi } from '../../lib/familyApi';
import type { FamilyShareState } from '../../lib/familyContract';
import { syncTastingJournal } from '../../lib/tastingJournalSync';
import { Button } from '../shared/Button';
import { useAuth } from '../../hooks/useAuth';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { teaTableOpen } from '../../lib/teaTable';
import { TEA_TABLE_MINE_KEY } from '../../lib/teaTableApi';

type Choice = 'private' | 'page' | 'offered';

/** Every own tasting's share choice (the journal's line reads it; W1-11). */
export const TASTING_SHARES_QUERY_KEY = ['family', 'tasting-shares'] as const;

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** The line after a share, from what was recorded. */
export function shareLine(askedForTable: boolean, onTable: boolean): string {
  if (onTable) return 'On your page and the Tea Table.';
  return askedForTable ? 'On your page. The Tea Table could not take it just now.' : 'On your page.';
}

/**
 * The two ways a name can read on a first share, or null when there is nothing
 * to choose (one word, or no name).
 */
export function nameReadings(name: string | null | undefined): { first: string; full: string } | null {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return words.length > 1 ? { first: words[0], full: words.join(' ') } : null;
}

/**
 * After Save: where this tasting goes. The choice is the action (review
 * W1-10): one tap on a place shares it there, and Keep private writes
 * private and closes; Not now leaves things as they were. Sharing leads
 * (Adrian, 2026-12-16: "we want more people to share"): it is the one gold
 * button, Keep private is the small word under it, and nothing is shared
 * without the tap. The score never travels with a share; words and
 * photographs only. The first share makes the person's page, so the step
 * says once, there, how their name will read: their name as given, with
 * "First name only" as the smaller pick.
 */
export function TastingShareStep({ productId, photographCount, onClose }: {
  productId: string;
  photographCount: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  // Nothing is picked until a tap: the share is offered first, and only a tap shares.
  const [choice, setChoice] = useState<Choice | null>(null);
  const [state, setState] = useState<'idle' | 'sharing' | 'shared' | 'error'>('idle');
  const [message, setMessage] = useState('');
  // What the worker says it recorded, never what was asked for (A10-2): with
  // the site open and the worker not yet, a Tea Table share is recorded as a
  // page share only, and the person is told so.
  const [onTable, setOnTable] = useState(false);
  const { user } = useAuth();
  // The name as their page will carry it; the first name alone is the quieter pick (Adrian, 2026-12-16).
  const [nameAs, setNameAs] = useState<'first' | 'full'>('full');
  // Asked only while the person has no page: a page that exists keeps its name.
  const mine = useQuery({ queryKey: ['family', 'share-step-page', productId], queryFn: () => familyApi.myTea(productId), staleTime: 0, retry: false });
  const readings = mine.data?.has_page === false ? nameReadings(user?.name) : null;

  // While the Tea Table is open, one share choice covers both places, as its
  // plan decided: "On my page and the Tea Table". Only a share made under
  // these words puts the tasting on the Tea Table (worker/src/teaTable.ts).
  const table = teaTableOpen();
  const options: Array<{ id: Choice; label: string }> = [
    { id: 'page', label: table ? 'On my page and the Tea Table' : 'On my page' },
    ...(photographCount > 0 ? [{ id: 'offered' as const, label: table ? 'On my page and the Tea Table, and offer my photographs to Teajia' : 'On my page, and offer my photographs to Teajia' }] : []),
  ];

  async function share(picked: Choice) {
    setChoice(picked);
    // Keep private is a choice, not a way out: it is written, so a later
    // sitting of a tea already on the page goes back to private with it.
    setState('sharing');
    setMessage('');
    try {
      // The tasting must be on the server before it can be shared; the save
      // sent it, and this makes sure nothing is still waiting.
      await syncTastingJournal();
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const answer = await familyApi.shareTasting(productId, picked as FamilyShareState, table, picked === 'private' ? undefined : nameAs);
          setOnTable(table && answer?.on_tea_table === true);
          void queryClient.invalidateQueries({ queryKey: TEA_TABLE_MINE_KEY });
          // The journal's line says the new place at once, behind the step (W1-11).
          void queryClient.invalidateQueries({ queryKey: TASTING_SHARES_QUERY_KEY });
          if (picked === 'private') { onClose(); return; }
          setState('shared');
          return;
        } catch (err) {
          lastError = err;
          const code = err instanceof ApiError ? (err.data?.code as string | undefined) : undefined;
          if (code !== 'tasting_not_saved') break;
          await wait(1200);
          await syncTastingJournal();
        }
      }
      throw lastError;
    } catch (err) {
      const code = err instanceof ApiError ? (err.data?.code as string | undefined) : undefined;
      setState('error');
      setMessage(code === 'tasting_not_saved'
        ? 'Your tasting is still reaching Teajia. Tap your picked again in a moment.'
        : err instanceof ApiError && err.message && !err.message.startsWith('Request failed') ? err.message
          : picked === 'private' ? 'Could not keep it private. Please try again.' : 'Could not share. Please try again.');
    }
  }

  return <section className="tasting-share-step" role="dialog" aria-label="Share this tasting">
    <h3 className={TYPOGRAPHY_CLASSES.label}>Share this tasting</h3>
    {state === 'shared'
      ? <p className={TYPOGRAPHY_CLASSES.bodyLight} role="status">{`${shareLine(table, onTable)}${choice === 'offered' ? ' Your photographs are offered to Teajia.' : ''}`}</p>
      : <>
        <div className="tasting-share-options" role="group" aria-label="Where this tasting goes">
          {options.map((option, index) => <Button variant="plain" type="button" key={option.id}
            className={`tap-target ${index === 0 ? 'tasting-share-lead' : ''}`}
            disabled={state === 'sharing'} onClick={() => { void share(option.id); }}>
            {state === 'sharing' && choice === option.id ? 'Sharing…' : option.label}
          </Button>)}
        </div>
        {readings && <div className="tasting-share-name" role="group" aria-label="How your name reads">
          <p className={TYPOGRAPHY_CLASSES.accountMeta}>Shared as <span className="text-tea-text">{readings[nameAs]}</span></p>
          <Button variant="plain" type="button" className="tap-target" aria-pressed={nameAs === 'first'}
            disabled={state === 'sharing'} onClick={() => setNameAs(nameAs === 'first' ? 'full' : 'first')}>First name only</Button>
        </div>}
      </>}
    {message && <p className={TYPOGRAPHY_CLASSES.accountMeta} role="alert">{message}</p>}
    <div className="tasting-share-actions">
      {state === 'shared'
        ? <Button variant="plain" type="button" className="tap-target tasting-share-primary" onClick={onClose}>Close</Button>
        : <>
          <Button variant="plain" type="button" className="tap-target tasting-share-quiet" disabled={state === 'sharing'}
            onClick={() => { void share('private'); }}>{state === 'sharing' && choice === 'private' ? 'Saving…' : 'Keep private'}</Button>
          <Button variant="plain" type="button" className="tap-target" onClick={onClose} disabled={state === 'sharing'}>Not now</Button>
        </>}
    </div>
  </section>;
}
