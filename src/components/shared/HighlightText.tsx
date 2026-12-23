import '../../styles/highlight-text.css';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { marksOn, type WordMark } from '../../lib/wordMarks';

/** Where the selection stands in this box's text, without the spaces at its ends. */
function selectedSpan(box: HTMLElement, text: string): WordMark | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  // Begun or ended here: selecting the whole page is not choosing these words.
  if (!box.contains(selection.anchorNode) && !box.contains(selection.focusNode)) return null;
  const range = selection.getRangeAt(0);
  const until = (node: Node, offset: number) => { const before = document.createRange(); before.setStart(box, 0); before.setEnd(node, offset); return before.toString().length; };
  let from = box.contains(range.startContainer) ? until(range.startContainer, range.startOffset) : 0;
  let to = box.contains(range.endContainer) ? until(range.endContainer, range.endOffset) : text.length;
  while (from < to && /\s/.test(text[from])) from += 1;
  while (to > from && /\s/.test(text[to - 1])) to -= 1;
  const quote = text.slice(from, to);
  return /[\p{L}\p{N}]/u.test(quote) ? { start: from, quote } : null;
}

/** A finger's selection is still being drawn out while it changes; it is chosen once it rests this long. */
const REST = 1000;

/** Text whose words stay highlighted once they are selected (Adrian,
 *  2026-12-23: "it just highlights them and keeps them highlighted"). Nothing
 *  pops up. A tap on a highlight takes it off. */
export function HighlightText({ text, marks, onMarks, className }: { text: string; marks: readonly WordMark[]; onMarks: (marks: WordMark[], removed?: WordMark) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef({ text, marks, onMarks });
  now.current = { text, marks, onMarks };

  useEffect(() => {
    let chosen: WordMark | null = null;
    let timer = 0;
    let mouse = false;
    const keep = () => {
      window.clearTimeout(timer);
      if (!chosen) return;
      const mark = chosen; chosen = null;
      const { text: words, marks: held, onMarks: change } = now.current;
      window.getSelection()?.removeAllRanges();
      change(marksOn(words, [...held, mark]));
    };
    const selecting = () => {
      const span = box.current && selectedSpan(box.current, now.current.text);
      window.clearTimeout(timer);
      if (!span) { if (!mouse) keep(); chosen = null; return; } // tapped away: what was selected is chosen
      chosen = span;
      if (!mouse) timer = window.setTimeout(keep, REST);
    };
    const down = (event: PointerEvent) => { mouse = event.pointerType === 'mouse'; };
    // After the click this release ends in, so it is not taken for a tap on the new highlight.
    const up = () => { if (mouse) window.setTimeout(() => { mouse = false; keep(); }); };
    document.addEventListener('selectionchange', selecting);
    document.addEventListener('pointerdown', down);
    document.addEventListener('pointerup', up);
    document.addEventListener('visibilitychange', keep);
    return () => {
      keep();
      document.removeEventListener('selectionchange', selecting);
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('visibilitychange', keep);
    };
  }, []);

  const remove = (mark: WordMark) => onMarks(marks.filter(item => item !== mark), mark);
  const parts: ReactNode[] = [];
  let at = 0;
  for (const mark of marks) {
    parts.push(text.slice(at, mark.start), <mark key={mark.start} tabIndex={0} title="Tap to take the highlight off"
      onClick={() => { if (window.getSelection()?.isCollapsed !== false) remove(mark); }}
      onKeyDown={(event: KeyboardEvent) => { if (['Enter', 'Delete', 'Backspace'].includes(event.key)) { event.preventDefault(); remove(mark); } }}>{mark.quote}</mark>);
    at = mark.start + mark.quote.length;
  }
  parts.push(text.slice(at));
  return <div ref={box} className={`highlight-text ${className ?? ''}`}>{parts}</div>;
}
