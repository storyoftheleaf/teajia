import React from 'react';
import { useAppStore } from '../lib/store';

/**
 * The account glyph on the desktop rail and the phone bar (Adrian,
 * 2026-11-29: recognition belongs at the account icon, not on the cover).
 * Signed in with a name, the person is their initial in the serif, inside the
 * same thin circle the person glyph draws; otherwise the person glyph.
 */
export const AccountMark: React.FC<{ className?: string }> = ({ className = '' }) => {
  const name = useAppStore(s => s.authUser?.name);
  const initial = name?.trim().charAt(0).toUpperCase();
  if (initial) {
    return (
      <span aria-hidden="true" data-testid="account-mark" className={`inline-flex items-center justify-center rounded-full border border-current font-display text-ui-12 leading-none ${className}`}>
        {initial}
      </span>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  );
};
