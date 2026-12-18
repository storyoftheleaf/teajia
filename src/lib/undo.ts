// Undo with ⌘Z (Adrian, 2026-12-18: "you can click freely without fear").
// A screen that saves an edit pushes the way back; ⌘Z (Ctrl+Z off a Mac) takes
// the newest one back. Two edits of the same field close together are one step,
// so a field saved as it is typed goes back to what it was before typing.
// Deleting keeps its confirmation: what cannot come back is asked about first.

export interface UndoStep {
  /** Said after undoing: "Price of Lao Ban Zhang". */
  label: string;
  undo: () => void | Promise<void>;
  /** Steps from one screen; that screen clears them when it closes. */
  scope?: string;
  /** Same key within MERGE_MS of the last step: keep the older way back. */
  mergeKey?: string;
}

type Held = UndoStep & { at: number };

const MERGE_MS = 4000;
const LIMIT = 50;
let steps: Held[] = [];
let running = false;

export function pushUndo(step: UndoStep): void {
  if (running) return;
  const now = Date.now();
  const top = steps[steps.length - 1];
  if (top && step.mergeKey && top.mergeKey === step.mergeKey && now - top.at < MERGE_MS) {
    top.at = now;
    return;
  }
  steps = [...steps.slice(-(LIMIT - 1)), { ...step, at: now }];
}

/** Forget a screen's steps (its saves cannot run once it has closed). */
export function clearUndo(scope?: string): void {
  steps = scope ? steps.filter(step => step.scope !== scope) : [];
}

export function canUndo(): boolean {
  return steps.length > 0;
}

/** Take the newest step back. Resolves to its label, or null when there was none. */
export async function undoLast(): Promise<string | null> {
  const step = steps.pop();
  if (!step) return null;
  running = true;
  try { await step.undo(); }
  finally { running = false; }
  return step.label;
}
