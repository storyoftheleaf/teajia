/**
 * The Wisdom Base's generated pages, claims and composed entries, kept off a tea page's first
 * load. They are about 190 KiB gzip and grow with every sourced chip, so the
 * shop's tea page, a /c/ link and the vendor screens read them from here: the
 * bindings start empty and fill when `loadWisdomData()` brings the data in.
 * Wisdom's own pages import `wisdomDataEager.ts`, which fills them at once.
 *
 * Read the bindings at call time (inside a function or render), never into a
 * module-level constant; use `wisdomDerived()` for a lookup built from them.
 * A component that shows something built from them calls `useWisdomData()` so
 * it draws again once the data is here.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { PublicClaim } from './claims';
import type { ComposedEntry } from './composedEntry';
import type { GENERATED_TEA_REFERENCE_REGISTRY as Registry } from './generatedPages';

type RegistryType = typeof Registry;

export let GENERATED_CLAIMS: readonly PublicClaim[] = [];
export let GENERATED_TEA_REFERENCE_REGISTRY: RegistryType = { schemaVersion: 1, pages: [], sources: [] } as unknown as RegistryType;
/** Approved composed entries keyed by product id (generatedEntries.ts), off first load too. */
export let GENERATED_ENTRIES: Readonly<Record<string, ComposedEntry>> = {};
export let GENERATED_TEA_REFERENCE_PAGES: RegistryType['pages'] = GENERATED_TEA_REFERENCE_REGISTRY.pages;

let version = 0;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Fills the bindings. Called by wisdomDataEager.ts, statically or through loadWisdomData(). */
export function provideWisdomData(claims: readonly PublicClaim[], registry: RegistryType, entries: Readonly<Record<string, ComposedEntry>>): void {
  if (version > 0) return;
  GENERATED_CLAIMS = claims;
  GENERATED_ENTRIES = entries;
  GENERATED_TEA_REFERENCE_REGISTRY = registry;
  GENERATED_TEA_REFERENCE_PAGES = registry.pages;
  version += 1;
  listeners.forEach(listener => listener());
}

export function wisdomDataReady(): boolean {
  return version > 0;
}

/** Brings the data in once; later calls share the same wait. */
export function loadWisdomData(): Promise<void> {
  if (version > 0) return Promise.resolve();
  loading ??= import('./wisdomDataEager').then(() => undefined, error => { loading = null; throw error; });
  return loading;
}

/** A lookup built from the data, rebuilt once when the data arrives. */
export function wisdomDerived<T>(build: () => T): () => T {
  let builtAt = -1;
  let value: T;
  return () => {
    if (builtAt !== version) { value = build(); builtAt = version; }
    return value;
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Starts the load and draws the caller again when the data is here. Returns whether it is here. */
export function useWisdomData(): boolean {
  const ready = useSyncExternalStore(subscribe, wisdomDataReady, wisdomDataReady);
  useEffect(() => { if (!ready) loadWisdomData().catch(() => undefined); }, [ready]);
  return ready;
}
