import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useManageNav, isManagePathActive, roomTabs } from './manageNav';

// A Manage room's own screens, as tabs across the top of the page on a laptop.
// They used to be indented rows under the room in the column beside the rail;
// moving them here is what lets the staff drawer stay one button wide
// (LeftSidebar, 2026-11-25). The first tab is the room itself, under the same
// word as its drawer button, so one word still leads to one place.
//
// Publish also shows these tabs on phones so staff can reach Guest notes.
export const ManageRoomTabs: React.FC = () => {
  const { items } = useManageNav();
  const { pathname, search } = useLocation();
  const here = (path: string) => isManagePathActive(path, pathname, search);

  const room = items.find(item => here(item.path) || (item.children?.some(c => here(c.path)) ?? false));
  if (!room) return null;
  const tabs = roomTabs(room);
  if (tabs.length < 2) return null;

  // A child that matches wins over the room's own page, which shares its base.
  const activeChild = tabs.slice(1).find(t => here(t.path));
  const activeId = activeChild?.id ?? tabs[0].id;

  const publish = room.id === 'publish';
  const links = tabs.map(tab => (
    <Link
      key={tab.id}
      to={tab.path}
      className={publish ? 'btn-tab tap-target' : 'btn-tab'}
      aria-current={tab.id === activeId ? 'page' : undefined}
    >
      {tab.label}
    </Link>
  ));

  return (
    <nav
      aria-label={`${room.label} screens`}
      data-testid="manage-room-tabs"
      className={`${publish ? 'flex' : 'hidden'} lg:flex flex-wrap items-end justify-center gap-x-1.5 px-2 sm:justify-start sm:gap-x-3 sm:px-4 lg:gap-x-6 lg:gap-y-1 lg:px-8 lg:pt-4 border-b border-tea-border shrink-0`}
    >
      {/* Keep the last two together when a narrow screen needs a second row. */}
      {publish && links.length > 3 ? (
        <>
          {links.slice(0, -2)}
          <span className="flex flex-wrap justify-center gap-x-1.5 sm:contents">{links.slice(-2)}</span>
        </>
      ) : links}
    </nav>
  );
};
