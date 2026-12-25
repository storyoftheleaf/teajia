import { useAgentLists } from '../../../../components/curate/AgentInbox';
import { importUnfinished, useIncompleteImports } from '../../../../components/curate/useIncompleteImports';
import { useIncomingShares } from '../../../../components/curate/useIncomingShares';

/** How many things wait under "To do" in Needs you: finds, unfinished lists,
 *  shared teas and reminders. The same reads the group makes, so the word has
 *  its number before the group's own code is loaded. */
export function useNeedsTodoCount(on: boolean, accountId: string | null): number {
  const lists = useAgentLists(on);
  const imports = useIncompleteImports(accountId, on);
  const { shares } = useIncomingShares(on);
  if (!on) return 0;
  return lists.groups.length + lists.todos.length + (imports.data?.imports ?? []).filter(importUnfinished).length + shares.length;
}
