import { useQuery } from '@tanstack/react-query';
import { useAgentLists } from '../../../../components/curate/AgentInbox';
import { api, hasToken } from '../../../../lib/api';

/** How many things wait under "To do" in Needs you: finds, unfinished lists,
 *  shared teas and reminders. The same reads the group makes, so the word has
 *  its number before the group's own code is loaded. */
export function useNeedsTodoCount(on: boolean, accountId: string | null): number {
  const lists = useAgentLists(on);
  const imports = useQuery({ queryKey: ['curate-imports', 'incomplete', accountId], queryFn: () => api.curateImports.listIncomplete(), enabled: on && hasToken() && !!accountId });
  const shares = useQuery({ queryKey: ['compass-incoming'], queryFn: () => api.compass.getIncoming(), enabled: on && hasToken() });
  if (!on) return 0;
  const unfinished = (imports.data?.imports ?? []).filter(({ batch }) => batch.review_state !== 'completed' && batch.review_state !== 'abandoned');
  return lists.groups.length + lists.todos.length + unfinished.length + ((shares.data as { shares?: unknown[] } | undefined)?.shares?.length ?? 0);
}
