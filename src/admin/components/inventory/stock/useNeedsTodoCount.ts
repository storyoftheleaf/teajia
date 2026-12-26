import { useMemo } from 'react';
import { entryHasDeliberateInput, useTeaCompassStore } from '../../../../lib/teaCompassStore';
import { useAgentLists } from '../../../../components/curate/AgentInbox';
import { importUnfinished, useIncompleteImports } from '../../../../components/curate/useIncompleteImports';
import { useDriveBroken } from '../../../../components/curate/WaitingFromOthers';
import { useIncomingShares } from '../../../../components/curate/useIncomingShares';

/** Records opened and never written in: no name, note, photo or tasting. One or two are a form just opened, so they are said from three on. */
export function useBlankRecords(on = true): readonly string[] {
  const entries = useTeaCompassStore(state => state.entries);
  return useMemo(() => {
    const blank = on ? entries.filter(entry => !entryHasDeliberateInput(entry)).map(entry => entry.id) : [];
    return blank.length >= 3 ? blank : [];
  }, [on, entries]);
}

/** How many things wait under "To do" in Needs you: finds, unfinished lists,
 *  shared teas, reminders and a broken Google Drive link. The same reads the group makes, so the word has
 *  its number before the group's own code is loaded. */
export function useNeedsTodoCount(on: boolean, accountId: string | null): number {
  const lists = useAgentLists(on);
  const imports = useIncompleteImports(accountId, on);
  const { shares } = useIncomingShares(on);
  const driveBroken = useDriveBroken(on);
  const blank = useBlankRecords(on);
  if (!on) return 0;
  return lists.groups.length + lists.todos.length + (imports.data?.imports ?? []).filter(importUnfinished).length + shares.length + (driveBroken ? 1 : 0) + (blank.length ? 1 : 0);
}
