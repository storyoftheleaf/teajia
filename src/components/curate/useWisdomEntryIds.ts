import { useEffect, useState } from 'react';

// Which Stock teas already have an approved Tea Wisdom entry, keyed by product
// id (shared/needsYou/wisdomEntryIds.json, built from data/tea-reference/entries/
// and read by the worker's Today list too). The small list loads once, late,
// and only where a tea's path is shown.
// Until they arrive the answer is null and the entry step is left out, never
// shown as missing.

let loaded: Promise<ReadonlySet<string>> | null = null;

export function loadWisdomEntryIds(): Promise<ReadonlySet<string>> {
  loaded ??= import('../../../shared/needsYou/wisdomEntryIds.json')
    .then(module => new Set<string>(module.default) as ReadonlySet<string>)
    .catch(error => { loaded = null; throw error; });
  return loaded;
}

export function useWisdomEntryIds(enabled = true): ReadonlySet<string> | null {
  const [ids, setIds] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    loadWisdomEntryIds().then(set => { if (current) setIds(set); }).catch(() => { if (current) setIds(null); });
    return () => { current = false; };
  }, [enabled]);
  return enabled ? ids : null;
}
