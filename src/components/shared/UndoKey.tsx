import { commandKey, useShortcuts } from '../../lib/shortcuts';
import { undoLast } from '../../lib/undo';

/** ⌘Z (Ctrl+Z off a Mac) takes the newest saved edit back (src/lib/undo.ts).
 *  Inside a text field the field's own undo runs instead. Mounted once per app
 *  with that app's toast. */
export function UndoKey({ say }: { say: (message: string, type?: 'success' | 'error' | 'info') => void }) {
  useShortcuts('Everywhere', [{
    keys: ['⌘', 'Z'], label: 'Undo the last change', match: commandKey('z'), whileDialog: true,
    run: () => {
      undoLast()
        .then(label => say(label ? `Undone: ${label}` : 'Nothing to undo', 'info'))
        .catch(() => say('Could not undo that one', 'error'));
    },
  }]);
  return null;
}
