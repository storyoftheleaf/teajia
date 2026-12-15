import { useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Check } from '@phosphor-icons/react';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { SaveCollectionPicker } from './SaveCollectionPicker';

/** How a tea row shows its photo: `tile` puts it in the tile, `underlay` lays it under the row behind a glass tile, `plate` gives every row a larger plate. */
export type TeaPhotoLook = 'tile' | 'underlay' | 'plate';

interface TeaSaveTileProps {
  year?: string | number | null;
  name: string;
  saved: boolean;
  background: string;
  savedColor: string;
  onToggle?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Drawn in the year's place, for a row that has no year (teaware). */
  mark?: ReactNode;
  /** The kind of tea, shown in the year's place when the tea has no date (Adrian, 2026-11-27). */
  type?: string | null;
  /** A word under the mark where Save would be, on a tile that does not save (a sent invoice's date). */
  caption?: string;
  /** The strip's word in place of Save, for a tile that does something else (an invoice line's "Remove"). */
  actionLabel?: string;
  /** The shop tea this tile saves. With it, holding the tile opens the person's collections (SaveCollectionPicker). */
  collectId?: string;
  /** The tea's photo. In `tile` and `plate` it takes the year's place; in `underlay` the tile turns to glass over it. */
  photo?: string | null;
  photoLook?: TeaPhotoLook;
  onPhotoError?: () => void;
  /** The plate's ground when it has no photo: the kind's own tint, as a gradient. */
  field?: string;
}

/** "Shou Puer" and "Dark Tea" are "Shou" and "Dark" in the tile: one word, so the box keeps its width. */
function tileTypeWord(type?: string | null): string {
  const word = String(type ?? '').trim().replace(/\s+(pu[\s'’-]?er[h]?|tea)$/i, '').trim();
  return /^(tea|teaware)$/i.test(word) ? '' : word;
}

/** The date and action share a single compact tile and a single tap target. */
export function TeaSaveTile({ year, name, saved, background, savedColor, onToggle, mark, type, caption, actionLabel, collectId, photo, photoLook, onPhotoError, field }: TeaSaveTileProps) {
  const [animateSave, setAnimateSave] = useState(false);
  // A mark given as a word is set as the kind is: small, on one line.
  const word = year ? '' : typeof mark === 'string' ? mark : mark ? '' : tileTypeWord(type);
  const size = word ? ' tea-save-tile-word' : String(year ?? '').length > 4 ? ' tea-save-tile-year-long' : '';
  const pictured = Boolean(photo) && photoLook !== 'underlay';
  const date = pictured
    ? <span className="tea-save-tile-photo"><img src={photo!} alt="" loading="lazy" decoding="async" draggable={false} onError={onPhotoError} /></span>
    : <span className={`tea-save-tile-year${size}`} style={field ? { backgroundImage: field } : undefined}>{mark ?? (year || word || '—')}</span>;
  const look = `${photoLook === 'plate' ? ' tea-save-tile-plate' : ''}${photo && photoLook === 'underlay' ? ' tea-save-tile-glass' : ''}`;
  if (!onToggle) {
    return (
      <span className={`tea-save-tile${look}`} style={{ backgroundColor: background }}>
        {date}
        {caption && <span className={`tea-save-tile-action ${TYPOGRAPHY_CLASSES.label}`}>{caption}</span>}
      </span>
    );
  }
  return (
    <SaveCollectionPicker productId={actionLabel ? undefined : collectId} name={name}>
      {hold => (
        <button
          {...hold.props}
          type="button"
          className={`tea-save-tile${look}${saved && animateSave ? ' tea-save-tile-confirm' : ''}`}
          style={{ backgroundColor: background, '--tea-save-color': savedColor } as CSSProperties}
          aria-pressed={actionLabel ? undefined : saved}
          aria-label={actionLabel ? `${actionLabel} ${name}` : `${saved ? 'Unsave' : 'Save'} ${name}`}
          title={actionLabel ?? (saved ? 'Saved. Click to unsave' : 'Save tea')}
          onClick={event => {
            event.stopPropagation();
            if (hold.swallowClick()) return;
            if (!actionLabel) setAnimateSave(!saved);
            onToggle(event);
            if (!actionLabel) hold.afterTap(saved);
          }}
          onAnimationEnd={event => {
            if (event.target === event.currentTarget) setAnimateSave(false);
          }}
          onKeyDown={event => {
            hold.props.onKeyDown?.(event);
            if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
          }}
        >
          {date}
          <span className={`tea-save-tile-action ${TYPOGRAPHY_CLASSES.label}`}>
            {actionLabel ?? (
              <>
                {saved && <Check size={10} weight="bold" aria-hidden="true" />}
                {saved ? 'Saved' : 'Save'}
              </>
            )}
          </span>
        </button>
      )}
    </SaveCollectionPicker>
  );
}
