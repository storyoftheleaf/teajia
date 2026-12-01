import { useCallback } from 'react';
import { useStepParam } from '../../../hooks/useStepParam';
import { useAdminBack } from '../../../admin/hooks/useAdminBack';

/**
 * A sheet, line or screen that is open is a step in the address (?key=value):
 * opening it pushes a history entry, so Back closes it, and closing it from the
 * page goes back the same way. Arriving on a link with it open, closing drops
 * the key. `move` changes what the open step shows without a new entry.
 */
export function useOpenStep(key: string) {
  const [value, setValue] = useStepParam(key);
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  params.delete(key);
  const query = params.toString();
  const back = useAdminBack(`${typeof window === 'undefined' ? '' : window.location.pathname}${query ? `?${query}` : ''}`);
  const open = useCallback((next: string) => setValue(next), [setValue]);
  // history: refine (the same step, now on another tea)
  const move = useCallback((next: string) => setValue(next, { refine: true }), [setValue]);
  const close = useCallback(() => { if (value) back(); }, [value, back]);
  return { value: value || null, open, move, close } as const;
}
