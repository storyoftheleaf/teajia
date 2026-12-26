import { useMemo } from 'react';
import { entryHasDeliberateInput, useTeaCompassStore } from '../../lib/teaCompassStore';

/** Records opened and never written in: no name, note, photo or tasting. One or two are a form just opened, so they are said from three on. */
export function useBlankRecords(on = true): readonly string[] {
  const entries = useTeaCompassStore(state => state.entries);
  return useMemo(() => {
    const blank = on ? entries.filter(entry => !entryHasDeliberateInput(entry)).map(entry => entry.id) : [];
    return blank.length >= 3 ? blank : [];
  }, [on, entries]);
}
