import type { ComponentType } from 'react';
import { SPENDING_PATH, sampleBatchesHref } from '../lib/curatePaths';
import type { IconProps } from '@phosphor-icons/react';
import { CalendarBlank } from '@phosphor-icons/react/dist/csr/CalendarBlank';
import { Receipt } from '@phosphor-icons/react/dist/csr/Receipt';
import { AddressBook } from '@phosphor-icons/react/dist/csr/AddressBook';
import { BookOpen } from '@phosphor-icons/react/dist/csr/BookOpen';
import { Package } from '@phosphor-icons/react/dist/csr/Package';
import { GearSix } from '@phosphor-icons/react/dist/csr/GearSix';
import { useAuth } from '../hooks/useAuth';
import { useAppStore, selectHasBundle, selectIsOwnerTier } from '../lib/store';
import { COLLECTIONS_TAB_PATH } from '../lib/sentPaths';
import { ADMIN_CONNECTION_ROUTES, getVisibleAdminItemIds } from './navigationConnections';

// The Manage rooms, in one place. Six since 2026-12-25, when Curate became
// part of the others, each named for the job being done (the shelf, selling, who you know, hosting,
// what the shop puts out, running the shop), with the screens that job uses
// under it. The plan and the reasoning: todo/plans/archive/manage-regroup.md.
//
// The desktop column beside the rail and the phone's site panel both read
// this list, so a room added here appears on
// both, with the same word, and neither can drift from the other the way the
// tool registry and the sidebar once did (Customers vs People, Contributors
// vs Tea Masters). Visibility is decided by `getVisibleAdminItemIds`, one rule
// per entry, matching the gate on the route it leads to. One word per route:
// no two rows share a destination and no word leads to two places, which
// manageNav.oneWord.test.ts holds for this list and Your Table's brown row.

export interface ManageChild {
  id: string;
  path: string;
  label: string;
  /** Belongs to the room but is reached from the room's own page, so it takes no tab above it. */
  inPage?: true;
}

export interface ManageItem {
  id: string;
  label: string;
  path: string;
  Icon: ComponentType<IconProps>;
  children?: ManageChild[];
}

export interface ManageNav {
  /** Every room the signed-in person may open, Settings included. */
  items: ManageItem[];
  /**
   * Today, the owner's overview (the old Dashboard), now part of Your Table
   * (Adrian, 2026-12-02). It is not a room: the word Manage at the top of the
   * column opens it. Null for anyone but the owner tier, who alone sees it.
   */
  today: { label: string; path: string } | null;
  /** True when there is at least one room to show. */
  hasManageRoom: boolean;
  /** True when Settings is among the rooms (an owner-tier signal). */
  hasSettingsRoute: boolean;
  /** The curator bit: may create collections without any other capability. */
  canCreateCollections: boolean;
  /**
   * The rooms the ACTIVE TABLE grants, with the legacy platform-staff escape
   * hatch switched off. The rail may show a platform account every room at
   * every table; a door that opens onto a shop has to follow the table's own
   * grant, or a global owner sitting at a table as a member is handed a door
   * that refuses them on the other side.
   */
  tableItems: ManageItem[];
  hasTableRoom: boolean;
}

/** What the list itself depends on, beyond the per-room gates. */
export interface ManageListFlags {
  hasCatalog: boolean;
  hasSell: boolean;
  hasPublish: boolean;
  isAdmin: boolean;
  isOwnerTier: boolean;
  platformRole: unknown;
  /** The stock bundle; purchases open to it as well as to an owner. */
  hasStock?: boolean;
}

/** Today lives on Your Table since 2026-12-02; /admin/dashboard redirects here. */
export const TODAY_PATH = '/account';

/**
 * Every Manage room before the gates, as a pure function so the one-word guard
 * can read the same list the column and the site panel render. A room shows
 * when its own route admits the person (navigationConnections.ts); each child
 * carries the gate of the route it opens, so a room never lists a door that
 * refuses.
 */
export function buildManageItems(f: ManageListFlags): ManageItem[] {
  const owner = f.isOwnerTier || f.isAdmin;
  return [
    // The shelf.
    {
      id: 'inventory', label: 'Stock', Icon: Package, path: '/admin/stock',
      children: [
        // Drafts is a chip on Stock's filter row and a choice in its Stock menu (Adrian, 2026-12-20), not a tab.
        // Each of these opens from the part of Stock it belongs beside (ManagePageLink).
        // Portions sent out and received together: a word on Samples.
        ...(f.hasCatalog ? [{ id: 'samples', path: sampleBatchesHref(), label: 'Sample batches', inPage: true as const }] : []),
        // What the shop buys from its suppliers (a People tab until 2026-09-29): a word on On the way.
        ...(owner || f.hasStock ? [{ id: 'purchases', path: '/admin/purchase-orders', label: 'Purchases', inPage: true as const }] : []),
        // What was paid to whom, by month: a word beside Purchases that opens in On the way's side bar.
        ...(f.hasCatalog ? [{ id: 'spending', path: SPENDING_PATH, label: 'Spending', inPage: true as const }] : []),
        ...(!f.hasSell && !f.isAdmin && f.hasStock
          ? [{ id: 'wholesale', path: '/admin/activity?tab=wholesale', label: 'Wholesale' }]
          : []),
      ],
    },
    // Selling. Follows its route's one gate, the sell bundle.
    {
      id: 'orders', label: 'Sales', Icon: Receipt, path: '/admin/activity',
      children: f.hasSell || f.isAdmin
        ? [
          // A tab of the Sales page (Adrian, 2026-12-25; it sat under Publish).
          ...(f.hasPublish || f.isAdmin ? [{ id: 'collections', path: COLLECTIONS_TAB_PATH, label: 'Collections' }] : []),
          { id: 'wholesale', path: '/admin/activity?tab=wholesale', label: 'Wholesale' },
        ]
        : [],
    },
    // Who you know. Its own room so a member who gathers or publishes, and so
    // cannot open Sales, still reaches the people they work with.
    {
      id: 'people', label: 'People', Icon: AddressBook, path: '/admin/people',
      // A tab of the People page (Adrian, 2026-12-25; it sat under Publish).
      children: [
        ...(owner ? [{ id: 'contributors', path: ADMIN_CONNECTION_ROUTES.teaMasters, label: 'Hosts' }] : []),
        // Carrying other houses' teas into this shop, and Teajia Bali's teas at wholesale prices: words in Suppliers' View.
        ...(f.hasCatalog ? [{ id: 'network', path: '/admin/network?tab=catalog', label: 'Network', inPage: true as const }, { id: 'catalog', path: '/admin/catalog', label: 'Teajia Catalog', inPage: true as const }] : []),
      ],
    },
    // Hosting: tables and tastings are one list, and Places is a word at its top (Adrian, 2026-12-24).
    {
      id: 'events', label: 'Sessions', Icon: CalendarBlank, path: '/admin/events',
      children: [
        { id: 'tastings', path: '/admin/tasting-events', label: 'Tastings', inPage: true },
        { id: 'venues', path: '/admin/venues', label: 'Places', inPage: true },
      ],
    },
    // What the shop puts out. The room opens on the magazine, its first shelf.
    {
      id: 'publish', label: 'Publish', Icon: BookOpen, path: '/admin/magazine',
      children: [
        // Whoever publishes but does not sell cannot open Sales, so Collections stays here for them.
        ...(f.hasSell || f.isAdmin ? [] : [{ id: 'collections', path: '/admin/collections', label: 'Collections' }]),
        // Tasting notes guests wrote, waiting to be published.
        { id: 'guest-notes', path: '/admin/tasting-notes', label: 'Guest notes' },
        { id: 'wisdom', path: '/admin/wisdom', label: 'Wisdom' },
      ],
    },
    // Running the shop. An access manager who is not an owner may open Members
    // and nothing else here, so for them the room opens straight onto it.
    owner
      ? {
          id: 'settings', label: 'Settings', Icon: GearSix, path: '/admin/account-settings',
          children: [
            { id: 'members', path: '/admin/access', label: 'Members' },
            // Where products imply a relationship nobody recorded (a People tab until 2026-09-29).
            { id: 'audit', path: '/admin/audit', label: 'Audit' },
          ],
        }
      : { id: 'settings', label: 'Settings', Icon: GearSix, path: '/admin/access' },
  ];
}

export function useManageNav(): ManageNav {
  const auth = useAuth();
  const hasCatalog = useAppStore(s => selectHasBundle(s, 'catalog'));
  const hasSell = useAppStore(s => selectHasBundle(s, 'sell'));
  const hasPublish = useAppStore(s => selectHasBundle(s, 'publish'));
  const hasStock = useAppStore(s => selectHasBundle(s, 'stock'));
  const hasGather = useAppStore(s => selectHasBundle(s, 'gather'));
  const hasMembers = useAppStore(s => selectHasBundle(s, 'members'));
  const platformRole = useAppStore(s => s.platformRole);
  const isOwnerTier = useAppStore(selectIsOwnerTier);
  const canCreateCollections = auth.user?.canCreateCollections ?? false;

  const all = buildManageItems({ hasCatalog, hasSell, hasPublish, hasStock, isAdmin: auth.isAdmin, isOwnerTier, platformRole });

  const visibleIds = new Set(getVisibleAdminItemIds(
    { isAdmin: auth.isAdmin, isOwnerTier, hasCatalog, hasStock, hasSell, hasGather, hasPublish, hasMembers },
    all.map(item => item.id),
  ));
  const items = all.filter(item => visibleIds.has(item.id));
  const tableIds = new Set(getVisibleAdminItemIds(
    { isAdmin: false, isOwnerTier, hasCatalog, hasStock, hasSell, hasGather, hasPublish, hasMembers },
    all.map(item => item.id),
  ));
  const tableItems = all.filter(item => tableIds.has(item.id));

  return {
    items,
    // Today's part of Your Table shows to the owner tier and nobody else.
    today: isOwnerTier ? { label: 'Today', path: TODAY_PATH } : null,
    hasManageRoom: auth.isAuthenticated && (items.length > 0 || canCreateCollections),
    hasSettingsRoute: items.some(item => item.id === 'settings'),
    canCreateCollections,
    tableItems,
    hasTableRoom: auth.isAuthenticated && (tableItems.length > 0 || canCreateCollections),
  };
}

/**
 * Whether a Manage path is where the person is standing. A path with a query
 * (`/admin/network?tab=wholesale`) matches only when every parameter it names
 * agrees, so Sales' Wholesale and People's Network, two tabs of one screen,
 * light their own room and not each other's. A plain path also matches its own
 * detail pages (`/admin/events/123` is still Sessions).
 */
export function isManagePathActive(path: string, pathname: string, search = ''): boolean {
  const [base, query] = path.split('?');
  // An open collection keeps its own address, under the Sales tab that lists it.
  if (path === COLLECTIONS_TAB_PATH && pathname.startsWith('/admin/collections')) return true;
  if (query) {
    if (pathname !== base) return false;
    const here = new URLSearchParams(search);
    return [...new URLSearchParams(query)].every(([k, v]) => here.get(k) === v);
  }
  return pathname === base || pathname.startsWith(base + '/');
}

/** Every screen of a room under its own word, the room itself last, for naming where someone stands. */
export const roomPages = (room: ManageItem): RoomTab[] => [...screens(room), { id: room.id, path: room.path, label: room.label }];

export interface RoomTab { id: string; path: string; label: string }

/**
 * The tabs across the top of a Manage room's page (ManageRoomTabs): the room
 * itself first, under its own word, then its screens. A child that is only
 * a `?tab=` of the room's own page is left out, because that page already
 * draws its own tabs (Sales' Wholesale is a tab of the Sales screen), and a
 * second row naming the same choice would be two controls for one thing. So
 * is one the room's page opens itself (`inPage`: Sessions' tastings and Places).
 */
export function roomTabs(room: ManageItem): RoomTab[] {
  return [{ id: room.id, path: room.path, label: room.label }, ...screens(room).filter(c => !c.inPage)];
}

function screens(room: ManageItem): ManageChild[] {
  const base = room.path.split('?')[0];
  return (room.children ?? []).filter(c => {
    const [childBase, query] = c.path.split('?');
    return !(childBase === base && query && new URLSearchParams(query).has('tab'));
  });
}
