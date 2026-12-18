import { useState } from 'react';
import { Modal } from './Modal';
import { plainKey, useShortcutGroups, useShortcuts } from '../../lib/shortcuts';

/** ? on any page: every key that page answers to, read from what its screens
 *  listed with `useShortcuts` (src/lib/shortcuts.ts). Mounted once, in App. */
export function ShortcutSheet() {
  const [open, setOpen] = useState(false);
  // Screens that share a title (two lists under Everywhere) read as one group,
  // and a key listed twice is shown once.
  const groups = mergeGroups(useShortcutGroups());
  useShortcuts('This list', [{ keys: ['?'], label: 'Show every key', match: plainKey('?'), run: () => setOpen(value => !value) }]);
  return <Modal isOpen={open} onClose={() => setOpen(false)} title="Keys" className="!max-w-lg">
    <div className="grid gap-5 px-6 py-5" data-testid="shortcut-sheet">
      {groups.filter(group => group.title !== 'This list').map(group => <section key={group.title}>
        <h3 className="mb-2 text-ui-12 uppercase tracking-[0.12em] text-tea-text-sec">{group.title}</h3>
        <dl className="grid gap-1.5">
          {group.lines.map(line => <div key={line.label} className="flex items-baseline justify-between gap-4">
            <dt className="text-ui-14 text-tea-text">{line.label}</dt>
            <dd className="flex shrink-0 gap-1">{line.keys.map(key => <kbd key={key} className="shortcut-key">{key}</kbd>)}</dd>
          </div>)}
        </dl>
      </section>)}
    </div>
  </Modal>;
}

function mergeGroups(groups: ReturnType<typeof useShortcutGroups>) {
  const byTitle = new Map<string, Map<string, ReturnType<typeof useShortcutGroups>[number]['lines'][number]>>();
  for (const group of groups) {
    const lines = byTitle.get(group.title) ?? new Map();
    for (const line of group.lines) lines.set(line.label, line);
    byTitle.set(group.title, lines);
  }
  return [...byTitle].map(([title, lines]) => ({ title, lines: [...lines.values()] }));
}
