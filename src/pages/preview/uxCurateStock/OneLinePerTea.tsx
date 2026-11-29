// Version 2, "One line per tea" (placeholder name): one box at the top of
// Stock. Type, paste or say several lines; each finds its tea and shows what
// will change; one Save for all, then what changed with one Undo.
import { useMemo, useState } from 'react';
import { Mic } from 'lucide-react';
import { Button } from '../../../components/shared/Button';
import { BottomSheet, SheetOption } from '../../../components/shared/BottomSheet';
import { ItemCode } from '../../../admin/components/inventory/phone/SampleDecide';
import { readCount, readLine, teaMatches, type LineMatch } from './countWords';
import { ACCOUNT_CURRENCY, SUPPLIERS, type PreviewTea } from './fixtures';
import { teaTotal, usePreviewShop } from './previewStore';
import { StockScreen } from './StockScreen';
import { useOpenStep } from './useOpenStep';

const g = (n: number) => n.toLocaleString('en-US');
const SPOKEN_AS_TEXT = 'honey orchid 1000+250';
const CURRENCIES = ['Yuan', 'USD', 'NT', 'HKD'];
const currencyWord = (c: string) => (c === 'Yuan' ? 'yuan' : c);

interface NewTeaFields { grams: string; cost: string; currency: string; supplier: string }

type Planned =
  | { kind: 'count'; key: string; text: string; tea: PreviewTea; how: string; ok: true; shop: number; house: number; total: number; summary: string }
  | { kind: 'count'; key: string; text: string; tea: PreviewTea; how: string; ok: false; reason: string }
  | { kind: 'new'; key: string; text: string; name: string; fields: NewTeaFields; ok: boolean; reason?: string }
  | { kind: 'unknown'; key: string; text: string; ok: false; reason: string };

export function OneLinePerTea() {
  const teas = usePreviewShop(s => s.teas);
  const snapshot = usePreviewShop(s => s.snapshot);
  const restore = usePreviewShop(s => s.restore);
  const setCount = usePreviewShop(s => s.setCount);
  const addTea = usePreviewShop(s => s.addTea);
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Record<string, LineMatch>>({});
  const [newFields, setNewFields] = useState<Record<string, Partial<NewTeaFields>>>({});
  const [saved, setSaved] = useState<{ lines: string[]; undo: ReturnType<typeof snapshot> } | null>(null);
  const [picking, openPick, closePick] = useOpenStep('pick');
  const [pickQuery, setPickQuery] = useState('');

  const lines = useMemo(() => text.split('\n').map(l => l.trim()).filter(Boolean), [text]);
  const planned: Planned[] = useMemo(() => lines.map((line, i) => {
    const key = `${i}:${line}`;
    const read = readLine(line, teas, ACCOUNT_CURRENCY);
    const match = chosen[key] ?? read.match;
    if (!match) return { kind: 'unknown', key, text: line, ok: false, reason: 'No tea found. Tap to choose one.' };
    if (match.kind === 'new') {
      // Chosen as new from the sheet: read the line again as a new tea's words.
      const asNew = read.match?.kind === 'new' ? read : readLine(`new: ${line.replace(/^(?:new|add)\s*:?\s*/i, '')}`, [], ACCOUNT_CURRENCY);
      const typed = newFields[key] ?? {};
      const fields: NewTeaFields = {
        grams: typed.grams ?? (asNew.grams != null ? String(asNew.grams) : ''),
        cost: typed.cost ?? (asNew.cost != null ? String(asNew.cost) : ''),
        currency: typed.currency ?? asNew.currency ?? ACCOUNT_CURRENCY,
        supplier: typed.supplier ?? '',
      };
      const gramsOk = fields.grams.trim() !== '' && Number(fields.grams) > 0;
      const costOk = fields.cost.trim() !== '' && Number.isFinite(Number(fields.cost)) && Number(fields.cost) >= 0;
      const name = asNew.match?.kind === 'new' ? asNew.match.name : line;
      return { kind: 'new', key, text: line, name, fields, ok: gramsOk && costOk, reason: !gramsOk ? 'How many grams?' : !costOk ? 'What did it cost?' : undefined };
    }
    const tea = teas.find(t => t.code === match.code)!;
    // A tea chosen by hand: the count is whatever follows the first number.
    const countText = read.match?.kind === 'tea' ? read.countText : line.search(/\d/) >= 0 ? line.slice(line.search(/\d/)) : '';
    const how = match.how === 'code' ? 'by code' : match.how === 'nickname' ? `by "${tea.nickname}"` : 'by name';
    const result = readCount(countText, tea);
    return result.ok
      ? { kind: 'count', key, text: line, tea, how, ok: true, shop: result.shop, house: result.house, total: result.total, summary: result.summary }
      : { kind: 'count', key, text: line, tea, how, ok: false, reason: result.reason };
  }), [lines, teas, chosen, newFields]);

  const allOk = planned.length > 0 && planned.every(p => p.ok);
  const save = () => {
    if (!allOk) return;
    const undo = snapshot();
    const done: string[] = [];
    for (const p of planned) {
      if (p.kind === 'count' && p.ok) {
        done.push(`${p.tea.code} ${p.tea.product.productName}: ${p.total === teaTotal(p.tea) ? `still ${g(p.total)} g` : `${g(teaTotal(p.tea))} to ${g(p.total)} g`}${p.house > 0 ? `, ${g(p.house)} at Adrian's house` : ''}`);
        setCount(p.tea.code, p.shop, p.house);
      } else if (p.kind === 'new') {
        const code = addTea({ name: p.name, grams: Number(p.fields.grams), cost: Number(p.fields.cost), currency: p.fields.currency, supplier: p.fields.supplier || undefined });
        done.push(`New tea ${code} ${p.name}: ${g(Number(p.fields.grams))} g, cost ${p.fields.cost} ${currencyWord(p.fields.currency)}`);
      }
    }
    setSaved({ lines: done, undo });
    setText('');
    setChosen({});
    setNewFields({});
  };

  const pickingLine = picking ? planned.find(p => p.key === picking) ?? null : null;
  const choose = (match: LineMatch) => {
    if (!pickingLine) return;
    setChosen(prev => ({ ...prev, [pickingLine.key]: match }));
    setPickQuery('');
    closePick();
  };
  const setField = (key: string, field: keyof NewTeaFields, value: string) =>
    setNewFields(prev => ({ ...prev, [key]: { ...prev[key], [field]: value } }));

  const field = 'h-10 rounded-md border border-tea-border bg-tea-bg px-2 text-ui-14 text-tea-text outline-none focus:border-tea-gold';

  const box = <section aria-labelledby="count-or-add" className="border-b border-tea-border px-3 pb-3 pt-2" data-testid="count-box">
    <label id="count-or-add" htmlFor="count-or-add-lines" className="mb-1 block text-ui-12 text-tea-text-sec">Count or add</label>
    <div className="flex items-start gap-2">
      <textarea
        id="count-or-add-lines"
        value={text}
        rows={Math.min(6, Math.max(2, lines.length + 1))}
        onChange={e => { setText(e.target.value); setSaved(null); }}
        placeholder={'V1T3 1947\nV37T1 140 house rest shop\nnew: Jasmine pearls 250 g cost 120 yuan'}
        autoComplete="off"
        spellCheck={false}
        className="min-w-0 flex-1 resize-none rounded-md border border-tea-border bg-tea-bg px-3 py-2 font-mono text-ui-14 leading-snug text-tea-text outline-none placeholder:text-tea-text-dim focus:border-tea-gold"
      />
      <button
        type="button"
        aria-label="Say it"
        onClick={() => { setText(t => (t.trim() ? `${t.replace(/\s+$/, '')}\n${SPOKEN_AS_TEXT}` : SPOKEN_AS_TEXT)); setSaved(null); }}
        className="tap-target flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-tea-border text-tea-gold"
      ><Mic size={18} aria-hidden="true" /></button>
    </div>

    {planned.length > 0 && <ul className="mt-2 grid gap-1.5" aria-label="What each line will do">
      {planned.map(p => <li key={p.key} className="rounded-xl bg-tea-surface px-3 py-2" data-testid="count-line">
        <p className="m-0 truncate font-mono text-ui-11 text-tea-text-sec">{p.text}</p>
        <button type="button" onClick={() => openPick(p.key)} className="tap-target flex w-full min-w-0 items-center justify-start gap-2 text-left" aria-label={`Change the tea for "${p.text}"`}>
          {p.kind === 'count' && <>
            <ItemCode code={p.tea.code} />
            <span className="min-w-0 truncate font-display text-ui-16 font-semibold text-tea-text">{p.tea.product.productName}</span>
            <span className="ml-auto shrink-0 text-ui-11 text-tea-text-sec">{p.how}</span>
          </>}
          {p.kind === 'new' && <>
            <span className="shrink-0 text-ui-11 uppercase tracking-[0.06em] text-tea-gold-lt">New tea</span>
            <span className="min-w-0 truncate font-display text-ui-16 font-semibold text-tea-text">{p.name}</span>
          </>}
          {p.kind === 'unknown' && <span className="text-ui-14 text-tea-gold-lt">Choose a tea</span>}
        </button>
        {p.kind === 'count' && <p className={`m-0 text-ui-13 ${p.ok ? 'text-tea-text' : 'text-tea-gold-lt'}`}>
          {p.ok ? <><span className="font-mono tabular-nums">{p.total === teaTotal(p.tea) ? `Still ${g(p.total)} g` : `${g(teaTotal(p.tea))} to ${g(p.total)} g`}</span><span className="text-tea-text-sec">{p.house > 0 ? `, ${g(p.house)} at Adrian's house, ${g(p.shop)} at The shop` : ''}</span></> : p.reason}
        </p>}
        {p.kind === 'unknown' && <p className="m-0 text-ui-13 text-tea-gold-lt">{p.reason}</p>}
        {p.kind === 'new' && <div className="mt-1 flex flex-wrap items-end gap-2">
          <label className="grid gap-0.5 text-ui-11 text-tea-text-sec">Grams
            <input inputMode="decimal" value={p.fields.grams} onChange={e => setField(p.key, 'grams', e.target.value)} className={`${field} w-20 text-right font-mono`} />
          </label>
          <label className="grid gap-0.5 text-ui-11 text-tea-text-sec">Cost
            <input inputMode="decimal" value={p.fields.cost} onChange={e => setField(p.key, 'cost', e.target.value)} className={`${field} w-20 text-right font-mono`} />
          </label>
          <label className="grid gap-0.5 text-ui-11 text-tea-text-sec">In
            <select value={p.fields.currency} onChange={e => setField(p.key, 'currency', e.target.value)} className={`${field} w-24`}>
              {CURRENCIES.map(c => <option key={c} value={c}>{currencyWord(c)}</option>)}
            </select>
          </label>
          <label className="grid gap-0.5 text-ui-11 text-tea-text-sec">From
            <select value={p.fields.supplier} onChange={e => setField(p.key, 'supplier', e.target.value)} className={`${field} w-32`}>
              <option value="">Not said</option>
              {SUPPLIERS.map(s => <option key={s.code} value={s.code}>{s.code} {s.name}</option>)}
            </select>
          </label>
          {p.reason && <p className="m-0 basis-full text-ui-13 text-tea-gold-lt">{p.reason}</p>}
        </div>}
      </li>)}
    </ul>}

    {planned.length > 0 && <div className="mt-2 flex items-center gap-3">
      <Button variant="quiet" size="sm" type="button" onClick={() => { setText(''); setChosen({}); setNewFields({}); }}>Clear</Button>
      <Button variant="primary" size="sm" type="button" className="ml-auto" disabled={!allOk} onClick={save}>Save all</Button>
    </div>}

    {saved && <div className="mt-2 rounded-xl bg-tea-surface px-3 py-2" data-testid="count-saved" aria-live="polite">
      <ul className="m-0 grid gap-0.5 p-0 text-ui-13 text-tea-text">
        {saved.lines.map(line => <li key={line} className="list-none">{line}</li>)}
      </ul>
      <div className="mt-1 flex items-center">
        <span className="text-ui-12 text-tea-text-sec">Saved</span>
        <button type="button" className="tap-target ml-auto text-ui-14 text-tea-gold" onClick={() => { restore(saved.undo); setSaved(null); }}>Undo</button>
      </div>
    </div>}
  </section>;

  const options = teas.filter(t => teaMatches(t, pickQuery));
  return <>
    <StockScreen matches={teaMatches} searchLabel="Search by name, code or your name for it" codeOf={p => teas.find(t => t.product.id === p.id)?.code} top={box} />
    <BottomSheet open={!!pickingLine} onOpenChange={open => { if (!open) closePick(); }} title="Which tea is this?" description={pickingLine?.text}>
      <div className="px-2 pb-2">
        <input
          value={pickQuery}
          onChange={e => setPickQuery(e.target.value)}
          placeholder="Name, code or your name for it"
          aria-label="Find a tea"
          className="h-11 w-full rounded-md border border-tea-border bg-tea-bg px-3 text-ui-15 text-tea-text outline-none placeholder:text-tea-text-dim focus:border-tea-gold"
        />
      </div>
      <SheetOption label="A new tea" hint="Asks for grams and cost" onSelect={() => choose({ kind: 'new', name: pickingLine?.text ?? '' })} />
      {options.map(t => <SheetOption
        key={t.code}
        label={`${t.code} ${t.product.productName}`}
        hint={[t.nickname, t.product.vendor, `${g(teaTotal(t))} g`].filter(Boolean).join(' · ')}
        selected={pickingLine?.kind === 'count' && pickingLine.tea.code === t.code}
        onSelect={() => choose({ kind: 'tea', code: t.code, how: 'name' })}
      />)}
      {options.length === 0 && <p className="px-3 py-6 text-center text-ui-14 text-tea-text-sec">No tea matches "{pickQuery}".</p>}
    </BottomSheet>
  </>;
}
