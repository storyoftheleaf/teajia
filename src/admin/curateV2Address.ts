/** Where an old Curate version 2 address lands now that version 2 is gone
 *  (the Curate and Waiting plan, slice 6). Only the tab is translated; the
 *  rest of the query (`entry`, `set`, `drive` and the like) is carried across
 *  by `carryQuery`. */
const TAB_TARGET: Record<string, string> = {
  today: '/admin/compass?tab=library&show=waiting',
  table: '/admin/compass?tab=sourcing',
  teas: '/admin/compass?tab=library',
  vendors: '/admin/compass?tab=library',
  orders: '/admin/compass?tab=buying',
};

export function curateV2Target(search: string): string {
  const tab = new URLSearchParams(search).get('tab') ?? 'today';
  return TAB_TARGET[tab] ?? '/admin/compass';
}
