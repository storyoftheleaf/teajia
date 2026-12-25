import { describe, expect, it } from 'vitest';
import { buildManageItems, roomTabs } from './manageNav';

const EVERYTHING = buildManageItems({
  hasCatalog: true, hasSell: true, hasPublish: true, isAdmin: true, isOwnerTier: true, platformRole: 'owner',
});
const room = (id: string) => EVERYTHING.find(item => item.id === id)!;

describe('the tabs across the top of a Manage room', () => {
  it('opens with the room itself, under the word its drawer button uses', () => {
    const tabs = roomTabs(room('publish'));
    expect(tabs[0]).toEqual({ id: 'publish', path: room('publish').path, label: 'Publish' });
    expect(tabs.map(t => t.label)).toEqual(['Publish', 'Guest notes', 'Wisdom']);
  });

  it("leaves out a child that is only a tab of the room's own page", () => {
    // Sales' Collections and Wholesale are /admin/activity?tab=..., tabs the Sales screen draws itself.
    expect(roomTabs(room('orders')).map(t => t.id)).toEqual(['orders']);
  });

  it('keeps Collections under Publish for someone who publishes but cannot open Sales', () => {
    const rooms = buildManageItems({ hasCatalog: false, hasSell: false, hasPublish: true, isAdmin: false, isOwnerTier: false, platformRole: null });
    expect(roomTabs(rooms.find(item => item.id === 'publish')!).map(t => t.label)).toEqual(['Publish', 'Collections', 'Guest notes', 'Wisdom']);
    expect(rooms.find(item => item.id === 'orders')!.children).toEqual([]);
  });

  it('keeps a child on the same page that is not one of its tabs', () => {
    expect(roomTabs(room('curate')).map(t => t.id)).toContain('samples');
  });

  it('leaves out the screens Sessions opens from its own page', () => {
    expect(roomTabs(room('events'))).toHaveLength(1);
  });

  it('leaves Hosts to the tabs People draws itself', () => {
    expect(roomTabs(room('people'))).toHaveLength(1);
  });
});
