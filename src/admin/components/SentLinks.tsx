import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useStepParam } from '../../hooks/useStepParam';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { SendSheet } from './SendSheet';
import { SentIndexRow } from './SentIndexRow';
import { Book, IndexFrame, SheetUnder } from './IndexRow';
import { ActionWord } from './Sheet';
import { canRemove, copiesOf, keyOf } from './sendStates';
import { NOTE } from './sendType';
import { useToast } from './Toast';
import type { SendSummary } from '../types';

/**
 * Sales > Orders > Links: the collection links that were sent, newest first,
 * with the chosen one written out beside the list, or under its row on a
 * phone. The open link is a step in the address (`send`).
 */
export const SentLinks: React.FC<{ links: SendSummary[]; loading: boolean; failed: boolean; search: string }> = ({ links, loading, failed, search }) => {
  const [open, setOpen] = useStepParam('send');
  const [removing, setRemoving] = useStepParam('remove');
  const [shown, setShown] = useStepParam('shown');
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const copies = React.useMemo(() => copiesOf(links), [links]);
  const showRemoved = shown === 'all';
  const rows = showRemoved ? links : links.filter(link => link.live);
  const hidden = links.length - links.filter(link => link.live).length;
  // Beside the list one is always written out: the opened link, or the newest until one is opened.
  const beside = rows.find(link => keyOf(link) === open) ?? rows[0] ?? null;
  const target = links.find(link => keyOf(link) === removing && canRemove(link)) ?? null;

  const remove = async () => {
    if (!target) return;
    try {
      await api.collections.unpublish(target.collection_id ?? '', target.id);
      showToast(`The link for ${target.title} is taken down.`, 'success');
      queryClient.invalidateQueries({ queryKey: ['sends'] });
      queryClient.invalidateQueries({ queryKey: ['send-record', target.kind, target.id] });
    } catch (err) {
      showToast(`Could not remove ${target.title}${err instanceof Error && err.message ? `: ${err.message}` : '.'}`, 'error');
    }
    setRemoving(null);
  };

  if (loading) return <p className={`${NOTE} pt-6 text-ui-13`}>Loading…</p>;
  if (failed) return <p className={`${NOTE} pt-6 text-ui-13`}>The list could not be read just now.</p>;
  return (
    <>
      <Book sheet={beside && <SendSheet key={keyOf(beside)} send={beside} isCopy={copies.has(keyOf(beside))} onRemove={() => setRemoving(keyOf(beside))} />}>
        <IndexFrame className="mt-6">
          {rows.length === 0 && <li className={`${NOTE} px-3 py-12 text-center text-ui-14`}>{search ? 'Nothing matched, try different words.' : 'No links sent yet.'}</li>}
          {rows.map(link => {
            const key = keyOf(link);
            const isOpen = open === key;
            return (
              <SentIndexRow key={key} send={link} isOpen={isOpen} isShown={beside === link} isCopy={copies.has(key)} onToggle={() => setOpen(isOpen ? null : key)}>
                {isOpen && <SheetUnder><SendSheet send={link} isCopy={copies.has(key)} onRemove={() => setRemoving(key)} /></SheetUnder>}
              </SentIndexRow>
            );
          })}
          {hidden > 0 && (
            <li className="flex justify-center border-t border-tea-border px-3">
              <ActionWord aria-pressed={showRemoved} onClick={() => setShown(showRemoved ? null : 'all', { refine: true })}>{/* history: refine */}
                {showRemoved ? 'Hide removed' : `Show removed (${hidden})`}
              </ActionWord>
            </li>
          )}
        </IndexFrame>
      </Book>
      <ConfirmDialog
        isOpen={Boolean(target)}
        title={`Take down ${target?.title}?`}
        message={`The link sent to ${target?.to || 'this person'} stops opening. The collection itself stays, and you can send it again.`}
        confirmText="Take it down"
        confirmVariant="danger"
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
};
