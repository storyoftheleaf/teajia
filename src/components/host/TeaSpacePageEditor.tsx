// A tea space's page is edited where it is read (Adrian, 2026-12-04): "It
// should look basically how it's gonna look for the public." Its owner opens
// the space's own page (TeaSpacePage, /tea-houses/space/:id) and writes the
// line and the three answers in place, drops photographs onto it, and shows it
// on Tea spaces from the same page. These are the owner's parts of that page,
// and the small card on their hosting page that opens it.
//
// Each photograph opens in the shared photo editor first (WayStepPhoto,
// freeShape: crop, centre, zoom, straighten) and is saved at 1600 pixels on
// its long edge, so nothing full size is uploaded or served.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../shared/Button';
import { api } from '../../lib/api';
import { mediaUrl } from '../../lib/mediaUrl';
import type { TeaSpacePageAnswer, TeaSpacePageWords } from '../../lib/hostingApi';
import { teaSpacePath } from '../../pages/teaHouses/teaSpacePath';
import { WayStepPhoto } from '../events/WayStepPhoto';
import { hostSmallText } from './hostTableParts';

export const SPACE_PHOTOS_MAX = 8;
type Change = Parameters<typeof api.hosting.saveTeaSpacePage>[1];

/** The owner's own answer for a space, or nothing when the viewer does not own it. */
export function useTeaSpaceOwner(placeId: string, enabled = true) {
  const client = useQueryClient();
  const key = ['tea-space-page', placeId] as const;
  const answer = useQuery({ queryKey: key, queryFn: () => api.hosting.teaSpacePage(placeId), retry: false, enabled: enabled && Boolean(placeId) });
  const settle = (next: TeaSpacePageAnswer) => {
    client.setQueryData(key, next);
    void client.invalidateQueries({ queryKey: ['tea-spaces'] });
    void client.invalidateQueries({ queryKey: ['tea-space', placeId] });
  };
  const save = useMutation({ mutationFn: (change: Change) => api.hosting.saveTeaSpacePage(placeId, change), retry: false, onSuccess: settle });
  const addPhoto = async (file: File) => settle(await api.hosting.addTeaSpacePagePhoto(placeId, file));
  return { answer, owned: answer.isSuccess, save, addPhoto };
}
export type TeaSpaceOwner = ReturnType<typeof useTeaSpaceOwner>;

/**
 * One of the page's words, written where it shows: the same type as the
 * public page, a faint hairline under it, saved when the owner leaves it.
 */
export function SpaceWords({ owner, field, value, label, placeholder, max, className, testId }: {
  owner: TeaSpaceOwner; field: keyof TeaSpacePageWords; value: string | null; label: string;
  placeholder: string; max: number; className: string; testId?: string;
}) {
  const [text, setText] = useState(value ?? '');
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { setText(value ?? ''); }, [value]);
  // Grows with what is written, so it reads like the page, not a form.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.blockSize = 'auto';
    el.style.blockSize = `${el.scrollHeight}px`;
  }, [text]);
  return (
    <textarea ref={area} aria-label={label} className={`${className} tsp-edit`} rows={1} maxLength={max} value={text}
      placeholder={placeholder} data-testid={testId}
      onChange={event => setText(event.target.value)}
      onBlur={() => { if (text.trim() !== (value ?? '')) owner.save.mutate({ [field]: text }); }} />
  );
}

/** The owner's line over the page: shown or not, and whether the last change saved. */
export function SpaceOwnerBar({ owner, placeId }: { owner: TeaSpaceOwner; placeId: string }) {
  const shown = owner.answer.data?.shown ?? false;
  const status = owner.save.isPending ? 'Saving…' : owner.save.isError ? ((owner.save.error as Error).message || 'Could not save. Try again.') : 'Saved as you go';
  return (
    <div className="tsb-wrap tsp-owner-bar" data-testid="tea-space-owner-bar">
      <p className="tsb-meta">Your space. Write on the page, drop photographs below.</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="tsb-meta flex min-h-tap items-center gap-2">
          <input type="checkbox" className="accent-tea-gold" checked={shown} disabled={owner.save.isPending} data-testid="tea-space-shown"
            onChange={event => owner.save.mutate({ shown: event.target.checked })} />
          Show it on Tea spaces
        </label>
        <span className="tsb-meta" role={owner.save.isError ? 'alert' : 'status'}>{status}</span>
        <Link to={`${teaSpacePath(placeId)}?as=guest`} className="tap-target inline-flex items-center underline underline-offset-4 tsb-meta">See it as a guest</Link>
      </div>
    </div>
  );
}

/** The space's photographs in order, the first the cover, with a place to drop more. */
export function SpacePhotos({ owner, name }: { owner: TeaSpaceOwner; name: string }) {
  const photos = owner.answer.data?.page.photos ?? [];
  const reorder = (next: string[]) => owner.save.mutate({ photos: next });
  return (
    <div className="space-y-3" data-testid="tea-space-photos">
      {photos.length > 0 && (
        <ul className="tsp-gallery" aria-label={`Photographs of ${name}`}>
          {photos.map((url, index) => (
            <li key={url} className="tsp-edit-photo">
              <img src={mediaUrl(url)} alt={index === 0 ? `The cover of ${name}` : `A photograph of ${name}`} className="tsb-img" loading="lazy" />
              <div className="tsp-edit-photo-tools">
                {index === 0
                  ? <span className="tsb-meta">Cover</span>
                  : <Button type="button" variant="quiet" size="sm" className="tap-target" disabled={owner.save.isPending}
                      onClick={() => reorder([url, ...photos.filter(other => other !== url)])}>Make cover</Button>}
                <Button type="button" variant="quiet" size="sm" className="tap-target" disabled={owner.save.isPending}
                  aria-label={`Take out photograph ${index + 1}`} onClick={() => reorder(photos.filter(other => other !== url))}>Take out</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {photos.length < SPACE_PHOTOS_MAX
        ? <WayStepPhoto step={photos.length + 1} of={name} compact many={SPACE_PHOTOS_MAX - photos.length}
            upload={async file => { await owner.addPhoto(file); return ''; }} onChange={() => undefined} />
        : <p className={hostSmallText}>Eight photographs is the most a space shows. Take one out to add another.</p>}
    </div>
  );
}

/** On the hosting page: the space as a small card that opens its page, where it is written. */
export function TeaSpaceCard({ placeId, name }: { placeId: string; name: string }) {
  const { answer } = useTeaSpaceOwner(placeId);
  const cover = answer.data?.page.photos[0];
  const line = answer.data?.page.line;
  return (
    <Link to={teaSpacePath(placeId)} className="tap-target flex min-w-0 items-center gap-3 rounded-md border border-tea-border p-2 hover:border-tea-gold"
      data-testid="tea-space-card">
      {cover
        ? <img src={mediaUrl(cover)} alt="" className="h-16 w-20 shrink-0 rounded object-cover" loading="lazy" />
        : <span className="flex h-16 w-20 shrink-0 items-center justify-center rounded border border-tea-border text-tea-text-sec type-small">No photo</span>}
      <span className="min-w-0">
        <span className="block text-tea-text">{name}</span>
        <span className={`block ${hostSmallText}`}>
          {answer.data?.shown ? 'Shown on Tea spaces' : 'Not shown yet'}{line ? ` · ${line}` : ''}
        </span>
        <span className={`block ${hostSmallText} underline underline-offset-4`}>Open its page to write and add photographs</span>
      </span>
    </Link>
  );
}
