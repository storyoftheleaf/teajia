import { useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Check } from '@phosphor-icons/react/dist/csr/Check';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { SaveCollectionPicker } from './SaveCollectionPicker';

/** How a tea row shows its leaf: `leaf` lays the row on a rounded plate of the kind's colour with the dry leaf as its dense end, behind a glass tile (the shop list, Adrian 2026-12-15). */
export type TeaPhotoLook = 'leaf';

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
  /** Set on a row that lays a photo under itself: the tile turns to dark glass over it. */
  glass?: boolean;
  /** The year alone: with no year the tile holds only its Keep, never the kind (the shop list, whose heading names it). */
  kindless?: boolean;
}

/** "Shou Puer" and "Dark Tea" are "Shou" and "Dark" in the tile: one word, so the box keeps its width. */
function tileTypeWord(type?: string | null): string {
  const word = String(type ?? '').trim().replace(/\s+(pu[\s'’-]?er[h]?|tea)$/i, '').trim();
  return /^(tea|teaware)$/i.test(word) ? '' : word;
}

/** The date and action share a single compact tile and a single tap target. */
export function TeaSaveTile({ year, name, saved, background, savedColor, onToggle, mark, type, caption, actionLabel, collectId, glass, kindless }: TeaSaveTileProps) {
  const [animateSave, setAnimateSave] = useState(false);
  // A mark given as a word is set as the kind is: small, on one line.
  const word = year ? '' : typeof mark === 'string' ? mark : mark ? '' : tileTypeWord(type);
  const size = word ? ' tea-save-tile-word' : String(year ?? '').length > 4 ? ' tea-save-tile-year-long' : '';
  const bare = kindless && !year && mark == null;
  // A style can wrap at a space. A longer single word such as Tieguanyin needs the smaller step.
  const longWord = /\S{8,}/.test(word);
  const date = bare ? null : <span data-long-word={longWord || undefined} className={`tea-save-tile-year${size}`}>{mark ?? (year || word || '—')}</span>;
  const look = `${glass ? ' tea-save-tile-glass' : ''}${bare ? ' tea-save-tile-bare' : ''}`;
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
          aria-label={actionLabel ? `${actionLabel} ${name}` : `${saved ? 'Stop keeping' : 'Keep'} ${name}`}
          title={actionLabel ?? (saved ? 'Kept. Click to stop keeping' : 'Keep this tea')}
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
                {saved ? 'Kept' : 'Keep'}
              </>
            )}
          </span>
        </button>
      )}
    </SaveCollectionPicker>
  );
}
