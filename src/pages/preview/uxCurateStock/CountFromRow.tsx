// Version 1, "Count from the row" (placeholder name): the grams on a row are
// the field. Type 1485, 1000+485, 140 house or 0; it is always a recount, and
// the row says what changed with Undo on the same line.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Product } from '../../../admin/types';
import { Button } from '../../../components/shared/Button';
import { readCount, teaMatches } from './countWords';
import { usePreviewShop, teaTotal } from './previewStore';
import { StockScreen } from './StockScreen';
import { useOpenStep } from './useOpenStep';

const g = (n: number) => n.toLocaleString('en-US');

interface Done { code: string; was: number; now: number; before: { shop: number; house: number } }

export function CountFromRow() {
  const teas = usePreviewShop(s => s.teas);
  const setCount = usePreviewShop(s => s.setCount);
  const [counting, openCount, closeCount] = useOpenStep('count');
  const [draft, setDraft] = useState('');
  const [done, setDone] = useState<Done | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const teaOf = useCallback((p: Product) => teas.find(t => t.product.id === p.id) ?? null, [teas]);
  const editing = counting ? teas.find(t => t.code === counting) ?? null : null;

  useEffect(() => {
    if (editing) { setDraft(String(teaTotal(editing))); requestAnimationFrame(() => { inputRef.current?.focus(); inputRef.current?.select(); }); }
  }, [editing?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const reading = editing ? readCount(draft, editing) : null;
  const save = () => {
    if (!editing || !reading?.ok) return;
    setDone({ code: editing.code, was: teaTotal(editing), now: reading.total, before: { shop: editing.shop, house: editing.house } });
    setCount(editing.code, reading.shop, reading.house);
    closeCount();
  };
  const undo = () => {
    if (!done) return;
    setCount(done.code, done.before.shop, done.before.house);
    setDone(null);
  };

  const stockCell = (p: Product) => {
    const tea = teaOf(p);
    if (!tea) return null;
    if (editing?.code === tea.code) {
      return <input
        ref={inputRef}
        aria-label={`Count of ${p.productName}`}
        value={draft}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); save(); }
          if (e.key === 'Escape') { e.preventDefault(); closeCount(); }
        }}
        className="h-9 w-[6.5rem] rounded-md border border-tea-gold bg-tea-bg px-2 text-right font-mono text-ui-15 tabular-nums text-tea-text outline-none"
      />;
    }
    const low = p.stockGrams > 0 && p.stockGrams <= p.lowStockThreshold;
    return <button
      type="button"
      aria-label={`Count ${p.productName}, ${g(teaTotal(tea))} g now`}
      onClick={() => { setDone(null); openCount(tea.code); }}
      className={`tap-target flex min-w-[2.75rem] items-center justify-end border-b border-dashed border-tea-border font-mono text-ui-13 tracking-tight tabular-nums ${low ? 'text-tea-gold-lt' : 'text-tea-text'}`}
    >{g(teaTotal(tea))}</button>;
  };

  const belowRow = (p: Product) => {
    const tea = teaOf(p);
    if (!tea) return null;
    if (editing?.code === tea.code && reading) {
      return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-tea-surface py-2 pl-4 pr-3" data-testid="count-reading">
        <Button variant="quiet" size="sm" type="button" onClick={closeCount}>Cancel</Button>
        <p aria-live="polite" className={`m-0 min-w-0 flex-1 text-ui-13 ${reading.ok ? 'text-tea-text-sec' : 'text-tea-gold-lt'}`}>
          {reading.ok ? reading.summary : reading.reason}
        </p>
        <Button variant="primary" size="sm" type="button" disabled={!reading.ok} onClick={save}>Save</Button>
      </div>;
    }
    if (done?.code === tea.code) {
      return <div className="flex flex-wrap items-center gap-x-3 bg-tea-surface py-1 pl-4 pr-3 text-ui-13 text-tea-text-sec" data-testid="count-done">
        <span>Was {g(done.was)} g, now {g(done.now)} g{tea.house > 0 ? `, ${g(tea.house)} at Adrian's house` : ''}</span>
        <button type="button" onClick={undo} className="tap-target ml-auto text-tea-gold">Undo</button>
      </div>;
    }
    return null;
  };

  return <StockScreen
    matches={teaMatches}
    searchLabel="Search by name, code or your name for it"
    codeOf={p => teaOf(p)?.code}
    stockCell={stockCell}
    belowRow={belowRow}
  />;
}
