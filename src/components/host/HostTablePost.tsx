// The evening on the Tea table (Adrian, 2026-12-24: "this is how we get
// posts"). The host taps the photographs in or out, sees the piece as it will
// stand on the Tea table, and puts it there himself. Taking it off closes it
// again; the table's own link is never touched (worker/src/tablePost.ts).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { useStepParam } from '../../hooks/useStepParam';
import { recapPath } from '../../lib/publicSitConnections';
import { hostThanksApi, type HostThanks } from '../../lib/tableThanks';
import { BottomSheet } from '../shared/BottomSheet';
import { Button } from '../shared/Button';
import { PhotoSheet } from '../teaTable/PhotoSheet';
import { PieceBy, PieceLine, TablePiece } from '../teaTable/TablePieces';
import { thanksDay } from '../thanks/ThanksView';
import { hostSmallText, hostText } from './hostTableParts';

export function HostTablePost({ tableId, thanks, pictures, act }: {
  tableId: string; thanks: HostThanks; pictures: Record<string, string>;
  act: UseMutationResult<HostThanks, Error, () => Promise<HostThanks>>;
}) {
  const client = useQueryClient();
  const [step, setStep] = useStepParam('thanks');
  const [picked, setPicked] = useState<string[] | null>(null);
  const { page, post } = thanks;
  if (!post) return null;
  const fromGuests = new Set(thanks.offered.map(photo => photo.id));
  // Up already: what is up. Not yet: the host's own, unless someone asked for no photographs, when each is his to choose.
  const start = post.photos.filter(photo => post.on ? photo.chosen : !post.no_photographs.length && !fromGuests.has(photo.id)).map(photo => photo.id);
  const chosen = post.photos.filter(photo => (picked ?? start).includes(photo.id)).map(photo => photo.id);
  const missing = [!page.note && 'your words', !post.photos.length && 'a photograph'].filter(Boolean);
  const save = (on: boolean) => act.mutate(() => hostThanksApi.post(tableId, on ? { on, photos: chosen } : { on }), {
    onSuccess: () => {
      setPicked(null);
      setStep(null);
      void client.invalidateQueries({ queryKey: ['tea-table'] });
      void client.invalidateQueries({ queryKey: ['public-sit-recap', post.slug] });
    },
  });
  const nameOf = (id: string) => page.photos.find(photo => photo.id === id)?.by;
  return (
    <section aria-labelledby="host-post" className="space-y-3 border-t border-tea-border pt-5" data-host-table-post>
      <h3 id="host-post" className={TYPOGRAPHY_CLASSES.h3}>The evening on the Tea table</h3>
      <p className={hostText}>{post.on ? 'It is on the Tea table, for everyone.'
        : missing.length ? `Add ${missing.join(' and ')} first.` : 'Choose the photographs and show the evening to everyone.'}</p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {post.on && <Link to={recapPath(post.slug)} className="btn-quiet tap-target mr-auto">See it</Link>}
        {(post.on || !missing.length) && <Button type="button" variant="secondary" className="tap-target" onClick={() => setStep('post')}>{post.on ? 'Change it' : 'Choose photographs'}</Button>}
      </div>
      <BottomSheet open={step === 'post'} onOpenChange={next => { if (!next) { setPicked(null); setStep(null); } }} title="On the Tea table" full slim>
        <div className="mx-auto w-full max-w-lg space-y-8 px-4 pb-nav-gap">
          <TablePiece kicker={<>A sit · {thanksDay(page.date, page.timezone)}</>} title={page.title} testId="host-post-preview"
            sheet={<PhotoSheet label={`Photographs from ${page.title}`}
              photos={chosen.filter(id => pictures[id]).map(id => ({ id, src: pictures[id], alt: page.title, credit: nameOf(id) && <>Photograph by {nameOf(id)}</> }))} />}>
            {page.note && <PieceLine>{page.note}</PieceLine>}
            {page.from && <PieceBy>Poured by {page.from}</PieceBy>}
            {page.teas.length > 0 && <p className="break-words font-body text-ui-15 text-tea-text">{page.teas.map(tea => tea.name).join(' · ')}</p>}
          </TablePiece>
          <div>
            <p className={hostText}>Tap a photograph to put it in or leave it out.</p>
            {post.no_photographs.length > 0 && <p className={`${hostText} mt-1`}>{post.no_photographs.join(' and ')} asked not to be photographed.</p>}
            <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Photographs">
              {post.photos.map((photo, index) => {
                const on = chosen.includes(photo.id);
                return (
                  <Button key={photo.id} variant="plain" type="button" aria-pressed={on} aria-label={`Photograph ${index + 1}`}
                    className={`block aspect-square w-full overflow-hidden border ${on ? 'border-tea-text' : 'border-transparent opacity-40'}`}
                    onClick={() => setPicked(on ? chosen.filter(id => id !== photo.id) : [...chosen, photo.id])}>
                    {pictures[photo.id] && <img src={pictures[photo.id]} alt="" className="h-full w-full object-cover" />}
                  </Button>
                );
              })}
            </div>
          </div>
          {act.isError && <p className={hostSmallText} role="alert">{act.error.message}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {post.on ? <Button type="button" variant="quiet" className="tap-target" disabled={act.isPending} onClick={() => save(false)}>Take it off</Button>
              : <Button type="button" variant="quiet" className="tap-target" onClick={() => { setPicked(null); setStep(null); }}>Cancel</Button>}
            <Button type="button" className="tap-target" loading={act.isPending} disabled={!chosen.length} onClick={() => save(true)}>{post.on ? 'Save' : 'Put it on the Tea table'}</Button>
          </div>
        </div>
      </BottomSheet>
    </section>
  );
}
