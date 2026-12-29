/**
 * The search on the Wisdom front page (Adrian, 2026-12-29, "the way in"): the field, what
 * it offers before a word is typed, and what it finds. It understands how people talk
 * ("smoky", "duck shit"): `searchWisdom` reads the pages' own sentences, and each answer
 * shows the sentence that made it one.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { ThumbImage } from '../../components/shared/ThumbImage';
import { LoadFailed } from '../../components/shared/LoadFailed';
import { brushName, type Web } from '../../wisdom/web';
import { searchWisdom, type Found, type FoundIn, type WisdomIndex } from '../../wisdom/reference/wisdomSearch';
import { pictureOf } from './WisdomPlate';
import { useWebData } from './WisdomWeb';
import type { PublicWisdomNodeState } from './publicIndexVisibility';
import { NoMatch, type HoldingHit } from './wisdomShared';
import './wisdomWeb.css';

/** What people say, and the tea that answers it. wisdomSearch.test.ts holds each to the search itself. */
export const SAY_IT: ReadonlyArray<{ say: string; name: string; native: string; more?: boolean }> = [
  { say: 'smoky', name: 'Lapsang Souchong', native: '正山小种', more: true },
  { say: 'duck shit', name: 'Ya Shi Xiang', native: '鸭屎香' },
  { say: 'big red robe', name: 'Da Hong Pao', native: '大红袍' },
  { say: 'honey orchid', name: 'Mi Lan Xiang', native: '蜜兰香' },
  { say: 'cinnamon', name: 'Rou Gui', native: '肉桂' },
  { say: 'chicken coop', name: 'Jilong Kan', native: '鸡笼刊' },
];

export const WisdomSearchField: React.FC<{
  query: string; open: boolean; onOpen: () => void; onType: (text: string) => void;
}> = ({ query, open, onOpen, onType }) => {
  const field = useRef<HTMLInputElement>(null);
  const typed = useRef(query);
  // The field keeps its own fast typing; Back, a link or a reload sets it from the address.
  useEffect(() => {
    if (query === typed.current) return;
    typed.current = query;
    if (field.current) field.current.value = query;
  }, [query]);
  const type = (text: string) => { typed.current = text; onType(text); };
  return (
    <div role="search" className="wisdom-find">
      <Search size={17} strokeWidth={1.5} aria-hidden />
      <input
        ref={field}
        type="search"
        defaultValue={query}
        onClick={() => { if (!open) onOpen(); }}
        onChange={event => type(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        placeholder="Search a tea, a place or a word"
        aria-label="Search a tea, a place or a word"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
      />
      {open && (query
        ? <button type="button" className="btn-quiet" onClick={() => { type(''); if (field.current) { field.current.value = ''; field.current.focus(); } }}>Clear</button>
        : <Link to="/wisdom" className="btn-quiet">Close</Link>)}
    </div>
  );
};

export const SayItYourWay: React.FC = () => (
  <section>
    <h2 className="wisdom-kick">Say it your way</h2>
    <ul className="wisdom-say">
      {SAY_IT.map(({ say, name, native, more }) => (
        <li key={say}>
          <Link to={`/wisdom?q=${encodeURIComponent(say)}`}>
            <b>{say}</b>
            <span>{name} <i lang="zh">{native}</i>{more ? ' and more' : ''}</span>
          </Link>
        </li>
      ))}
    </ul>
  </section>
);

/** The pages' own words, brought in when the search opens. A failed load leaves the names working. */
export function useWisdomIndex(open: boolean): { index: WisdomIndex | null; failed: boolean; retry: () => void } {
  const [index, setIndex] = useState<WisdomIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const missing = !index;
  useEffect(() => {
    if (!open || !missing) return undefined;
    let here = true;
    setFailed(false);
    import('../../wisdom/reference/wisdomSearchData').then(data => data.loadWisdomIndex())
      .then(ready => { if (here) setIndex(ready); }, () => { if (here) setFailed(true); });
    return () => { here = false; };
  }, [open, missing, attempt]);
  return { index, failed, retry: () => setAttempt(count => count + 1) };
}

const Tile: React.FC<{ web: Web; hit: Found }> = ({ web, hit }) => {
  const node = hit.at ? web.N.get(hit.at) : undefined;
  const picture = node && (pictureOf(web, node.id) ?? node.leaf);
  const brush = brushName({ cn: hit.chineseName });
  return (
    <span className="wisdom-found-tile" aria-hidden>
      {picture ? <ThumbImage src={picture} size={56} /> : [...brush].slice(0, 2).join('') || hit.name.slice(0, 1)}
    </span>
  );
};

const FoundRow: React.FC<{ web: Web; hit: Found; tea: boolean }> = ({ web, hit, tea }) => (
  <li>
    <Link to={hit.href} className={`wisdom-found${tea ? ' is-tea' : ''}`}>
      {tea && <Tile web={web} hit={hit} />}
      <span>
        <b>{hit.name}{hit.chineseName && hit.chineseName !== hit.name && <> <i lang="zh">{hit.chineseName}</i></>}</b>
        {hit.under && <small>{hit.under}</small>}
        {hit.words && <span className="wisdom-found-words">{hit.words.map((piece, at) => (piece.lit ? <mark key={at}>{piece.text}</mark> : piece.text))}</span>}
      </span>
    </Link>
  </li>
);

const FIRST = { teas: 8, rest: 4 };

const FoundGroupList: React.FC<{ web: Web; found: FoundIn; lead: boolean }> = ({ web, found, lead }) => {
  const [all, setAll] = useState(false);
  const most = lead ? FIRST.teas : FIRST.rest;
  const shown = all || found.hits.length <= most + 1 ? found.hits : found.hits.slice(0, most);
  return (
    <section>
      <h2 className="wisdom-kick is-ruled">{found.label} <span>{found.hits.length}</span></h2>
      <ul>{shown.map(hit => <FoundRow key={`${hit.href}${hit.name}`} web={web} hit={hit} tea={found.group === 'teas'} />)}</ul>
      {shown.length < found.hits.length && (
        <button type="button" className="btn-quiet mt-2 -ml-2" onClick={() => setAll(true)}>Show {found.hits.length - shown.length} more</button>
      )}
    </section>
  );
};

const PAGE_OF: Record<string, string[]> = { tea_type: ['type', 'family'], mark: ['mark', 'grade'], named_tea: ['named'] };

/** A page an owner has hidden, and a bush whose plant page is hidden, are never found. */
export function hiddenFrom(states: readonly PublicWisdomNodeState[]) {
  const hidden = new Set(states.filter(state => state.public_state === 'hidden' || state.is_public === false)
    .flatMap(state => (PAGE_OF[state.node_type] ?? [state.node_type]).map(kind => `/wisdom/${kind}/${state.node_id}`)));
  return (hit: Pick<Found, 'href' | 'at'>) => hidden.has(hit.href.split('?')[0]) || (hit.href.includes('?name=') && hidden.has(`/wisdom/cultivar/${hit.at}`));
}

export const WisdomFound: React.FC<{
  query: string;
  names: readonly HoldingHit[];
  states: readonly PublicWisdomNodeState[];
  status: 'loading' | 'ready' | 'error';
  onRetry: () => void;
  source: ReturnType<typeof useWisdomIndex>;
}> = ({ query, names, states, status, onRetry, source }) => {
  const web = useWebData();
  const { index, failed, retry } = source;
  const groups = useMemo(() => (status === 'ready' ? searchWisdom(query, index, names, hiddenFrom(states)) : []), [query, index, names, states, status]);
  if (status === 'error') return <div className="wisdom-answers"><LoadFailed sentence="Search results could not be loaded." onRetry={onRetry} /></div>;
  if (!groups.length) {
    if (failed) return <div className="wisdom-answers"><LoadFailed sentence="Search results could not be loaded." onRetry={retry} /></div>;
    return status === 'loading' || !index
      ? <p role="status" className="wisdom-answers wisdom-found-words">Searching…</p>
      : <NoMatch noun="entry" query={query} allHoldings />;
  }
  const [lead, ...rest] = groups;
  return (
    <div className={`wisdom-answers${rest.length ? ' is-split' : ''}`}>
      {/* A new search starts each group closed again. */}
      <FoundGroupList key={`${query}${lead.group}`} web={web} found={lead} lead />
      {rest.length > 0 && <div>{rest.map(found => <FoundGroupList key={`${query}${found.group}`} web={web} found={found} lead={false} />)}</div>}
    </div>
  );
};
