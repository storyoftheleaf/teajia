// One step photograph of the way in (Launch 2, slice H8). The one control for
// it, used by the host's editor (src/components/host/WalkthroughEditor.tsx)
// and the shop's event form (VenueGuideSection): the picked photograph opens
// in the shared photo editor first (usePhotoEditor, freeShape), and only the
// framed photograph is uploaded, by the caller's own `upload`.
import { useRef, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import { usePhotoEditor } from '../shared/usePhotoEditor';
import { mediaUrl } from '../../lib/mediaUrl';
import { Button } from '../shared/Button';

export interface WayStepPhotoProps {
  /** Step number, from 1, for the words read aloud. */
  step: number;
  imageUrl?: string;
  /** Uploads the framed photograph and answers with its address. */
  upload: (file: File) => Promise<string>;
  onChange: (url: string) => void;
  /** Shown when an upload fails. Defaults to a line under the control. */
  onError?: (message: string) => void;
  compact?: boolean;
  /** What the photograph is of, when it is not a step: "the tea space". */
  of?: string;
  /** Take several at once, picked or dropped, each framed and uploaded in turn, up to this many. */
  many?: number;
}

export function WayStepPhoto({ step, imageUrl, upload, onChange, onError, compact = false, of, many }: WayStepPhotoProps) {
  const what = of ?? `step ${step}`;
  const picker = useRef<HTMLInputElement>(null);
  const { editPhoto, editPhotos, photoEditor } = usePhotoEditor({ freeShape: true, title: `Photograph for ${what}`, confirmLabel: 'Use photograph' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  // Each photograph opens in the shared editor first; only the framed one uploads.
  async function picked(files: File[]) {
    if (files.length === 0 || busy) return;
    const framed = many ? await editPhotos(files.slice(0, many)) : [await editPhoto(files[0])].filter((file): file is File => Boolean(file));
    if (framed.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of framed) onChange(await upload(file));
    } catch (failure) {
      const message = failure instanceof Error && failure.message ? failure.message : 'The photograph did not upload. Try again.';
      if (onError) onError(message);
      else setError(message);
    } finally {
      setBusy(false);
    }
  }

  const shown = mediaUrl(imageUrl);
  return (
    <div className={`space-y-2 rounded-md ${over ? 'outline outline-1 outline-tea-gold' : ''}`} data-way-step-photo={step}
      onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={event => { event.preventDefault(); setOver(false); void picked(Array.from(event.dataTransfer.files)); }}>
      {shown && (
        <div className={`overflow-hidden rounded-md border border-tea-border bg-tea-surface ${compact ? 'h-24' : 'aspect-[4/3]'}`}>
          <img src={shown} alt={of ? `A picture of ${of}` : `Step ${step}`} className="h-full w-full object-cover" loading="lazy" />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" className="tap-target" disabled={busy}
          onClick={() => picker.current?.click()} aria-label={`${shown ? 'Change' : 'Add'} the photograph for ${what}`}
          icon={busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <ImagePlus size={14} aria-hidden />}>
          {busy ? 'Uploading…' : shown ? 'Change photograph' : many && many > 1 ? 'Add photographs' : 'Add a photograph'}
        </Button>
        {!busy && <span className="type-small hidden text-tea-text-sec lg:inline">or drop {many && many > 1 ? 'them' : 'one'} here</span>}
        {shown && !busy && (
          <Button type="button" variant="quiet" size="sm" className="tap-target" onClick={() => onChange('')}
            aria-label={`Take out the photograph for ${what}`}>
            Take out
          </Button>
        )}
      </div>
      {error && <p className="type-small text-tea-text-sec" role="alert">{error}</p>}
      {/* Picked here, framed in the shared editor, uploaded only after. */}
      <input ref={picker} type="file" accept="image/*" hidden multiple={Boolean(many && many > 1)} data-testid={`way-step-photo-picker-${step}`}
        onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ''; void picked(files); }} />
      {photoEditor}
    </div>
  );
}
