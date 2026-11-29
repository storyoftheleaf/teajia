// Version 3, "Supplier morning" (placeholder name): tap a supplier and
// everything waiting from them is on one page (?supplier=V17): samples to
// taste one after another, several decided together, low teas reordered as
// last time, and the parcel on the way checked off. Nothing is sent.
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight, Check } from 'lucide-react';
import { Button } from '../../../components/shared/Button';
import { BottomSheet } from '../../../components/shared/BottomSheet';
import { SupplierLine } from '../../../components/shared/SupplierLine';
import { ItemCode, LikeSlider } from '../../../admin/components/inventory/phone/SampleDecide';
import { isLow } from '../../../admin/components/inventory/phone/groupStock';
import { TYPOGRAPHY_CLASSES } from '../../../designTokens';
import { useStepParam } from '../../../hooks/useStepParam';
import { useAdminBack } from '../../../admin/hooks/useAdminBack';
import { teaMatches } from './countWords';
import { SUPPLIERS, supplierByCode, type PreviewSupplier, type PreviewTea } from './fixtures';
import { teaTotal, usePreviewShop } from './previewStore';
import { StockScreen } from './StockScreen';
import { useOpenStep } from './useOpenStep';

const g = (n: number) => n.toLocaleString('en-US');
const pageHref = (code: string) => `?v=3&supplier=${encodeURIComponent(code)}`;

function useWaiting(code: string) {
  const teas = usePreviewShop(s => s.teas);
  const samples = usePreviewShop(s => s.samples);
  const parcels = usePreviewShop(s => s.parcels);
  return useMemo(() => {
    const own = samples.filter(x => x.supplier === code && x.decision == null);
    return {
      toTaste: own.filter(x => x.score == null),
      toDecide: own.filter(x => x.score != null),
      decided: samples.filter(x => x.supplier === code && x.decision != null),
      low: teas.filter(t => t.supplier === code && isLow(t.product)),
      coming: parcels.filter(p => p.supplier === code && !p.arrived),
      arrived: parcels.filter(p => p.supplier === code && p.arrived),
    };
  }, [teas, samples, parcels, code]);
}

/** The words under a supplier on the morning list: what is waiting, never how much. */
function waitingWords(w: ReturnType<typeof useWaiting>): string[] {
  const words: string[] = [];
  if (w.toTaste.length) words.push('Samples to taste');
  if (w.toDecide.length) words.push('Samples to decide');
  if (w.low.length) words.push('Running low');
  if (w.coming.length) words.push('Parcel on the way');
  return words;
}

function MorningLine({ supplier, onOpen }: { supplier: PreviewSupplier; onOpen: () => void }) {
  const words = waitingWords(useWaiting(supplier.code));
  if (!words.length) return null;
  return <li className="list-none border-b border-tea-border py-2 pl-2 pr-3">
    <SupplierLine name={supplier.name} code={supplier.code} href={pageHref(supplier.code)} onToggle={onOpen}
      actions={<button type="button" onClick={onOpen} aria-label={`Open ${supplier.name}'s morning`} className="tap-target flex w-11 items-center justify-center text-tea-gold"><ChevronRight size={18} aria-hidden="true" /></button>} />
    <p className="m-0 -mt-1 pl-14 text-ui-12 text-tea-text-sec">{words.join(' · ')}</p>
  </li>;
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="border-b border-tea-border px-4 py-3">
    <h2 className={`${TYPOGRAPHY_CLASSES.h3} m-0 mb-2`}>{title}</h2>
    {children}
  </section>
);
const Empty = ({ children }: { children: ReactNode }) => <p className="m-0 py-2 text-ui-14 text-tea-text-sec">{children}</p>;

function SupplierPage({ supplier }: { supplier: PreviewSupplier }) {
  const w = useWaiting(supplier.code);
  const shop = usePreviewShop();
  const back = useAdminBack('?v=3');
  const [sampleId, setSampleId] = useStepParam('sample');
  const [draftCode, openDraft, closeDraft] = useOpenStep('draft');
  const [shortCode, openShort, closeShort] = useOpenStep('short');
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [shortDraft, setShortDraft] = useState('');
  const [undo, setUndo] = useState<{ said: string; shop: ReturnType<typeof shop.snapshot> } | null>(null);
  const [draftGrams, setDraftGrams] = useState<string | null>(null);
  const [kept, setKept] = useState<string[]>([]);

  const sample = sampleId ? shop.samples.find(x => x.id === sampleId) ?? null : null;
  const nextSample = sample ? w.toTaste.find(x => x.id !== sample.id) ?? null : null;
  const draftTea = draftCode ? shop.teas.find(t => t.code === draftCode) ?? null : null;
  const parcel = w.coming[0] ?? null;
  const shortLine = parcel && shortCode ? parcel.lines.find(l => l.teaCode === shortCode) ?? null : null;

  const remember = (said: string) => setUndo({ said, shop: shop.snapshot() });
  const decide = (decision: 'chosen' | 'rejected') => {
    const ids = [...ticked];
    if (!ids.length) return;
    remember(`${decision === 'chosen' ? 'Chose' : 'Rejected'} ${ids.map(id => shop.samples.find(x => x.id === id)?.code).join(', ')}`);
    shop.decideSamples(ids, decision);
    setTicked(new Set());
  };
  const receive = () => {
    if (!parcel) return;
    const shorts = parcel.lines.filter(l => l.short > 0);
    remember(shorts.length ? `Parcel of ${parcel.sent} came, ${shorts.map(l => `${l.name} ${g(l.short)} g short`).join(', ')}` : `Parcel of ${parcel.sent} all came`);
    shop.receiveParcel(parcel.id);
  };

  const message = (tea: PreviewTea, grams: number) => {
    const last = tea.last!;
    const yuan = Math.round((last.yuan / last.grams) * grams);
    return `Hello ${supplier.name}, could I have ${g(grams)} g of ${tea.product.productName} (${tea.code}) again, the same as on ${last.date}? Last time it was ${g(last.yuan)} yuan for ${g(last.grams)} g, so about ${g(yuan)} yuan. Thank you, Adrian`;
  };
  const grams = draftTea?.last ? Number(draftGrams ?? draftTea.last.grams) || 0 : 0;

  return <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-nav" data-testid="supplier-morning">
    <div className="flex items-center gap-2 border-b border-tea-border px-2 py-2">
      <button type="button" onClick={back} aria-label="Back to Stock" className="tap-target flex w-11 items-center justify-center text-tea-text-sec"><ArrowLeft size={20} aria-hidden="true" /></button>
      <SupplierLine name={supplier.name} code={supplier.code} className="min-w-0 flex-1 !p-0" />
    </div>

    {undo && <div className="flex items-center gap-3 bg-tea-surface px-4 py-2 text-ui-13 text-tea-text" aria-live="polite" data-testid="morning-undo">
      <span className="min-w-0 flex-1">{undo.said}</span>
      <button type="button" className="tap-target text-tea-gold" onClick={() => { shop.restore(undo.shop); setUndo(null); }}>Undo</button>
    </div>}

    <Section title="To taste">
      {w.toTaste.length === 0 && !sample && <Empty>Nothing to taste from {supplier.name}.</Empty>}
      {sample && <div className="mb-2 rounded-xl bg-tea-surface p-3" data-testid="tasting-panel" aria-label={`Tasting ${sample.name}`}>
        <div className="flex items-center gap-2">
          <ItemCode code={sample.code} />
          <span className="min-w-0 flex-1 truncate font-display text-ui-17 font-semibold text-tea-text">{sample.name}</span>
          <button type="button" onClick={() => setSampleId(null)} className="tap-target text-ui-13 text-tea-text-sec">Close</button>
        </div>
        <p className="m-0 mt-1 text-ui-12 text-tea-text-sec">Quoted {g(sample.quoteYuanPerKg)} yuan a kilo</p>
        <div className="mt-2 flex items-center gap-2">
          <span className="shrink-0 text-ui-12 text-tea-text-sec">Score</span>
          <LikeSlider value={sample.score} onChange={v => shop.scoreSample(sample.id, v)} />
        </div>
        <input value={sample.note} onChange={e => shop.scoreSample(sample.id, sample.score, e.target.value)} placeholder="A word or two, if you like" aria-label="Note"
          className="mt-2 h-10 w-full rounded-md border border-tea-border bg-tea-bg px-2 text-ui-14 text-tea-text outline-none placeholder:text-tea-text-dim focus:border-tea-gold" />
        <div className="mt-2 flex items-center gap-2">
          <span className="text-ui-12 text-tea-text-sec">{sample.score != null ? `Saved, ${sample.score} of 10` : ''}</span>
          <Button variant="primary" size="sm" type="button" className="ml-auto"
            onClick={() => setSampleId(nextSample?.id ?? null)}>{nextSample ? 'Next sample' : 'Done'}</Button>
        </div>
      </div>}
      <ul className="m-0 grid p-0">
        {w.toTaste.filter(x => x.id !== sample?.id).map(x => <li key={x.id} className="list-none">
          <button type="button" onClick={() => setSampleId(x.id)} aria-expanded={sampleId === x.id}
            className="flex min-h-11 w-full items-center gap-2 border-b border-tea-border text-left">
            <ItemCode code={x.code} />
            <span className={`min-w-0 flex-1 truncate font-display text-ui-16 font-semibold ${sampleId === x.id ? 'text-tea-gold' : 'text-tea-text'}`}>{x.name}</span>
            <span className="shrink-0 text-ui-12 text-tea-text-sec">{x.grams} g</span>
          </button>
        </li>)}
      </ul>
    </Section>

    <Section title="Decide">
      {w.toDecide.length === 0 ? <Empty>{w.decided.length ? "Nothing waiting for a yes or no." : "Nothing tasted yet."}</Empty> : <>
        <ul className="m-0 grid p-0" aria-label="Tasted samples">
          {w.toDecide.map(x => {
            const on = ticked.has(x.id);
            return <li key={x.id} className="list-none">
              <button type="button" role="checkbox" aria-checked={on}
                onClick={() => setTicked(prev => { const next = new Set(prev); if (next.has(x.id)) next.delete(x.id); else next.add(x.id); return next; })}
                className="flex min-h-11 w-full items-center gap-3 border-b border-tea-border text-left">
                <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${on ? 'border-tea-gold text-tea-gold' : 'border-tea-border'}`}>{on && <Check size={14} />}</span>
                <ItemCode code={x.code} />
                <span className="min-w-0 flex-1 truncate font-display text-ui-16 font-semibold text-tea-text">{x.name}</span>
                <span className="shrink-0 font-mono text-ui-13 tabular-nums text-tea-gold-lt">{x.score}</span>
              </button>
            </li>;
          })}
        </ul>
        <div className="mt-2 flex items-center gap-2">
          <Button variant="secondary" size="sm" type="button" disabled={!ticked.size} onClick={() => decide('rejected')}>Reject</Button>
          <Button variant="primary" size="sm" type="button" className="ml-auto" disabled={!ticked.size} onClick={() => decide('chosen')}>Choose</Button>
        </div>
      </>}
      {w.decided.length > 0 && <p className="m-0 mt-2 text-ui-12 text-tea-text-sec">
        {w.decided.map(x => `${x.code} ${x.decision === 'chosen' ? 'chosen' : 'rejected'}`).join(' · ')}
      </p>}
    </Section>

    <Section title="Running low">
      {w.low.length === 0 ? <Empty>Nothing from {supplier.name} is running low.</Empty> : <ul className="m-0 grid gap-2 p-0">
        {w.low.map(t => <li key={t.code} className="list-none border-b border-tea-border pb-2">
          <div className="flex items-center gap-2">
            <ItemCode code={t.code} />
            <span className="min-w-0 flex-1 truncate font-display text-ui-16 font-semibold text-tea-text">{t.product.productName}</span>
            <span className="shrink-0 font-mono text-ui-13 tabular-nums text-tea-gold-lt">{g(teaTotal(t))} g</span>
          </div>
          {t.last ? <Button variant="secondary" size="sm" type="button" className="mt-1" onClick={() => { setDraftGrams(null); openDraft(t.code); }}>
            Same as last time: {g(t.last.grams)} g, {g(t.last.yuan)} yuan
          </Button> : <Empty>No earlier order to repeat.</Empty>}
          {kept.includes(t.code) && <p className="m-0 mt-1 text-ui-12 text-tea-text-sec">Draft order kept</p>}
        </li>)}
      </ul>}
    </Section>

    <Section title="On the way">
      {!parcel ? <Empty>{w.arrived.length ? `The parcel of ${w.arrived[0].sent} has come.` : `Nothing on the way from ${supplier.name}.`}</Empty> : <>
        <p className="m-0 mb-1 text-ui-12 text-tea-text-sec">Sent {parcel.sent}</p>
        <ul className="m-0 grid p-0">
          {parcel.lines.map(l => <li key={l.teaCode} className="list-none border-b border-tea-border py-1.5">
            <div className="flex min-h-11 items-center gap-2">
              <ItemCode code={l.teaCode} />
              <span className="min-w-0 flex-1 truncate text-ui-15 text-tea-text">{l.name}</span>
              <span className="shrink-0 font-mono text-ui-13 tabular-nums text-tea-text">{g(l.grams)} g{l.short > 0 && <span className="text-tea-gold-lt">, {g(l.short)} short</span>}</span>
              <button type="button" onClick={() => { setShortDraft(l.short ? String(l.short) : ''); openShort(l.teaCode); }} className="tap-target text-ui-13 text-tea-gold" aria-label={`${l.name} came short`}>Short</button>
            </div>
            {shortLine?.teaCode === l.teaCode && <form className="flex flex-wrap items-center gap-2 pb-1" onSubmit={e => { e.preventDefault(); shop.setShort(parcel.id, l.teaCode, Math.min(l.grams, Math.max(0, Number(shortDraft) || 0))); closeShort(); }}>
              <label className="flex items-center gap-2 text-ui-13 text-tea-text-sec">Missing
                <input autoFocus inputMode="decimal" value={shortDraft} onChange={e => setShortDraft(e.target.value)} aria-label={`Grams of ${l.name} missing`}
                  className="h-10 w-20 rounded-md border border-tea-border bg-tea-bg px-2 text-right font-mono text-ui-15 text-tea-text outline-none focus:border-tea-gold" /> g
              </label>
              <span className="text-ui-12 text-tea-text-sec">{Number(shortDraft) > 0 ? `${g(Math.max(0, l.grams - Number(shortDraft)))} g came` : ''}</span>
              <Button variant="quiet" size="sm" type="button" className="ml-auto" onClick={closeShort}>Cancel</Button>
              <Button variant="primary" size="sm" type="submit">Save</Button>
            </form>}
          </li>)}
        </ul>
        <Button variant="primary" size="sm" type="button" className="mt-2" onClick={receive}>
          {parcel.lines.some(l => l.short > 0) ? 'The rest came' : 'All came'}
        </Button>
      </>}
    </Section>

    <BottomSheet open={!!draftTea?.last} onOpenChange={open => { if (!open) closeDraft(); }} title={`Order from ${supplier.name}`} description="Same as last time">
      {draftTea?.last && <div className="grid gap-3 px-2 pb-3" data-testid="draft-order">
        <label className="flex items-center gap-2 text-ui-14 text-tea-text-sec">Grams
          <input inputMode="decimal" value={draftGrams ?? String(draftTea.last.grams)} onChange={e => setDraftGrams(e.target.value)} aria-label="Grams to order"
            className="h-10 w-24 rounded-md border border-tea-border bg-tea-bg px-2 text-right font-mono text-ui-15 text-tea-text outline-none focus:border-tea-gold" />
        </label>
        <p className="m-0 whitespace-pre-wrap rounded-xl bg-tea-surface p-3 text-ui-14 leading-relaxed text-tea-text" data-testid="draft-message">{message(draftTea, grams)}</p>
        <div className="flex items-center gap-2">
          <Button variant="quiet" size="sm" type="button" onClick={() => { void navigator.clipboard?.writeText(message(draftTea, grams)).catch(() => {}); }}>Copy text</Button>
          <Button variant="primary" size="sm" type="button" className="ml-auto" onClick={() => { setKept(k => [...k, draftTea.code]); closeDraft(); }}>Keep as draft</Button>
        </div>
      </div>}
    </BottomSheet>
  </div>;
}

export function SupplierMorning() {
  const [code, setCode] = useStepParam('supplier');
  const teas = usePreviewShop(s => s.teas);
  const supplier = code ? supplierByCode(code) : null;
  if (code && !supplier) {
    return <div className="px-4 py-10 text-center">
      <p className="text-ui-14 text-tea-text-sec">No supplier {code} in this shop.</p>
      <Button variant="secondary" size="sm" type="button" onClick={() => setCode(null)}>Back to Stock</Button>
    </div>;
  }
  if (supplier) return <SupplierPage key={supplier.code} supplier={supplier} />;
  const morning = <section aria-label="Waiting this morning" className="border-b border-tea-border pt-1">
    <h2 className="m-0 px-4 pt-1 text-ui-11 uppercase tracking-[0.08em] text-tea-text-sec">Waiting this morning</h2>
    <ul className="m-0 p-0">{SUPPLIERS.map(s => <MorningLine key={s.code} supplier={s} onOpen={() => setCode(s.code)} />)}</ul>
  </section>;
  return <StockScreen
    matches={teaMatches}
    searchLabel="Search by name, code or your name for it"
    codeOf={p => teas.find(t => t.product.id === p.id)?.code}
    supplierHref={pageHref}
    top={morning}
  />;
}
