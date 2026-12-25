/** A tea's own record (its quote, tastings, photos and orders), open in Stock:
 *  a sample there, or the record a tea on the shelf was bought from. Here so the
 *  site and the worker's links build it the same way. */
export function sharedTeaRecordHref(entryId: string): string {
  return `/admin/stock?view=samples&panel=${encodeURIComponent(`curate:${entryId}`)}`;
}
