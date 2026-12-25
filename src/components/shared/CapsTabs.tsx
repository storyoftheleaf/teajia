import type { ReactNode } from 'react';

// Each word is 42px tall by itself, so its touch area grows a pixel each way
// and no more: any taller and a wrapped second line takes the first line's taps.
const TAP = "after:absolute after:content-[''] after:inset-x-0 after:-inset-y-px";

// The second tier of the shop's tabs, set in the SAME face and tracking as the
// Tea / Teaware / Sets / Liked row above it, one size down and without the
// gold. It used the sans label role, so two stacked rows of tabs read as two
// different systems.
const SUB_TAB = 'text-ui-11 uppercase';

interface CapsTabsProps<Id extends string> {
  /** `count` sets a figure after the word, as the shop sets a section's count. */
  tabs: ReadonlyArray<{ id: Id; label: string; count?: ReactNode }>;
  active: Id;
  onChange: (id: Id) => void;
  ariaLabel: string;
  /** Fit long filter rows on a phone without reducing the type or target height. */
  compact?: boolean;
}

/**
 * A row of choices in spaced capitals with a gold hairline under the chosen
 * one: the shop's All teas / My selection / Find a tea, and the kinds on
 * the Sales list. It wraps, never scrolls.
 */
export function CapsTabs<Id extends string>({ tabs, active, onChange, ariaLabel, compact }: CapsTabsProps<Id>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`flex flex-wrap items-end sm:gap-x-6 ${compact ? 'gap-x-2 min-[360px]:gap-x-3' : 'gap-x-4'}`}
    >
      {tabs.map(tab => {
        const isActive = tab.id === active;

        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(tab.id)}
            className={`${TAP} ${SUB_TAB} ${compact ? 'tracking-wider sm:tracking-widest' : 'tracking-[0.18em]'} relative py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tea-gold/50 ${
              isActive
                ? 'text-tea-text'
                : 'text-tea-text-sec hover:text-tea-text'
            }`}
          >
            {tab.label}
            {tab.count != null && <span className="num pl-1.5 tracking-normal text-tea-text-dim tabular-nums">{tab.count}</span>}
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-[-1px] h-px bg-tea-gold"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
