// The host's side of the one thank-you for a whole table (Adrian, 2026-12-24):
// photographs from the evening, a read of the page exactly as guests get it,
// his yes, and the link to send. The words are the recap above it; the teas
// are the table's own. The site sends nothing.
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { useStepParam } from '../../hooks/useStepParam';
import { API_URL, authedBlobFetch } from '../../lib/api';
import { PART_QUERY, partView } from '../../lib/closedPart';
import { hostThanksApi, hostThanksKey, type HostThanks } from '../../lib/tableThanks';
import { prepareSetupPhoto } from '../events/PrivateKeptSetupPhotos';
import { BottomSheet } from '../shared/BottomSheet';
import { Button } from '../shared/Button';
import { LoadFailed } from '../shared/LoadFailed';
import { ShareLinkRow } from '../shared/ShareLinkRow';
import { usePhotoEditor } from '../shared/usePhotoEditor';
import { ThanksView } from '../thanks/ThanksView';
import { HostTablePost } from './HostTablePost';
import { guestWhatsApp, hostSmallText, hostText } from './hostTableParts';

/** The one read of a table's thank-you, shared with the list of who came. */
export function useHostThanks(tableId: string, enabled = true) {
  return useQuery({ queryKey: hostThanksKey(tableId), queryFn: () => hostThanksApi.read(tableId), enabled, ...PART_QUERY });
}

const byId = (results: Array<{ data?: { id: string; blob: Blob } }>): Record<string, Blob> =>
  Object.fromEntries(results.flatMap(result => (result.data ? [[result.data.id, result.data.blob]] : [])));

/** The table's photographs open only to its host before the link does, so each is read as them and shown from memory. */
function usePrivatePictures(tableId: string, photos: Array<{ id: string; src: string }>): Record<string, string> {
  const blobs = useQueries({
    queries: photos.map(photo => ({
      queryKey: ['host-table-photo', tableId, photo.id], staleTime: Infinity, retry: 1,
      queryFn: async () => ({ id: photo.id, blob: await authedBlobFetch(`${API_URL}${photo.src}`) }),
    })),
    combine: byId,
  });
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const made = Object.fromEntries(Object.entries(blobs).map(([id, blob]) => [id, URL.createObjectURL(blob)]));
    setUrls(made);
    return () => Object.values(made).forEach(url => URL.revokeObjectURL(url));
  }, [blobs]);
  return urls;
}

export function HostTableThanks({ tableId }: { tableId: string }) {
  const thanks = useHostThanks(tableId);
  const view = partView(thanks);
  if (thanks.data) return <Thanks tableId={tableId} thanks={thanks.data} />;
  return view.state === 'failed' ? <LoadFailed sentence="Could not open the thank-you just now." onRetry={view.retry} /> : null;
}

function Thanks({ tableId, thanks }: { tableId: string; thanks: HostThanks }) {
  const client = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useStepParam('thanks');
  const { editPhotos, photoEditor } = usePhotoEditor({ freeShape: true });
  const { page, offered, open, link } = thanks;
  const pictures = usePrivatePictures(tableId, [...page.photos, ...offered.filter(photo => !photo.shown)]);
  const act = useMutation({
    mutationFn: (run: () => Promise<HostThanks>) => run(),
    retry: false,
    onSuccess: data => client.setQueryData(hostThanksKey(tableId), data),
    // Part of a pile may already be in: show what the table holds now.
    onError: () => client.invalidateQueries({ queryKey: hostThanksKey(tableId) }),
  });
  const fromGuests = new Set(offered.map(photo => photo.id));
  const own = page.photos.filter(photo => !fromGuests.has(photo.id));
  const missing = [!page.note && 'your words', !page.teas.length && 'the teas', !page.photos.length && 'a photograph'].filter(Boolean) as string[];
  const setOpen = (value: boolean) => act.mutate(() => hostThanksApi.open(tableId, value));
  const add = async (files: File[]) => {
    const framed = files.length ? await editPhotos(files) : [];
    if (!framed.length) return;
    act.mutate(async () => {
      let latest = thanks;
      for (const file of framed) latest = await hostThanksApi.addPhoto(tableId, await prepareSetupPhoto(file));
      return latest;
    });
  };
  const picture = (id: string, alt: string) => pictures[id]
    ? <img src={pictures[id]} alt={alt} className="aspect-square w-full object-cover" /> : <div className="aspect-square w-full bg-tea-surface" />;
  return (
    <section aria-labelledby="host-thanks" className="space-y-5" data-host-table-thanks>
      <div>
        <h3 id="host-thanks" className={TYPOGRAPHY_CLASSES.h3}>One thank-you for the whole table</h3>
        <p className={`${hostText} mt-1`}>{open ? 'It is open to anyone you send the link to.' : 'Your words, the teas and the photographs on one page. Read it over, then open the link.'}</p>
      </div>

      {own.length > 0 && (
        <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-4" aria-label="Your photographs">
          {own.map((photo, index) => (
            <li key={photo.id}>
              {picture(photo.id, `Photograph ${index + 1}`)}
              <Button type="button" size="sm" variant="quiet" className="tap-target w-full" disabled={act.isPending} aria-label={`Remove photograph ${index + 1}`}
                onClick={() => act.mutate(() => hostThanksApi.removePhoto(tableId, photo.id))}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      {offered.length > 0 && (
        <div>
          <p className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>From your guests</p>
          <ul className="m-0 mt-2 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-4">
            {offered.map(photo => (
              <li key={photo.id}>
                {picture(photo.id, photo.by ? `Photograph by ${photo.by}` : 'A guest’s photograph')}
                {photo.by && <p className={`${hostSmallText} mt-1`}>{photo.by}</p>}
                <Button type="button" size="sm" variant={photo.shown ? 'quiet' : 'secondary'} className="tap-target w-full" disabled={act.isPending}
                  onClick={() => act.mutate(() => hostThanksApi.showPhoto(tableId, photo.id, !photo.shown))}>{photo.shown ? 'Take it off' : 'Show it'}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!open && missing.length > 0 && <p className={hostText}>Still to add: {missing.join(', ')}.</p>}
      {act.isError && <p className={hostSmallText} role="alert">{act.error.message}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="quiet" className="tap-target mr-auto" loading={act.isPending} onClick={() => picker.current?.click()}>Add photographs</Button>
        <Button type="button" variant="secondary" className="tap-target" onClick={() => setReading('read')}>See it as they will</Button>
        {!open && <Button type="button" className="tap-target" disabled={act.isPending} onClick={() => setOpen(true)}>Open the link</Button>}
      </div>
      {link && (
        <div className="border-t border-tea-border pt-4">
          <ShareLinkRow url={link} message={`Thank you for coming to ${page.title}. The teas and photographs are here:`} />
          <div className="mt-2 flex justify-center">
            <Button type="button" size="sm" variant="quiet" className="tap-target" disabled={act.isPending} onClick={() => setOpen(false)}>Close the link</Button>
          </div>
        </div>
      )}

      {thanks.come_again.length > 0 && (
        <div>
          <p className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Would like to come again</p>
          <ul className="m-0 mt-1 list-none p-0">
            {thanks.come_again.map((guest, index) => {
              const write = guestWhatsApp(guest);
              return (
                <li key={`${guest.name}-${index}`} className="flex min-h-tap items-center justify-between gap-3 border-b border-tea-border">
                  <span className={hostText}>{guest.name}</span>
                  {write && <a href={write} target="_blank" rel="noreferrer" className="btn-quiet btn-sm tap-target" aria-label={`Write to ${guest.name} in WhatsApp`}>WhatsApp</a>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <HostTablePost tableId={tableId} thanks={thanks} pictures={pictures} act={act} />

      <input ref={picker} type="file" accept="image/*" multiple hidden
        onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; void add(files); }} />
      {photoEditor}
      <BottomSheet open={reading === 'read'} onOpenChange={next => { if (!next) setReading(null); }} title="As your guests will see it" full slim>
        <ThanksView page={{ ...page, photos: page.photos.flatMap(photo => (pictures[photo.id] ? [{ ...photo, src: pictures[photo.id] }] : [])) }} />
      </BottomSheet>
    </section>
  );
}
