import React from 'react';
import { mediaUrl } from '../../lib/mediaUrl';
import { vendorInitials } from './vendorFaces';

/**
 * A vendor's face: their photo when there is one, else their initials on the
 * measured gold fill (--tea-gold-solid with --tea-bg letters, 4.8:1 in both
 * modes, the same pair the primary buttons use).
 *
 * `shape="round"` is the small avatar beside a name; `shape="tile"` is the big
 * square used in the face grids, where the face is the thing being read.
 *
 * `label` replaces the initials with a short word, such as the supplier's
 * code (V40). With a photo it sits as a small tag on the face's lower edge.
 *
 * `quiet` sets the initials on warm grey instead of gold, for a long column of faces.
 */
export const VendorFace: React.FC<{
  name: string;
  photo?: string;
  size?: number;
  shape?: 'round' | 'tile';
  className?: string;
  label?: string;
  quiet?: boolean;
}> = ({ name, photo, size = 40, shape = 'round', className = '', label, quiet }) => {
  const tile = shape === 'tile';
  const box = tile ? undefined : { width: size, height: size };
  return (
    <span
      className={`relative block overflow-hidden border border-tea-border flex-shrink-0 ${tile ? 'w-full aspect-square rounded-xl' : 'rounded-full'} ${className}`}
      style={box}
    >
      {photo ? (
        <>
          <img src={mediaUrl(photo)} alt={name} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
          {label && <span className="absolute inset-x-0 bottom-0 bg-tea-bg/80 text-center text-ui-10 leading-tight text-tea-text tabular-nums">{label}</span>}
        </>
      ) : (
        <span
          className={`absolute inset-0 flex items-center justify-center font-display ${quiet ? 'text-tea-text-sec' : 'text-tea-bg'}`}
          style={{
            background: quiet ? 'var(--tea-elevated)' : 'var(--tea-gold-solid)',
            fontSize: tile ? 'clamp(18px, 6vw, 32px)' : Math.max(10, Math.round(size * (label && label.length > 2 ? 0.3 : 0.32))),
            letterSpacing: '0.04em',
          }}
          aria-hidden="true"
        >
          {label ?? vendorInitials(name)}
        </span>
      )}
    </span>
  );
};
