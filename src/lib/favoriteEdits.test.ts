import { describe, expect, it } from 'vitest';
import { acknowledgeFavorite, applyFavoriteEdits, favoriteEditTime, pendingFavorites, recordFavoriteRemoval, setPendingFavorite } from './favoriteEdits';

describe('pending favorite edits', () => {
  it('keeps separate pending intents for each person and table', () => {
    const original = { userId: 'first-buyer', accountId: 'shop-a' };
    const otherTable = { userId: original.userId, accountId: 'shop-b' };
    const otherUser = { userId: 'second-buyer', accountId: original.accountId };
    const personal = { userId: original.userId, accountId: null };
    setPendingFavorite(original, 'red', true);
    expect(pendingFavorites(original)).toEqual([{ id: 'red', saved: true, requestedAt: expect.any(Number) }]);
    expect(pendingFavorites(otherTable)).toEqual([]);
    expect(pendingFavorites(otherUser)).toEqual([]);
    expect(pendingFavorites(personal)).toEqual([]);
  });

  it('replaces old saves for one tea across the person’s pending table edits', () => {
    const original = { userId: 'remove-across-tables', accountId: 'shop-a' };
    const alternate = { userId: original.userId, accountId: 'shop-b' };
    const otherUser = { userId: 'keep-across-tables', accountId: 'shop-a' };
    for (const scope of [original, alternate, otherUser]) setPendingFavorite(scope, 'red', true);
    setPendingFavorite(alternate, 'white', true);
    const removedAt = favoriteEditTime();
    recordFavoriteRemoval(original.userId, 'red', removedAt);
    expect(pendingFavorites(original)).toEqual([{ id: 'red', saved: false, requestedAt: removedAt }]);
    expect(pendingFavorites(alternate)).toEqual([
      { id: 'red', saved: false, requestedAt: removedAt },
      { id: 'white', saved: true, requestedAt: expect.any(Number) },
    ]);
    expect(pendingFavorites(otherUser)).toEqual([{ id: 'red', saved: true, requestedAt: expect.any(Number) }]);
    setPendingFavorite(original, 'red', true);
    expect(pendingFavorites(original)[0].saved).toBe(true);
  });

  it('keeps a later remove when an older save is acknowledged', () => {
    const scope = { userId: 'rapid-toggle', accountId: 'shop-a' };
    setPendingFavorite(scope, 'red', true);
    const [saving] = pendingFavorites(scope);
    setPendingFavorite(scope, 'red', false);
    acknowledgeFavorite(scope, saving);
    expect(applyFavoriteEdits(['white', 'red'], pendingFavorites(scope))).toEqual(['white']);
    const [removing] = pendingFavorites(scope);
    acknowledgeFavorite(scope, removing);
    expect(pendingFavorites(scope)).toEqual([]);
  });
});
