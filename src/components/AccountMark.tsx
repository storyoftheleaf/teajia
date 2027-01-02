import React from 'react';

/**
 * The account glyph on the laptop header and the phone bar: the person's head
 * and shoulders, always (Adrian, 2026-11-29: the initial in its place was not
 * wanted; the icon stays the icon on both).
 */
export const AccountMark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
  </svg>
);
