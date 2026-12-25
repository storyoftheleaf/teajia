import React from 'react';

// The pieces of Your Table still in use. The rest of this file (rows,
// instrument tiles, identity cards, pills) was an earlier panel's kit and was
// removed once nothing rendered it.

const DAY_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'] as const;

export function daysWord(n: number): string {
  return DAY_WORDS[n] ?? String(n);
}

// ── ListShell: the bordered, rounded list surface the sub-views share.

export const ListShell: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <ul
    className={[
      'divide-y divide-tea-border bg-tea-surface border border-tea-border rounded-xl overflow-hidden',
      className ?? '',
    ].join(' ')}
  >
    {children}
  </ul>
);
