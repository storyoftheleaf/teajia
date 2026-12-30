import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type PublicWisdomNodeState, type PublicWisdomNodeType } from '../../lib/api';
import type { Found } from '../../wisdom/reference/wisdomSearch';
import { PAGE } from './frame';

export type { PublicWisdomNodeState } from '../../lib/api';

type WisdomEntry = { id: string; name: string };

/** The owner has taken this page off the public reference. */
export const isWithheld = (state: PublicWisdomNodeState) => state.public_state === 'hidden' || state.is_public === false;

const PAGE_OF: Record<string, string[]> = { tea_type: ['type', 'family'], mark: ['mark', 'grade'], named_tea: ['named'] };

/** A page an owner has hidden, and a bush whose plant page is hidden, are never found. */
export function hiddenFrom(states: readonly PublicWisdomNodeState[]) {
  const hidden = new Set(states.filter(isWithheld)
    .flatMap(state => (PAGE_OF[state.node_type] ?? [state.node_type]).map(kind => `/wisdom/${kind}/${state.node_id}`)));
  return (hit: Pick<Found, 'href' | 'at'>) => hidden.has(hit.href.split('?')[0]) || (hit.href.includes('?name=') && hidden.has(`/wisdom/cultivar/${hit.at}`));
}

export function filterPublicWisdomEntries<T extends WisdomEntry>(
  nodeType: PublicWisdomNodeType,
  entries: readonly T[],
  states: readonly PublicWisdomNodeState[],
): T[] {
  const withheld = new Set(
    states
      .filter(state => state.node_type === nodeType && isWithheld(state))
      .map(state => state.node_id),
  );
  return entries.filter(entry => !withheld.has(entry.id));
}

export function buildWisdomCollectionData<T extends WisdomEntry>({
  name,
  description,
  entries,
  pathFor,
}: {
  name: string;
  description: string;
  entries: readonly T[];
  pathFor: (entry: T) => string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    inLanguage: 'en',
    isPartOf: { '@type': 'WebSite', name: 'Teajia' },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: entries.length,
      itemListElement: entries.map((entry, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: entry.name,
        url: pathFor(entry),
      })),
    },
  };
}

type VisibilityStatus = 'loading' | 'ready' | 'error';

let asking: ReturnType<typeof api.publicWisdom.states> | null = null;
/** One request for everything that asks while it is on its way, such as every sentence on a page. */
const askStates = () => (asking ??= api.publicWisdom.states().finally(() => { asking = null; }));

export function usePublicWisdomVisibility() {
  const [request, setRequest] = useState<{ status: VisibilityStatus; states: PublicWisdomNodeState[]; retry: number }>(() =>
    typeof window === 'undefined'
      ? { status: 'ready', states: [], retry: 0 }
      : { status: 'loading', states: [], retry: 0 },
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    setRequest(current => ({ ...current, status: 'loading', states: [] }));
    askStates().then(
      data => {
        if (active) setRequest(current => ({ ...current, status: 'ready', states: data.states }));
      },
      () => {
        if (active) setRequest(current => ({ ...current, status: 'error', states: [] }));
      },
    );
    return () => { active = false; };
  }, [request.retry]);

  const retry = useCallback(() => setRequest(current => ({ ...current, retry: current.retry + 1 })), []);
  return { status: request.status, states: request.states, retry };
}

export function usePublicWisdomEntries<T extends WisdomEntry>(
  nodeType: PublicWisdomNodeType,
  entries: readonly T[],
) {
  const { status, states, retry } = usePublicWisdomVisibility();
  const publicEntries = useMemo(
    () => status === 'ready' ? filterPublicWisdomEntries(nodeType, entries, states) : [],
    [entries, nodeType, states, status],
  );
  return { status, entries: publicEntries, retry };
}

export const WisdomIndexVisibilityNotice: React.FC<{
  status: Exclude<VisibilityStatus, 'ready'>;
  onRetry: () => void;
}> = ({ status, onRetry }) => (
  <article className={PAGE}>
    {status === 'loading' ? (
      <section className="mx-auto min-h-[60vh] max-w-3xl px-6 py-16" aria-label="Wisdom index loading">
        <div className="h-40 animate-pulse rounded-md bg-tea-accent-sub" />
      </section>
    ) : (
      <section className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 text-center" role="alert">
        <h1 className="font-display text-ui-28 text-tea-text">Wisdom index cannot be checked</h1>
        <p className="mt-3 text-ui-13 leading-relaxed text-tea-text-sec">
          Its publication state is temporarily unavailable, so the index is withheld.
        </p>
        <button type="button" onClick={onRetry} className="tap-target mt-5 text-ui-12 text-tea-gold hover:text-tea-gold-lt">
          Try again
        </button>
      </section>
    )}
  </article>
);
