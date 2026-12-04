// A tea space's public page, written by its owner on their hosting page
// (Adrian, 2026-12-04): "just how beautiful the place is. A little bit around
// the design aesthetic, the concept, and it can link to whose space it is."
// One line on its look, three short answers, photographs in order (the first
// is the cover), and whether it shows on the Tea spaces page. Its area shows ("It's the
// area, not the point"); never an address. Each photograph opens in the shared photo editor first
// (WayStepPhoto, freeShape), and is public once the space is shown.
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../shared/Button';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api } from '../../lib/api';
import { mediaUrl } from '../../lib/mediaUrl';
import type { TeaSpacePageAnswer, TeaSpacePageWords } from '../../lib/hostingApi';
import { teaSpacePath } from '../../pages/teaHouses/teaSpacePath';
import { WayStepPhoto } from '../events/WayStepPhoto';
import { hostSmallText } from './hostTableParts';

const fieldClass = 'btn-field block w-full min-w-0';
const PHOTOS_MAX = 8;

const FIELDS: { key: keyof TeaSpacePageWords; label: string; hint: string; max: number; rows: number }[] = [
  { key: 'line', label: 'One line on its look', hint: 'An arched window over the trees, and one long carved table.', max: 160, rows: 2 },
  { key: 'room', label: 'The room', hint: 'What it is made of, the light, what you see from where you sit.', max: 600, rows: 3 },
  { key: 'table', label: 'The table', hint: 'The table itself, and what is always on it.', max: 600, rows: 3 },
  { key: 'pour', label: 'How tea is poured here', hint: 'The way a sit goes in this room.', max: 600, rows: 3 },
];

export function TeaSpacePageEditor({ placeId, name }: { placeId: string; name: string }) {
  const client = useQueryClient();
  const key = ['tea-space-page', placeId] as const;
  const answer = useQuery({ queryKey: key, queryFn: () => api.hosting.teaSpacePage(placeId), retry: false });
  const settle = (next: TeaSpacePageAnswer) => {
    client.setQueryData(key, next);
    void client.invalidateQueries({ queryKey: ['tea-spaces'] });
    void client.invalidateQueries({ queryKey: ['your-table'] });
  };
  const save = useMutation({
    mutationFn: (change: Parameters<typeof api.hosting.saveTeaSpacePage>[1]) => api.hosting.saveTeaSpacePage(placeId, change),
    retry: false, onSuccess: settle,
  });
  const [words, setWords] = useState<TeaSpacePageWords>({ line: null, room: null, table: null, pour: null });
  const page = answer.data?.page;
  useEffect(() => {
    if (page) setWords({ line: page.line, room: page.room, table: page.table, pour: page.pour });
  }, [page]);

  if (answer.isPending) return <p className={hostSmallText} role="status">Opening its page…</p>;
  if (!answer.data || !page) return <p className={hostSmallText} role="alert">Could not open its page just now.</p>;
  const photos = page.photos;
  const shown = answer.data.shown;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!save.isPending) save.mutate(words);
  }
  const reorder = (next: string[]) => save.mutate({ photos: next });

  return (
    <div className="space-y-3 border-l border-tea-border pl-3" data-testid="tea-space-page-editor">
      <p className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Its page on Tea spaces</p>
      <p className={hostSmallText}>Show how it looks, what it is for, and that it is yours. Its area shows; the address never does.</p>

      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={`Photographs of ${name}`}>
          {photos.map((url, index) => (
            <li key={url} className="w-28 space-y-1">
              <img src={mediaUrl(url)} alt={index === 0 ? `The cover of ${name}` : `A photograph of ${name}`}
                className="h-20 w-28 rounded-md border border-tea-border object-cover" loading="lazy" />
              <div className="flex flex-wrap gap-1">
                {index === 0
                  ? <span className={hostSmallText}>Cover</span>
                  : (
                    <Button type="button" variant="quiet" size="sm" className="tap-target" disabled={save.isPending}
                      onClick={() => reorder([url, ...photos.filter(other => other !== url)])}>Make cover</Button>
                  )}
                <Button type="button" variant="quiet" size="sm" className="tap-target" disabled={save.isPending}
                  aria-label={`Take out photograph ${index + 1}`} onClick={() => reorder(photos.filter(other => other !== url))}>Take out</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {photos.length < PHOTOS_MAX && (
        <WayStepPhoto key={photos.length} step={photos.length + 1} of={name} compact
          upload={async file => {
            const next = await api.hosting.addTeaSpacePagePhoto(placeId, file);
            settle(next);
            return '';
          }}
          onChange={() => undefined} />
      )}

      <form className="space-y-3" onSubmit={submit}>
        {FIELDS.map(field => (
          <label key={field.key} className={`${TYPOGRAPHY_CLASSES.label} grid min-w-0 gap-1 text-tea-text-sec`}>
            {field.label}
            <textarea className={fieldClass} rows={field.rows} maxLength={field.max} value={words[field.key] ?? ''}
              placeholder={field.hint} onChange={event => setWords(current => ({ ...current, [field.key]: event.target.value }))} />
          </label>
        ))}
        {save.isError && <p className={hostSmallText} role="alert">{(save.error as Error).message || 'Could not save. Try again in a moment.'}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" className="tap-target" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save its page'}</Button>
          <label className={`${hostSmallText} flex min-h-tap items-center gap-2`}>
            <input type="checkbox" className="accent-tea-gold" checked={shown} disabled={save.isPending} data-testid="tea-space-shown"
              onChange={event => save.mutate({ ...words, shown: event.target.checked })} />
            Show it on Tea spaces
          </label>
          {shown && <Link to={teaSpacePath(placeId)} className="tap-target inline-flex items-center text-tea-text underline underline-offset-4">See its page</Link>}
        </div>
      </form>
    </div>
  );
}
