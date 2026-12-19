import { useEffect, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { useStepParam } from '../../../hooks/useStepParam';

/**
 * A search kept in the address as a refinement (`?q=`), typed into a field.
 * The field keeps what is typed itself, because the router writes the address
 * a moment later; Back and Forward put the address's search back in the field.
 */
export function useTypedParam(key: string) {
  const [value, setValue] = useStepParam(key);
  const [typed, setTyped] = useState(value);
  const location = useLocation();
  const how = useNavigationType();
  useEffect(() => { if (how === 'POP') setTyped(value); }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // history: refine (typing a search replaces the entry)
  const set = (next: string) => { setTyped(next); setValue(next, { refine: true }); };
  return [typed, set] as const;
}
