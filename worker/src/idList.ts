/**
 * "Any of these ids", for a list that can grow.
 *
 * D1 refuses a statement that binds more than 100 values, so `IN (?, ?, ...)`
 * with one mark per id works while a list is short and fails the whole page
 * once it passes a hundred orders, guests or collections. The list goes in as
 * one JSON value instead: `WHERE id IN ${ID_LIST}` with `idList(ids)` bound in
 * its place. An empty list matches nothing.
 */
export const ID_LIST = '(SELECT value FROM json_each(?))';

export function idList(ids: Iterable<unknown>): string {
  return JSON.stringify([...ids]);
}
