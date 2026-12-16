import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from '@phosphor-icons/react';
import { useAuth } from '../hooks/useAuth';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import { api } from '../lib/api';
import { useAppStore } from '../lib/store';
import type { NotebookEntry } from '../lib/notebookTypes';
import { RecordNoteButton } from '../components/shared/RecordNoteButton';
import { Button } from '../components/shared/Button';

/**
 * NotebookPage, /account/notebook. Everything the person has shared, kept
 * whole: their words from talks with Claude and other assistants (keep_this),
 * what they say or type here, photographs and films by link, each with what it
 * is about. Newest first, grouped by day. Private to them.
 *
 * Adrian, 2026-12-16: "the content creation machine and preservation of what
 * it is I'm sharing". The name "Notebook" is a placeholder; naming is his.
 */

const NOTEBOOK_KEY = ['notebook'] as const;

const dayLabel = (iso: string) => {
  const date = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};

const timeLabel = (iso: string) => {
  const date = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

const SOURCE_WORDS: Record<NotebookEntry['source'], string> = {
  assistant: 'From a talk',
  voice: 'Spoken here',
  phone: 'From your phone',
  site: 'Written here',
};

const isVideoFile = (url: string) => /\.(mp4|webm|mov)(\?|$)/i.test(url);

/** A talk kept as lines: each line that starts with a name and a colon is set as one speaker's turn. */
const ChatWords: React.FC<{ words: string }> = ({ words }) => (
  <div className="space-y-2">
    {words.split(/\n+/).filter(Boolean).map((line, index) => {
      const match = line.match(/^([^:]{1,24}):\s*(.*)$/);
      return (
        <p key={index} className="font-serif text-ui-16 text-tea-text leading-[1.65]">
          {match ? <><span className="font-sans text-ui-12 text-tea-text-dim mr-2">{match[1]}</span>{match[2]}</> : line}
        </p>
      );
    })}
  </div>
);

const Entry: React.FC<{ entry: NotebookEntry; onAbout: (label: string) => void }> = ({ entry, onAbout }) => {
  const when = entry.said_at ?? entry.kept_at;
  return (
    <li className="border-b border-tea-border py-6">
      {entry.kind === 'photo' && entry.media_url && (
        <img src={entry.media_url} alt={entry.words ?? 'A photograph you kept'} loading="lazy"
          className="w-full max-h-[70vh] object-contain bg-tea-surface rounded-sm mb-4" />
      )}
      {entry.kind === 'film' && entry.media_url && (isVideoFile(entry.media_url)
        ? <video src={entry.media_url} controls playsInline preload="metadata" className="w-full max-h-[70vh] bg-tea-surface rounded-sm mb-4" />
        : <a href={entry.media_url} target="_blank" rel="noreferrer" className="inline-block mb-3 font-sans text-ui-14 text-tea-gold underline underline-offset-2">Watch the film</a>)}
      {entry.kind === 'link' && entry.media_url && (
        <a href={entry.media_url} target="_blank" rel="noreferrer" className="inline-block mb-3 font-sans text-ui-14 text-tea-gold underline underline-offset-2 break-all">{entry.media_url}</a>
      )}
      {entry.words && (entry.kind === 'chat'
        ? <ChatWords words={entry.words} />
        : <p className="font-serif text-ui-17 text-tea-text leading-[1.7] whitespace-pre-line">{entry.words}</p>)}
      <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-sans text-ui-12 text-tea-text-sec">
        <span className="lining-nums">{timeLabel(when)}</span>
        <span>{entry.source_label ? `${SOURCE_WORDS[entry.source]}: ${entry.source_label}` : SOURCE_WORDS[entry.source]}</span>
        {entry.about.map(about => (
          <button key={`${about.kind}:${about.label}`} type="button" onClick={() => onAbout(about.label)}
            className="tap-target text-tea-text-sec hover:text-tea-text underline underline-offset-2">
            {about.label}
          </button>
        ))}
        {entry.became && <span className="text-tea-text-dim">Became {entry.became.kind}</span>}
      </div>
    </li>
  );
};

/** Say it or type it here; it is kept as written, nothing else happens. */
const KeepBox: React.FC = () => {
  const queryClient = useQueryClient();
  const userId = useAppStore(state => state.activeUserId) ?? 'guest';
  const context = `notebook:${userId}`;
  const [words, setWords] = useState('');
  const [spoken, setSpoken] = useState(false);
  const voice = useVoiceRecorder((text, capturedContext) => {
    if (capturedContext !== context) return false;
    const said = text.trim();
    if (said) { setWords(now => now.trim() ? `${now.trim()} ${said}` : said); setSpoken(true); }
    return true;
  }, context, userId);
  const keep = useMutation({
    mutationFn: () => api.notebook.keep({ words: words.trim(), source: spoken ? 'voice' : 'site' }),
    onSuccess: () => { setWords(''); setSpoken(false); void queryClient.invalidateQueries({ queryKey: NOTEBOOK_KEY }); },
  });
  return (
    <section aria-label="Keep something" className="mb-10">
      <textarea
        aria-label="What you want to keep"
        rows={3}
        value={words}
        onChange={event => setWords(event.target.value)}
        placeholder="Say it or write it. It is kept as it is."
        className="w-full rounded-sm border border-tea-border bg-tea-surface px-4 py-3 font-serif text-ui-16 text-tea-text placeholder:text-tea-text-dim focus:border-tea-gold focus:outline-none"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <RecordNoteButton state={voice.state} onPress={voice.handlePress} disabled={!!voice.pendingRecording} label="Say it" />
        {voice.pendingRecording && <Button variant="quiet" size="sm" type="button" className="tap-target" onClick={() => void voice.retryPending()}>Try the words again</Button>}
        <Button variant="primary" type="button" className="ml-auto" disabled={!words.trim() || keep.isPending} onClick={() => keep.mutate()}>
          {keep.isPending ? 'Keeping…' : 'Keep'}
        </Button>
      </div>
      {voice.errorMessage && <p role="alert" className="mt-2 font-sans text-ui-12 text-tea-text-sec">{voice.errorMessage}</p>}
      {keep.isError && <p role="alert" className="mt-2 font-sans text-ui-12 text-tea-text-sec">It could not be kept just now. Your words are still here.</p>}
    </section>
  );
};

const NotebookPage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const about = params.get('about') ?? '';
  const setAbout = (next: string) => {
    const copy = new URLSearchParams(params);
    if (next) copy.set('about', next); else copy.delete('about');
    setParams(copy, { replace: true }); // history: refine
  };

  const { data, isLoading, isError } = useQuery({
    queryKey: [...NOTEBOOK_KEY, about],
    enabled: isAuthenticated,
    staleTime: 1000 * 30,
    queryFn: () => api.notebook.list(about ? { about } : {}),
  });

  const days = useMemo(() => {
    const groups: { day: string; entries: NotebookEntry[] }[] = [];
    for (const entry of data?.entries ?? []) {
      const day = dayLabel(entry.kept_at);
      const last = groups[groups.length - 1];
      if (last && last.day === day) last.entries.push(entry);
      else groups.push({ day, entries: [entry] });
    }
    return groups;
  }, [data]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 text-center pb-nav">
        <div className="font-display text-ui-22 text-tea-text mb-2">Your notebook</div>
        <p className="font-serif text-ui-15 text-tea-text-sec max-w-[320px]">Sign in to see what you have kept.</p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-tea-bg pb-nav-gap-lg">
      <div className="max-w-[720px] mx-auto px-6 lg:px-8 pt-8">
        <button onClick={() => navigate('/account')} className="flex items-center gap-1.5 text-tea-text-sec hover:text-tea-text mb-6 tap-target">
          <ArrowLeft className="w-4 h-4" weight="bold" />
          <span className="text-ui-13">Your Table</span>
        </button>

        <h1 className="font-display text-ui-28 text-tea-text tracking-[0.01em]">Notebook</h1>
        <p className="font-serif text-ui-16 text-tea-text-sec mt-3 mb-8 leading-[1.65]">
          Everything you have shared, kept whole: what you told Claude, what you said here, the photographs and films.
        </p>

        <KeepBox />

        <div className="mb-2 flex flex-wrap items-center gap-3">
          <input
            type="search"
            aria-label="Find by tea, person or place"
            value={about}
            onChange={event => setAbout(event.target.value)}
            placeholder="Find a tea, a person, a place"
            className="min-w-0 flex-1 rounded-sm border border-tea-border bg-tea-bg px-3 py-2 font-sans text-ui-16 text-tea-text placeholder:text-tea-text-dim focus:border-tea-gold focus:outline-none"
          />
          {about && (
            <button type="button" onClick={() => setAbout('')} className="tap-target font-sans text-ui-13 text-tea-text-sec hover:text-tea-text underline underline-offset-2">
              Everything
            </button>
          )}
        </div>

        {isLoading && <p className="font-serif text-ui-15 text-tea-text-sec mt-6">Opening.</p>}
        {isError && <p className="font-serif text-ui-15 text-tea-text-sec mt-6">The notebook could not be opened just now.</p>}
        {!isLoading && !isError && days.length === 0 && (
          <p className="font-serif text-ui-16 text-tea-text-sec mt-6 leading-[1.65]">
            {about ? `Nothing kept about ${about} yet.` : 'Nothing kept yet. Whatever you share with Claude about tea, people and places will gather here.'}
          </p>
        )}

        {days.map(group => (
          <section key={group.day} aria-label={group.day} className="mt-8">
            <h2 className="font-display text-ui-18 text-tea-text-sec lining-nums">{group.day}</h2>
            <ul className="mt-1">
              {group.entries.map(entry => <Entry key={entry.id} entry={entry} onAbout={setAbout} />)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};

export default NotebookPage;
