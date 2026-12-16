import { useState, type ReactNode } from 'react';
import { Button } from '../shared/Button';
import { FilmMark, PhotographZoom, type ZoomPhotograph } from '../shared/Photographs';

/** One photograph on a sheet: where it is, what it shows, and the line its zoom carries. */
export interface SheetPhoto {
  id: string;
  src: string;
  /** The large copy for the zoom. The same as `src` when there is one copy. */
  fullSrc?: string;
  alt: string;
  /** Under the opened photograph only ("Photograph by Mei"); nothing is ever written on the sheet. */
  credit?: ReactNode;
  width?: number;
  height?: number;
  shape?: ZoomPhotograph['shape'];
  frame?: ZoomPhotograph['frame'];
  /** The film this photograph is the still of: a play mark on the sheet, played in the zoom. */
  film?: ZoomPhotograph['film'];
}

/** The most a sheet shows; the rest are on the piece's own page. */
export const SHEET_MOST = 13;

/**
 * How many photographs a sheet shows, so it ends on a full row: the lead
 * (two by two) with four beside it, then rows of four (5, 9 or 13). Fewer
 * than five share one row.
 */
export function sheetCount(available: number): number {
  if (available < 5) return available;
  return Math.min(SHEET_MOST, 1 + 4 * Math.floor((available - 1) / 4));
}

/** The grid for a short sheet: one wide photograph, or two to four in one row. */
const ROW_OF = ['', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-4'];

/**
 * A contact sheet (Tea table, Adrian 2026-12-15, round three "Four across"):
 * the first photograph large (two by two), the rest in tight even rows of four,
 * always ending on a full row, edge to edge on a phone. Nothing is written on a
 * photograph; who took it and what it shows open with it (PhotographZoom).
 */
export function PhotoSheet({ photos, label, testId }: { photos: SheetPhoto[]; label: string; testId?: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  // The zoom keeps a photograph's own shape: its size is learnt as the thumbnail loads.
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({});
  const shown = photos.slice(0, sheetCount(photos.length));
  const sheet = shown.length >= 5;
  if (shown.length === 0) return null;
  const toZoom = (photo: SheetPhoto): ZoomPhotograph => ({
    id: photo.id, smallSrc: photo.src, fullSrc: photo.fullSrc ?? photo.src, alt: photo.alt,
    width: photo.width ?? sizes[photo.id]?.width ?? 1, height: photo.height ?? sizes[photo.id]?.height ?? 1,
    shape: photo.shape, frame: photo.frame, film: photo.film ?? null,
  });
  const open = shown.find(photo => photo.id === openId) ?? null;
  return (
    <>
      <ul aria-label={label} data-testid={testId}
        className={`-mx-4 grid gap-0.5 md:mx-0 ${sheet ? 'grid-cols-4' : ROW_OF[shown.length]}`}>
        {shown.map((photo, index) => (
          <li key={photo.id} className={sheet && index === 0 ? 'col-span-2 row-span-2' : undefined}>
            <Button variant="plain" type="button" onClick={() => setOpenId(photo.id)} aria-label={`Open ${photo.alt}`}
              className={`relative block w-full overflow-hidden bg-tea-surface ${shown.length === 1 ? 'aspect-[3/2]' : 'aspect-square'}`}>
              <img src={photo.src} alt={photo.alt} loading="lazy" className="h-full w-full object-cover"
                onLoad={event => {
                  const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
                  if (width && height && !sizes[photo.id]) setSizes(current => ({ ...current, [photo.id]: { width, height } }));
                }} />
              {photo.film && <FilmMark />}
            </Button>
          </li>
        ))}
      </ul>
      <PhotographZoom photo={open ? toZoom(open) : null} onClose={() => setOpenId(null)}>
        {open?.credit}
      </PhotographZoom>
    </>
  );
}
