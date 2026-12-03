// Design preview of tea tags: /ux-preview/tea-tags?view=tags|sheet|list|scan&look=1|2|3.
// Three looks for the printed tag at real size, each as an A4 sheet, and the
// list of teas to print as a phone screen. Made-up teas, no API calls.
// Reachable while developing only (App.tsx). The system behind it:
// /mnt/project-files/ux-upgrade/tea-tags/system.md.
import { useState } from 'react';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import { Button } from '../../../components/shared/Button';
import { SheetRow } from '../../../components/shared/BottomSheet';
import { EmptyState } from '../../../components/shared/EmptyState';
import { useStepParam } from '../../../hooks/useStepParam';
import { labelsToPrint } from '../../../samples/SampleLabelSheet';
import { TeaTag, type TagLook, type TagTea } from './TeaTag';
import { printedCode, teaTagShortUrl } from './tagUrl';

interface ListedTea extends TagTea { id: string; vendor: string; count: number }

const TEAS: ListedTea[] = [
  { id: 't1', code: 'V1T10', name: 'Yiwu Gushu 2021', chineseName: '易武古树', vendor: 'Huang Wei', count: 6 },
  { id: 't2', code: 'V1T12', name: '2019 Lao Ban Zhang Ancient Tree Sheng (spring)', chineseName: '老班章古树生茶', vendor: 'Huang Wei', count: 4 },
  { id: 't3', code: 'V4T3', name: 'Da Hong Pao', chineseName: '大红袍', vendor: 'Rui Quan', count: 8 },
  { id: 't4', code: 'V17T41', name: 'Mengsong Old Tree White Moonlight, Autumn Harvest', chineseName: '勐宋月光白', vendor: 'Jingpintang', count: 2 },
  { id: 't5', code: 'V36T104', name: 'Tie Guan Yin, traditional roast', chineseName: '传统铁观音', vendor: 'Lao Tong Zhi', count: 3 },
  { id: 't7', code: 'V22T7', name: "Bulang Mountain Ancient Arbor Raw Pu'er, First Flush Spring Harvest, Stone Pressed 2016", chineseName: '布朗山古树生普', vendor: 'Bulang Cooperative', count: 2 },
  { id: 't6', code: 'V13O2', name: 'Jianshui Purple Clay Gaiwan', chineseName: '建水紫陶盖碗', vendor: 'Jianshui Studio', count: 1 },
];

const LOOKS: Record<TagLook, { name: string; size: string; perSheet: number }> = {
  1: { name: 'Stack', size: '17 × 26 mm', perSheet: 110 },
  2: { name: 'Label', size: '38 × 21 mm', perSheet: 65 },
  3: { name: 'Spine', size: '26 × 26 mm', perSheet: 70 },
  4: { name: 'Clean 1, Centre', size: '17 × 31 mm', perSheet: 99 },
  5: { name: 'Clean 2, Side', size: '38 × 17 mm', perSheet: 80 },
  6: { name: 'Clean 3, Edge', size: '17 × 31 mm', perSheet: 99 },
};

const lookOf = (raw: string): TagLook => (['2', '3', '4', '5', '6'].includes(raw) ? Number(raw) as TagLook : 1);

// A clean sheet's grid in millimetres: where the tags start, their size and how many across and down.
const CLEAN_GRID: Partial<Record<TagLook, { left: number; top: number; wide: number; tall: number; across: number; down: number }>> = {
  4: { left: 11.5, top: 9, wide: 17, tall: 31, across: 11, down: 9 },
  5: { left: 10, top: 12.5, wide: 38, tall: 17, across: 5, down: 16 },
  6: { left: 11.5, top: 9, wide: 17, tall: 31, across: 11, down: 9 },
};

/** Short cut marks in the sheet's margin, one at the end of every cut, none between the tags. */
function CutMarks({ look }: { look: TagLook }) {
  const grid = CLEAN_GRID[look];
  if (!grid) return null;
  const right = grid.left + grid.wide * grid.across;
  const bottom = grid.top + grid.tall * grid.down;
  const mm = (value: number) => `${value}mm`;
  const marks: React.CSSProperties[] = [];
  for (let column = 0; column <= grid.across; column += 1) {
    const left = mm(grid.left + column * grid.wide - 0.05);
    marks.push({ left, top: mm(grid.top - 5), width: '0.1mm', blockSize: '3mm' }, { left, top: mm(bottom + 2), width: '0.1mm', blockSize: '3mm' });
  }
  for (let row = 0; row <= grid.down; row += 1) {
    const top = mm(grid.top + row * grid.tall - 0.05);
    marks.push({ top, left: mm(grid.left - 5), width: '3mm', blockSize: '0.1mm' }, { top, left: mm(right + 2), width: '3mm', blockSize: '0.1mm' });
  }
  return <>{marks.map((style, index) => <span key={index} className="tag-cut" style={style} />)}</>;
}

export default function TeaTagsPreview() {
  const [view] = useStepParam('view', 'tags');
  const [lookParam] = useStepParam('look', '1');
  const look = lookOf(lookParam);
  if (view === 'list') return <TagList look={look} />;
  if (view === 'sheet') return <Sheet look={look} />;
  if (view === 'scan') return <ScanBench look={look} />;
  return <Tags look={look} />;
}

/** The tag at printed size, then three times larger to read. */
function Tags({ look }: { look: TagLook }) {
  const meta = LOOKS[look];
  return (
    <div className="min-h-dvh bg-tea-bg p-6 text-tea-text" data-testid="tag-bench">
      <h1 className="type-page-title">{look}. {meta.name}</h1>
      <p className="text-ui-13 text-tea-text-sec">{meta.size} · QR 12.5 mm · {meta.perSheet} to an A4 sheet</p>
      <h2 className="mb-3 mt-6 text-ui-12 uppercase tracking-widest text-tea-text-sec">Printed size</h2>
      <div className={look >= 4 ? 'tag-bare' : 'tag-paper'}>
        {TEAS.map(tea => <TeaTag key={tea.id} tea={tea} look={look} />)}
        <div className="basis-full"><div className="tag-ruler" /><span className="tag-ruler-word">50 mm</span></div>
      </div>
      <h2 className="mb-3 mt-6 text-ui-12 uppercase tracking-widest text-tea-text-sec">Three times larger</h2>
      <div className={look >= 4 ? 'tag-bare' : 'tag-paper'} style={{ zoom: 3 }}>
        {(look >= 4 ? [TEAS[0], TEAS[3], TEAS[4]] : TEAS.slice(0, look === 2 ? 2 : 4)).map(tea => <TeaTag key={tea.id} tea={tea} look={look} />)}
      </div>
    </div>
  );
}

/** One A4 sheet, filled from the list's counts and then repeated to the last place. */
function Sheet({ look }: { look: TagLook }) {
  const once = labelsToPrint(TEAS, new Set(TEAS.map(tea => tea.id)), Object.fromEntries(TEAS.map(tea => [tea.id, tea.count])));
  const places = Array.from({ length: LOOKS[look].perSheet }, (_, place) => once[place % once.length]);
  return (
    <div className={`tag-sheet tag-sheet-${look}${look >= 4 ? ' tag-sheet-clean' : ''}`} data-testid="tag-sheet">
      <CutMarks look={look} />
      {places.map(({ key, item }, place) => <TeaTag key={`${key}:${place}`} tea={item} look={look} />)}
    </div>
  );
}

/** One tag alone on white, for the scan test (qr=10 draws the smallest QR). */
function ScanBench({ look }: { look: TagLook }) {
  const [qr] = useStepParam('qr');
  const [code] = useStepParam('code', 'V36T104');
  const tea = TEAS.find(item => item.code === code) ?? { code, name: 'Scan test' };
  return (
    <div className="tag-scan" data-testid="tag-scan" data-url={teaTagShortUrl(tea.code) ?? ''}>
      <TeaTag tea={tea} look={look} qrMm={qr ? Number(qr) : undefined} />
    </div>
  );
}

/** Tags to print: the list a tea is added to from its Library card or an order. */
function TagList({ look }: { look: TagLook }) {
  const [teas, setTeas] = useState(TEAS); // history: in-page
  const total = teas.reduce((sum, tea) => sum + tea.count, 0);
  const sheets = Math.max(1, Math.ceil(total / LOOKS[look].perSheet));
  const step = (id: string, by: number) => setTeas(now => now.flatMap(tea => tea.id !== id ? [tea] : tea.count + by < 1 ? [] : [{ ...tea, count: Math.min(99, tea.count + by) }]));
  return (
    <div className="mx-auto flex h-dvh w-full max-w-xl flex-col bg-tea-bg text-tea-text" data-testid="tag-list">
      <div className="flex shrink-0 items-center gap-3 border-b border-tea-border px-4 py-3">
        <button type="button" className="tap-target min-h-tap flex items-center gap-1.5 text-tea-text-sec hover:text-tea-text" aria-label="Back to the Library">
          <ArrowLeft size={18} aria-hidden="true" />
          <span className="text-ui-12">Back</span>
        </button>
        <span className="text-ui-16 font-medium text-tea-text">Tags to print</span>
        <span className="ml-auto text-ui-12 text-tea-text-sec tabular-nums">{total} {total === 1 ? 'tag' : 'tags'} · {sheets} {sheets === 1 ? 'sheet' : 'sheets'}</span>
      </div>
      {teas.length === 0 ? <EmptyState title="No tags to print" subtitle="Add a tea from its card in the Library, or from an order." /> : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="border-b border-tea-border px-4">
            <SheetRow label="Tag" value={`${LOOKS[look].name}, ${LOOKS[look].size}`} onSelect={() => undefined} />
          </div>
          <div className="flex flex-wrap items-end gap-3 border-b border-tea-border bg-tea-surface px-4 py-4">
            {teas.slice(0, look === 2 ? 2 : 4).map(tea => <TeaTag key={tea.id} tea={tea} look={look} />)}
          </div>
          <ul>
            {teas.map(tea => {
              const [vendor, piece] = printedCode(tea.code);
              return (
                <li key={tea.id} className="flex items-center gap-3 border-b border-tea-border px-4 py-2.5">
                  <span className="flex w-9 shrink-0 flex-col items-end text-ui-10 leading-tight text-tea-text-sec tabular-nums" aria-label={tea.code}>
                    <span aria-hidden="true">{vendor}</span><span aria-hidden="true">{piece}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-ui-16 text-tea-text">{tea.name}</span>
                    <span className="block truncate text-ui-12 text-tea-text-sec">{tea.vendor}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <button type="button" className="btn-icon btn-sm tap-target" aria-label={tea.count > 1 ? `One fewer ${tea.name}` : `Take ${tea.name} off the list`} onClick={() => step(tea.id, -1)}><Minus size={14} aria-hidden="true" /></button>
                    <span className="w-6 text-center text-ui-14 text-tea-text tabular-nums" aria-label={`${tea.count} of ${tea.name}`}>{tea.count}</span>
                    <button type="button" className="btn-icon btn-sm tap-target" aria-label={`One more ${tea.name}`} onClick={() => step(tea.id, 1)}><Plus size={14} aria-hidden="true" /></button>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-tea-border px-4 py-3">
        <Button variant="quiet" type="button" disabled={teas.length === 0} onClick={() => setTeas([])}>Clear</Button>
        <Button variant="primary" type="button" disabled={teas.length === 0} onClick={() => window.print()}>Print {total} {total === 1 ? 'tag' : 'tags'}</Button>
      </div>
    </div>
  );
}
