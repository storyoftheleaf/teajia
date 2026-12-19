import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { paintShelfSnapshot, readShelfSnapshot, shelfSnapshotKey } from './shelfSnapshot';

describe('Stock shelf snapshot', () => {
  it('never paints over a shelf that already has rows', async () => {
    const client = new QueryClient();
    client.setQueryData(['products', 'a', 'u'], [{ id: 'live' }]);
    expect(await paintShelfSnapshot(client, ['products', 'a', 'u'], shelfSnapshotKey('a', 'u'), () => true)).toBe(false);
    expect(client.getQueryData(['products', 'a', 'u'])).toEqual([{ id: 'live' }]);
  });

  it('reads nothing where the browser keeps no store', async () => {
    expect(await readShelfSnapshot(shelfSnapshotKey('a', 'u'))).toBeNull();
    const client = new QueryClient();
    expect(await paintShelfSnapshot(client, ['products', 'a', 'u'], shelfSnapshotKey('a', 'u'), () => true)).toBe(false);
    expect(client.getQueryData(['products', 'a', 'u'])).toBeUndefined();
  });

  it('keys each account and person apart', () => {
    expect(shelfSnapshotKey('a', 'u')).not.toBe(shelfSnapshotKey('a', 'v'));
    expect(shelfSnapshotKey('a', 'u')).not.toBe(shelfSnapshotKey('b', 'u'));
  });
});
