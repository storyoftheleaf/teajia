import '../../styles/manage-rooms.css';
import React from 'react';
import { Link } from 'react-router-dom';
import { VendorFace } from '../vendors/VendorFace';

/**
 * One supplier as a single wide line above their teas: the face (their code,
 * such as V40, inside the gold circle, or their photo) opening the supplier's
 * page, then the name on one line, which folds the group. No count.
 * Used by the Curate Library and Stock's phone list (Adrian, 2026-11-29).
 */
export const SupplierLine: React.FC<{
  name: string;
  /** The supplier's short code (V40), shown inside the face. */
  code?: string | null;
  photo?: string;
  /** The supplier's page; without it the face is not a link. */
  href?: string | null;
  /** The folded group's id, for aria-controls. */
  controls?: string;
  expanded?: boolean;
  onToggle?: () => void;
  /** A small fact on the same line after the name, right-aligned (Stock: "1 low"). */
  meta?: React.ReactNode;
  /** Anything after the name, such as an edit button for a supplier with no page. */
  actions?: React.ReactNode;
  className?: string;
  /** No face (Stock, Adrian 2026-11-29): the name, then the code beside it as
   *  a small tag, which opens the supplier's page when there is one. */
  plain?: boolean;
}> = ({ name, code, photo, href, controls, expanded = true, onToggle, meta, actions, className = '', plain = false }) => {
  if (plain) {
    const tag = code ? (href ? <Link to={href} className="tap-target supplier-line-code-link" aria-label={`Open ${name}'s page, ${code}`} title={`Open ${name}'s page`}><span className="supplier-line-code">{code}</span></Link> : <span className="supplier-line-code">{code}</span>) : null;
    return (
      <div className={`supplier-line supplier-line-plain ${className}`}>
        <button type="button" className="supplier-line-name" aria-expanded={expanded} aria-controls={controls} onClick={onToggle}>
          <span className="supplier-line-text">{name}</span>
        </button>
        {tag}
        <span className="flex-1" />
        {meta != null && meta !== false && <span className="supplier-line-meta">{meta}</span>}
        {actions}
      </div>
    );
  }
  const face = <VendorFace name={name} photo={photo} size={40} label={code ?? undefined} />;
  return (
    <div className={`supplier-line ${className}`}>
      {href ? (
        <Link to={href} className="tap-target supplier-line-face" aria-label={`Open ${name}'s page`} title={`Open ${name}'s page`} data-testid="library-supplier-face">
          {face}
        </Link>
      ) : <span className="supplier-line-face">{face}</span>}
      <button type="button" className="supplier-line-name" aria-expanded={expanded} aria-controls={controls} onClick={onToggle}>
        <span className="supplier-line-text">{name}</span>
        {code && <span className="sr-only" data-testid="library-supplier-code">, {code}</span>}
      </button>
      {meta != null && meta !== false && <span className="supplier-line-meta">{meta}</span>}
      {actions}
    </div>
  );
};
