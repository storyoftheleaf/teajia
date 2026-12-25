// What every part of the host's page for one table shares (Launch 2, H4).
// Each part of /account/host/:id (?part=guests|teas|way|after) is one
// component taking these props. Other slices fill the empty ones:
//   teas  -> HostTeaPicker      (src/components/host/HostTeaPicker.tsx, H6)
//   way   -> WalkthroughEditor  (src/components/host/WalkthroughEditor.tsx, H8)
//   after -> HostTableAfter     (src/components/host/HostTableAfter.tsx), which
//            mounts GuestBookPrivate (src/components/host/GuestBookPrivate.tsx, H9)
import type { HostedTableDetail, HostedTableDoor, HostedTableGuest } from '../../lib/hostingApi';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';

export interface HostTablePartProps {
  tableId: string;
  detail: HostedTableDetail;
}

export const hostTableQueryKey = (id: string) => ['host-table', id] as const;

export const hostText = `${TYPOGRAPHY_CLASSES.body} text-tea-text-sec`;
export const hostSmallText = `${TYPOGRAPHY_CLASSES.bodyLight} text-tea-text-sec`;

// The table's own page stands on the card's ground (hostTablePage.css): its
// heads, labels and rows are written in the card's serif, with hairlines.
export const hostHead = 'htp-head';
export const hostSubhead = 'htp-sub';
export const hostLabel = 'htp-label';
export const tableText = 'htp-text';
export const tableQuiet = 'htp-quiet';

/** Under the Area field: what it is for, and that it is never the way in (H13 finding 1). */
export const TABLE_AREA_HINT = 'Shown to anyone with the link, such as a neighbourhood. Never the address.';

export const DOOR_WORDS: Record<HostedTableDoor, string> = {
  request: 'I say yes to each guest',
  link: 'Anyone with the link has a seat',
  // Launch 3, J10: found more widely; the host still says yes to each guest.
  open: 'People on Teajia can find it, and I say yes to each guest',
};

/** What each way means for a guest, said once under it on the table's card. */
export const DOOR_HAPPENS: Record<HostedTableDoor, string> = {
  request: 'Guests ask for a seat. You say yes or no to each.',
  link: 'Whoever has the link writes their name and is seated.',
  open: 'People on Teajia can find the table and ask. You say yes to each.',
};

/** Only automatic seating needs additional permission. */
export const DOOR_LATER = 'You can host now and confirm each guest. Automatic seating needs separate approval.';

/** The stored door as one of the three, an older NULL read as by request. */
export const doorOf = (door: HostedTableDetail['table']['door']): HostedTableDoor =>
  door === 'link' || door === 'open' ? door : 'request';

/** The table's day and time, in the table's own time zone. */
export function tableWhen(eventDate: string, timezone: string | null): string {
  const at = new Date(eventDate);
  if (Number.isNaN(at.getTime())) return eventDate;
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short', timeZone: timezone ?? undefined }).format(at);
  } catch {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'short' }).format(at);
  }
}

/** Whether the table's time has come. */
export function tableHasBegun(eventDate: string, now = Date.now()): boolean {
  const at = Date.parse(eventDate);
  return Number.isFinite(at) && at <= now;
}

/** A WhatsApp link to one guest, only when they gave a phone number. */
export function guestWhatsApp(guest: Pick<HostedTableGuest, 'phone'>, text?: string): string | null {
  const digits = guest.phone?.replace(/\D/g, '') ?? '';
  if (digits.length < 6) return null;
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

type SeatTable = Pick<HostedTableDetail['table'], 'event_date' | 'link' | 'has_address'>;

/** What a host's Yes says to the guest, with the invitation's link. The way in is named only once the host has written the address. */
export function seatMessage(table: Pick<SeatTable, 'link' | 'has_address'>): string {
  return `You have a seat. Open the invitation again to see ${table.has_address === 0 ? 'it' : 'the way in'}. ${table.link}`;
}

/** WhatsApp to a guest with a seat at a table still to come: the good news already written, for the host to send. */
export function seatWhatsApp(guest: Pick<HostedTableGuest, 'phone'>, table: SeatTable): string | null {
  return guestWhatsApp(guest, tableHasBegun(table.event_date) ? undefined : seatMessage(table));
}

/** The words that go with a guest's thank-you link, the same in WhatsApp and in an email. */
export function thanksMessage(title: string, link: string): string {
  return `Thank you for sitting at ${title}. Here is a place to keep the sit: ${link}`;
}

/**
 * How a thank-you is sent, as the invitation is: WhatsApp to the guest's own number when they gave one,
 * else an email the host addresses themselves (the guest's email is never handed to the host).
 */
export function thanksSends(guest: Pick<HostedTableGuest, 'phone'>, title: string, link: string) {
  const text = thanksMessage(title, link);
  return {
    whatsapp: guestWhatsApp(guest, text),
    email: `mailto:?subject=${encodeURIComponent(`Thank you for sitting at ${title}`)}&body=${encodeURIComponent(text)}`,
  };
}

/** The host's own page for one table, where the recap's Back returns to. */
export function hostTablePath(tableId: string): string {
  return `/account/host/${encodeURIComponent(tableId)}`;
}

export interface TableLink { key: 'page' | 'recap' | 'tea-table' | 'card'; to: string; label: string }

/**
 * Where a table's own page leads on (review U1-2, U1-14): the page guests see, the recap in Manage,
 * the Tea Table, and the card to print. One tap each from the page of the table, shown only when the part's own switch
 * is open and the person can use the place (Manage and the card are the shop owner's).
 */
export function tableLinks(
  table: { id: string; slug: string; public_visibility: string; lifecycle_status: string },
  open: { isAdmin: boolean; teaTable: boolean; card: boolean },
): TableLink[] {
  const links: TableLink[] = [];
  // A table still held as a draft has no page yet.
  if (table.slug && table.lifecycle_status !== 'draft') {
    links.push({ key: 'page', to: `/event/${encodeURIComponent(table.slug)}`, label: 'See the table’s page' });
  }
  if (open.isAdmin) {
    links.push({
      key: 'recap',
      to: `/admin/events/${encodeURIComponent(table.id)}?tab=post-session`,
      label: open.teaTable ? 'Write the recap and share it on the Tea Table' : 'Write the recap',
    });
  }
  if (open.teaTable) links.push({ key: 'tea-table', to: '/tea-table', label: 'See the Tea Table' });
  if (open.isAdmin && open.card && table.slug && table.public_visibility === 'public'
    && !['cancelled', 'archived'].includes(table.lifecycle_status)) {
    links.push({ key: 'card', to: `/admin/events/${encodeURIComponent(table.slug)}/card`, label: 'Print a card for the table' });
  }
  return links;
}
