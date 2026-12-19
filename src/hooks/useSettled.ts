import { useEffect, useState } from 'react';

/** What a person has typed, settled for a moment, so a search is not asked on every key. */
export function useSettled(value: string, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
