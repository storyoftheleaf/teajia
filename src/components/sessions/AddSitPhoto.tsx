import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { SIT_PHOTO_WORDS_LIMIT } from '../../../shared/sessionTea';
import { Button } from '../shared/Button';
import { Modal } from '../shared/Modal';
import { usePhotoEditor } from '../shared/usePhotoEditor';
import { prepareSetupPhoto } from '../events/PrivateKeptSetupPhotos';
import { useAddSitPhotos, useRecapSeat, type SitTag, type SitTagOptions } from '../../lib/publicSitRecap';

/**
 * "Add a photo" for someone who sat at the table (Adrian, 2026-12-15): pick,
 * frame in the one photo editor, say what is in it with a tap (the teas, the
 * space, the people who were there, from the host's list), one line if you
 * like, and it is on the table at once. Shown only to a guest of that sit.
 */
export function AddSitPhoto({ slug, className = '' }: { slug: string; className?: string }) {
  const seat = useRecapSeat(slug);
  if (!seat.data?.seated) return null;
  return <AddSitPhotoButton slug={slug} options={seat.data.tags} className={className} />;
}

export function AddSitPhotoButton({ slug, options, className = '' }: { slug: string; options?: SitTagOptions; className?: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const { editPhotos, photoEditor } = usePhotoEditor({ freeShape: true });
  const [picked, setPicked] = useState<File[]>([]);
  const [added, setAdded] = useState(0);
  return (
    <div className={className}>
      <Button type="button" variant="secondary" size="sm" onClick={() => picker.current?.click()} data-testid="sit-add-photo">
        Add a photo
      </Button>
      <input ref={picker} type="file" accept="image/*" multiple hidden data-testid="sit-add-photo-picker"
        onChange={async event => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          const framed = files.length ? await editPhotos(files) : [];
          if (framed.length) setPicked(framed);
        }} />
      {photoEditor}
      {added > 0 && picked.length === 0 && (
        <p role="status" className="mt-2 text-ui-13 text-tea-text-sec">{added === 1 ? 'Your photo is on the table.' : 'Your photos are on the table.'}</p>
      )}
      {picked.length > 0 && (
        <WhatsInIt slug={slug} photos={picked} options={options}
          onClose={() => setPicked([])} onDone={count => { setAdded(count); setPicked([]); }} />
      )}
    </div>
  );
}

function WhatsInIt({ slug, photos, options, onClose, onDone }: {
  slug: string; photos: File[]; options?: SitTagOptions; onClose: () => void; onDone: (count: number) => void;
}) {
  const add = useAddSitPhotos(slug);
  const [tags, setTags] = useState<SitTag[]>([]);
  const [words, setWords] = useState('');
  const [preparing, setPreparing] = useState(false);
  const wordsId = useId();
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = photos.map(photo => URL.createObjectURL(photo));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [photos]);
  const has = (tag: SitTag) => tags.some(item => item.kind === tag.kind && item.ref === tag.ref);
  const toggle = (tag: SitTag) => setTags(current => has(tag)
    ? current.filter(item => !(item.kind === tag.kind && item.ref === tag.ref)) : [...current, tag]);
  const chip = (tag: SitTag, label: string) => (
    <Button key={`${tag.kind}:${tag.ref}`} type="button" variant="chip" aria-pressed={has(tag)} onClick={() => toggle(tag)}>
      {label}
    </Button>
  );
  const groups: { label: string; chips: ReactElement[] }[] = [
    { label: 'The tea', chips: (options?.teas ?? []).map(tea => chip({ kind: 'tea', ref: tea.id }, tea.name)) },
    { label: 'The space', chips: options?.space ? [chip({ kind: 'space', ref: options.space.id }, options.space.name)] : [] },
    { label: 'Who is in it', chips: (options?.people ?? []).map(person => chip({ kind: 'person', ref: person.id }, person.name)) },
  ].filter(group => group.chips.length > 0);

  return (
    <Modal isOpen onClose={onClose} variant="sheet" title="What's in it?" clearBottomNav>
      <form className="grid gap-5 p-4" data-testid="sit-add-photo-form" onSubmit={async event => {
        event.preventDefault();
        setPreparing(true);
        const prepared = await Promise.all(photos.map(photo => prepareSetupPhoto(photo))).finally(() => setPreparing(false));
        add.mutate({ photos: prepared, words: words.trim(), tags }, { onSuccess: () => onDone(photos.length) });
      }}>
        <ul className={`grid gap-0.5 ${photos.length === 1 ? 'grid-cols-1' : 'grid-cols-4'}`} aria-label="Your photos">
          {previews.map((src, index) => (
            <li key={src} className={`overflow-hidden bg-tea-surface ${photos.length === 1 ? 'aspect-[3/2]' : 'aspect-square'}`}>
              <img src={src} alt={`Your photo ${index + 1}`} className="h-full w-full object-cover" />
            </li>
          ))}
        </ul>
        {groups.map(group => (
          <fieldset key={group.label} className="m-0 grid gap-2 border-0 p-0">
            <legend className="mb-2 font-sans text-ui-11 uppercase tracking-[0.12em] text-tea-gold">{group.label}</legend>
            <div className="flex flex-wrap gap-2">{group.chips}</div>
          </fieldset>
        ))}
        <div className="grid gap-2">
          <label htmlFor={wordsId} className="font-sans text-ui-11 uppercase tracking-[0.12em] text-tea-gold">A line, if you like</label>
          <input id={wordsId} className="input-field w-full p-3 text-ui-16" maxLength={SIT_PHOTO_WORDS_LIMIT} value={words}
            onChange={event => setWords(event.target.value)} />
        </div>
        {/* Opens beside the form, so the photo picked is not lost. */}
        <a href="/photographs" target="_blank" rel="noopener" data-testid="sit-add-photo-how"
          className="tap-target justify-self-start text-ui-13 text-tea-text-sec underline decoration-tea-border underline-offset-4 hover:text-tea-text">
          How we use photographs
        </a>
        {add.isError && <p role="alert" className="m-0 text-ui-13 text-tea-text-sec">Could not put it on the table. Try again.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="quiet" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={preparing || add.isPending} data-testid="sit-add-photo-send">Put it on the table</Button>
        </div>
      </form>
    </Modal>
  );
}
