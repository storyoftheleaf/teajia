import React, { useEffect, useState } from 'react';
import { Leaf, Mic, Quote, ReceiptText } from 'lucide-react';

/**
 * The Tea details sheet as three leaves on one page (Adrian, 2026-12-15, round 11
 * look C2: "go to the direction of C, but also we want more differentiation
 * between the things so it doesn't get lost"). Tea is the tea's facts in clean
 * rows, Words is his words and the description on a warm band, Ledger is the
 * money, orders and files on a recessed sheet. Each leaf opens with its own mark;
 * `TeaLeafRow` is the slim row at the foot that names the leaf in view and moves
 * between them, with the mic that starts a recording.
 */
export type TeaLeafId = 'tea' | 'words' | 'ledger';

const MARK: Record<TeaLeafId, typeof Leaf> = { tea: Leaf, words: Quote, ledger: ReceiptText };

export function TeaLeaf({ id, leaf, title, children, testId }: {
  id: string; leaf: TeaLeafId; title: string; children: React.ReactNode; testId?: string;
}) {
  const Mark = MARK[leaf];
  return <section id={id} aria-label={title} className="tea-leaf" data-leaf={leaf} data-testid={testId}>
    <h3 className="tea-leaf__head"><span className="tea-leaf__mark" aria-hidden="true"><Mark size={16} /></span>{title}</h3>
    {children}
  </section>;
}

/**
 * The foot row: Tea, Words, Ledger and the mic. The leaf whose top has passed
 * 40% of the scroll box is lit; a tap scrolls to a leaf. Which leaf is in view
 * is where he is reading, not a step, so it stays out of the address.
 */
export function TeaLeafRow({ leaves, scrollRoot, onMic }: {
  leaves: Array<{ leaf: TeaLeafId; id: string; label: string }>;
  scrollRoot: HTMLElement | null;
  onMic?: () => void;
}) {
  const [current, setCurrent] = useState<TeaLeafId>(leaves[0]?.leaf ?? 'tea');
  useEffect(() => {
    if (!scrollRoot) return;
    const read = () => {
      const line = scrollRoot.getBoundingClientRect().top + scrollRoot.clientHeight * 0.4;
      let lit = leaves[0]?.leaf ?? 'tea';
      for (const { leaf, id } of leaves) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top != null && top <= line) lit = leaf;
      }
      // At the very end the last leaf is the one being read, however short it is.
      if (scrollRoot.scrollTop + scrollRoot.clientHeight >= scrollRoot.scrollHeight - 4) lit = leaves[leaves.length - 1]?.leaf ?? lit;
      setCurrent(lit);
    };
    read();
    scrollRoot.addEventListener('scroll', read, { passive: true });
    return () => scrollRoot.removeEventListener('scroll', read);
  }, [scrollRoot, leaves]);
  return <nav className="tea-leaf-row" aria-label="Leaves of this tea">
    {leaves.map(({ leaf, id, label }) => {
      const Mark = MARK[leaf];
      return <button key={leaf} type="button" className="tea-leaf-row__word tap-target" aria-current={current === leaf ? 'true' : undefined}
        onClick={() => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>
        <Mark size={14} aria-hidden="true" />{label}
      </button>;
    })}
    {onMic && <button type="button" className="tea-leaf-row__mic tap-target" aria-label="Record your words" onClick={onMic}><Mic size={18} aria-hidden="true" /></button>}
  </nav>;
}
