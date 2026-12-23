// The shared tea list opened over a page, to choose teas for whatever is on it:
// a menu, a collection, an invoice being corrected. Open it with `usePickStep`,
// so the browser's Back closes it.
import React, { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStepParam } from '../../hooks/useStepParam';
import { Button } from './Button';
import { Modal } from './Modal';
import { LoadFailed } from './LoadFailed';
import { TeaPickList, type TeaPickListProps } from './TeaPickList';

/** Every place a picker keeps in the address, to clear when it closes. */
export const pickKeys = (param: string) => ['by', 'ware', 'type', 'seller', 'q'].map(key => `${param}_${key}`);

/** Whether the list is open, kept in the address under `param`. Closing takes the list's own places with it. */
export function usePickStep(param: string) {
  const [params, setParams] = useSearchParams();
  const [, set] = useStepParam(param);
  const show = useCallback(() => set('open'), [set]);
  const hide = useCallback(() => setParams(current => {
    const out = new URLSearchParams(current);
    [param, ...pickKeys(param)].forEach(key => out.delete(key));
    return out;
  // history: refine
  }, { replace: true }), [param, setParams]);
  return { open: params.get(param) === 'open', show, hide };
}

interface Props extends TeaPickListProps {
  title: string;
  onClose: () => void;
  /** What waits on a last word, "Add 3". Without it each tap counts at once and the button says Done. */
  confirm?: { label: string; onConfirm: () => void; disabled?: boolean; busy?: boolean };
  /** The teas are still on their way, or could not be read. */
  status?: string | null;
  failure?: { sentence: string; onRetry: () => void };
}

export const TeaPickDialog: React.FC<Props> = ({ title, onClose, confirm, status, failure, ...list }) => (
  <Modal isOpen onClose={onClose} title={title} variant="sheet" initialFocus="container" clearBottomNav className="fit-sheet fit-sheet-bars flex h-[92dvh] flex-col !overflow-hidden !bg-tea-bg sm:!max-w-3xl">
    {/* Where a name can be typed in, the list stays while the teas load or fail. */}
    <div className="fit-sheet-window flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      {failure && <LoadFailed {...failure} className="px-4 py-2" />}
      {!failure && status && <p role="status" className={`tea-pick-empty px-4 ${list.typed ? '' : 'flex-1'}`}>{status}</p>}
      {((!status && !failure) || list.typed || list.teas.length > 0) && <TeaPickList {...list} />}
    </div>
    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-tea-border px-4 pb-4 pt-3 sm:px-6">
      {confirm ? <Button className="tap-target" variant="quiet" onClick={onClose}>Cancel</Button> : (
        <span role="status" className="min-w-0 truncate text-ui-14 text-tea-text-sec">{list.toggle?.feedback}</span>
      )}
      {confirm
        ? <Button className="tap-target" onClick={confirm.onConfirm} disabled={confirm.disabled} loading={confirm.busy}>{confirm.label}</Button>
        : <Button className="tap-target shrink-0" disabled={list.toggle?.busy} onClick={onClose}>Done</Button>}
    </div>
  </Modal>
);
