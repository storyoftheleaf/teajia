// Two facts about a Library tea that every "needs you" rule reads. Plain
// shapes, so the site and the worker can both ask them of their own rows.

export interface SampleFacts {
  sampleState?: string | null;
  isSample?: boolean | null;
}

export interface TastingFacts {
  sampleState?: string | null;
  /** The tasting's answers. Any answer at all means it has been tasted. */
  tasting?: object | null;
}

/** Durable sample identity. `isSample` is read only as a legacy fallback for
 * rows created before sample_state existed. */
export function entryIsSample(entry: SampleFacts): boolean {
  return entry.sampleState != null || entry.isSample === true;
}

/** Shelf lifecycle is tasting evidence even when its notes have not been
 * published into the Curate taxonomy. */
export function entryHasBeenTasted(entry: TastingFacts): boolean {
  return entry.sampleState === 'tasted' || Boolean(entry.tasting && Object.values(entry.tasting)
    .some((value) => Array.isArray(value) ? value.length > 0 : value != null));
}
