import { MapPin } from 'lucide-react';

/** The suppliers whose names match what is typed in Stock's search, under the
 *  field; a tap shows that supplier's teas. One list for the laptop field and
 *  the phone's line of controls. */
export function SourceSuggestions({ sources, onPick }: { sources: ReadonlyArray<{ name: string; count: number }>; onPick: (name: string) => void }) {
  if (sources.length === 0) return null;
  return <div className="absolute left-0 right-0 top-full z-popover mt-2 rounded-md border border-tea-border bg-tea-elevated py-1 shadow-xl" aria-label="Source suggestions">
    {sources.map(vendor => (
      <button key={vendor.name} type="button" onClick={() => onPick(vendor.name)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-ui-12 text-tea-text-sec hover:bg-tea-accent-sub" aria-label={`${vendor.name}, ${vendor.count} teas`}><MapPin size={12} aria-hidden="true" /><span>{vendor.name}</span><span className="ml-auto font-mono text-tea-text-dim">{vendor.count}</span></button>
    ))}
  </div>;
}
