import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Users } from 'lucide-react';
import { API_URL, authedFetch } from '../../lib/api';
import { useStepParam } from '../../hooks/useStepParam';
import { BottomSheet } from '../shared/BottomSheet';

/** As GET /api/products/:id/photos-from-others returns each (worker/src/teaPhotosFromOthers.ts). */
type PhotoFromOthers = { id: string; src: string; alt: string; by: string; sit: string; words: string | null; at: string };

/**
 * Other people's photographs of this tea (Adrian, 2026-12-15: "I need to be
 * able to promote other people's images onto it"): the guests' public sit
 * photographs that name it. One tap brings a photograph onto the tea, at the
 * end of his order, where he drags it into place; a second tap takes it off.
 */
export function TeaPhotosFromOthers({ productId, photos, onBring, onTakeOff }: {
  productId: string;
  photos: string[];
  onBring: (url: string) => void;
  onTakeOff: (url: string) => void;
}) {
  const [open, setOpen] = useStepParam('others');
  const found = useQuery({
    queryKey: ['photos-from-others', productId],
    queryFn: (): Promise<{ photos: PhotoFromOthers[] }> => authedFetch(`${API_URL}/api/products/${encodeURIComponent(productId)}/photos-from-others`),
    staleTime: 60_000,
  });
  const theirs = found.data?.photos ?? [];
  if (!found.isLoading && theirs.length === 0) return null;
  const urlOf = (src: string) => `${API_URL}${src}`;
  const brought = theirs.filter(photo => photos.includes(urlOf(photo.src))).length;
  return <>
    <button type="button" className="tea-others-open tap-target" onClick={() => setOpen('1')}>
      <Users size={15} aria-hidden="true" />
      {found.isLoading ? 'Photos others took' : `Photos others took · ${theirs.length}`}{brought ? ` · ${brought} on this tea` : ''}
    </button>
    <BottomSheet open={!!open} onOpenChange={next => { if (!next) setOpen(null); }} title="Photos others took">
      <div className="tea-others" data-testid="tea-photos-from-others">
        {theirs.map(photo => {
          const url = urlOf(photo.src);
          const on = photos.includes(url);
          return <button key={photo.id} type="button" className="tea-others__photo" aria-pressed={on}
            aria-label={`${on ? 'Take off' : 'Bring onto this tea'}: photo by ${photo.by}${photo.sit ? `, ${photo.sit}` : ''}`}
            onClick={() => (on ? onTakeOff(url) : onBring(url))}>
            <img src={url} alt={photo.alt} loading="lazy" />
            {on && <span className="tea-others__on" aria-hidden="true"><Check size={14} /></span>}
            <span className="tea-others__by">{photo.by}{photo.sit ? ` · ${photo.sit}` : ''}</span>
          </button>;
        })}
      </div>
    </BottomSheet>
  </>;
}
