// The evening's photographs, and the guest's own. A guest's photograph waits
// for the host's yes before the others see it, and goes further than this page
// only if the guest said it may.
import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { TYPOGRAPHY_CLASSES as T } from '../../designTokens';
import { thanksGuestApi, type ThanksPhoto } from '../../lib/tableThanks';
import { prepareSetupPhoto } from '../events/PrivateKeptSetupPhotos';
import { Button } from '../shared/Button';
import { usePhotoEditor } from '../shared/usePhotoEditor';
import type { ThanksActions } from './ThanksView';

export function ThanksPhotos({ photos, from, actions }: { photos: ThanksPhoto[]; from: string | null; actions?: ThanksActions }) {
  const picker = useRef<HTMLInputElement>(null);
  const { editPhotos, photoEditor } = usePhotoEditor({ freeShape: true });
  const [picked, setPicked] = useState<File[]>([]);
  const [name, setName] = useState('');
  const [mayPost, setMayPost] = useState(false);
  const guest = actions?.guest;
  const send = useMutation({
    mutationFn: async () => {
      if (!guest?.name) actions!.onGuest(await thanksGuestApi.save(actions!.code, { name: name.trim() }));
      for (let left = picked; left.length; left = left.slice(1)) {
        actions!.onGuest(await thanksGuestApi.addPhoto(actions!.code, await prepareSetupPhoto(left[0]), mayPost));
        // Each one that is in leaves the pile, so trying again never adds it twice.
        setPicked(left.slice(1));
      }
    },
    retry: false,
  });
  const remove = useMutation({
    mutationFn: (id: string) => thanksGuestApi.removePhoto(actions!.code, id), retry: false, onSuccess: state => actions!.onGuest(state),
  });
  const own = guest?.photos ?? [];
  const ownIds = new Set(own.map(photo => photo.id));
  const others = photos.filter(photo => !ownIds.has(photo.id));
  return (
    <section aria-labelledby="thanks-photos" data-testid="thanks-photos">
      <h2 id="thanks-photos" className={T.h2}>{others.length ? 'The evening' : 'Your photographs'}</h2>
      {others.length > 0 && (
        <div className="mt-4 columns-2 gap-2">
          {others.map(photo => (
            <figure key={photo.id} className="m-0 mb-2 break-inside-avoid">
              <img src={photo.src} alt={photo.by ? `Photograph by ${photo.by}` : 'From the table'} loading="lazy" className="block w-full" />
              {photo.by && <figcaption className={`${T.bodyLight} mt-1`}>{photo.by}</figcaption>}
            </figure>
          ))}
        </div>
      )}
      {own.length > 0 && (
        <ul className="m-0 mt-4 grid list-none grid-cols-3 gap-2 p-0" aria-label="Your photographs">
          {own.map(photo => (
            <li key={photo.id}>
              <img src={photo.src} alt="Your photograph" className="aspect-square w-full object-cover" />
              <Button type="button" variant="quiet" size="sm" className="tap-target w-full" disabled={remove.isPending} onClick={() => remove.mutate(photo.id)}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      {own.some(photo => !photo.shown) && !picked.length && <p role="status" className={`${T.body} mt-2`}>{from ?? 'Your host'} sees yours first, then it joins the evening.</p>}
      {picked.length > 0 ? (
        <form className="mt-5 grid gap-4" onSubmit={event => { event.preventDefault(); send.mutate(); }}>
          {!guest?.name && (
            <label className="block">
              <span className={`${T.label} text-tea-text-sec`}>Your name</span>
              <input type="text" className="btn-field mt-1 block min-h-tap w-full min-w-0" value={name} maxLength={80} autoComplete="name" required onChange={event => setName(event.target.value)} />
            </label>
          )}
          <label className={`${T.body} flex min-h-tap items-center gap-3`}>
            <input type="checkbox" className="accent-tea-gold" checked={mayPost} onChange={event => setMayPost(event.target.checked)} />
            Teajia may show {picked.length === 1 ? 'it' : 'them'} on the site too
          </label>
          {send.isError && <p role="alert" className={T.bodyLight}>{send.error.message}</p>}
          <div className="flex items-center justify-between gap-2">
            <Button type="button" variant="quiet" className="tap-target" disabled={send.isPending} onClick={() => setPicked([])}>Cancel</Button>
            <Button type="submit" className="tap-target" loading={send.isPending} disabled={!guest?.name && !name.trim()}>
              {picked.length === 1 ? 'Add this photograph' : `Add ${picked.length} photographs`}
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="plain" type="button" className="mt-4 flex min-h-tap w-full items-center gap-4 border border-tea-border bg-tea-surface p-4 text-left transition-colors hover:bg-tea-accent-sub"
          onClick={actions ? () => picker.current?.click() : undefined}>
          <ImagePlus className="h-6 w-6 shrink-0 text-tea-text-sec" strokeWidth={1.25} aria-hidden="true" />
          <span>
            <span className="block font-display text-ui-20 leading-tight text-tea-text">{own.length ? 'Add another' : 'Your photographs'}</span>
            <span className={T.bodyLight}>Add them to the evening</span>
          </span>
        </Button>
      )}
      <input ref={picker} type="file" accept="image/*" multiple hidden data-testid="thanks-photo-picker"
        onChange={async event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          const framed = files.length ? await editPhotos(files) : [];
          if (framed.length) setPicked(framed);
        }} />
      {photoEditor}
    </section>
  );
}
