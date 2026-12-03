import React, { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Minus, Plus, Printer } from 'lucide-react';
import { printedCode, teaTagShortUrl } from '../lib/teaTagUrl';
import './teaTags.css';

export interface LabelItem {
  id: string;
  name: string;
  chineseName?: string;
  type?: string;
  year?: number;
  originRegion?: string;
}

interface SampleLabelSheetProps {
  samples: LabelItem[];
  columns?: 2 | 3;
  labelSize?: 'small' | 'medium';
  showSetName?: string;
  qrBaseUrl?: string;
  /** Optional: where each label's QR opens, in place of `qrBaseUrl` + id (tea tags open the tea in Curate). */
  qrUrlFor?: (item: LabelItem) => string;
  /** Optional: how many of each label to print, each with a minus and plus (tea tags for an order). */
  copies?: boolean;
  /** Optional: what the QR opens, said in the info row. */
  qrSays?: string;
}

/** Each picked label as many times as asked, in the list's order. */
export function labelsToPrint<T extends { id: string }>(items: readonly T[], picked: ReadonlySet<string>, counts: Readonly<Record<string, number>>): Array<{ key: string; item: T }> {
  return items.filter(item => picked.has(item.id)).flatMap(item =>
    Array.from({ length: Math.max(1, counts[item.id] ?? 1) }, (_, copy) => ({ key: `${item.id}:${copy}`, item })));
}

// ─── The tea tag layout ─────────────────────────────────────────────────────
// Curate's printed tea tag, Clean 2, Side (Adrian, 2026-12-03): 38 x 17 mm,
// 80 to an A4 sheet, the QR on the left, the whole name beside it and the
// code under it. Measures: "Tea tags" in src/styles/tokens.css.

/** One tea on a tag. `code` is the shop's own V number code the QR carries
 *  (never a hand-typed vendor code, which can change); `shownCode` is the code
 *  as Curate shows it, printed under the name. */
export interface TeaTagLabel { id: string; name: string; code: string | null; shownCode?: string | null }

export const TEA_TAGS_ACROSS = 5;
export const TEA_TAGS_DOWN = 16;
export const TEA_TAGS_PER_SHEET = TEA_TAGS_ACROSS * TEA_TAGS_DOWN;

const tagNumber = (box: Element, name: string) => Number(getComputedStyle(box).getPropertyValue(name)) || 0;

/** The whole text at the largest size that fits its box, a quarter point at a
 *  time, never cut (Adrian, 2026-12-03: "I would rather have it be smaller so
 *  that you don't have dot dot dot"). */
function FitText({ text, className, largest, smallest, oneLine = false }: { text: string; className: string; largest: string; smallest: string; oneLine?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fonts, setFonts] = useState(false);
  useEffect(() => { void document.fonts?.ready.then(() => setFonts(true)); }, []);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const top = tagNumber(box, largest), floor = tagNumber(box, smallest);
    if (!top) return;
    // Measured with whole lines: a trimmed line box overflows its own box by design.
    box.style.setProperty('text-box', 'normal');
    let size = top;
    box.style.fontSize = `${size}pt`;
    while (size > floor && ((!oneLine && box.scrollHeight > box.clientHeight) || box.scrollWidth > box.clientWidth)) {
      size -= 0.25;
      box.style.fontSize = `${size}pt`;
    }
    box.style.removeProperty('text-box');
    box.dataset.pt = String(size);
  }, [text, fonts, largest, smallest, oneLine]);
  return <div ref={ref} className={className}>{text}</div>;
}

/** One printed tea tag, or nothing when the tea has no code yet. */
export function TeaTag({ tea }: { tea: TeaTagLabel }) {
  const url = teaTagShortUrl(tea.code);
  if (!url) return null;
  const [vendor, piece] = printedCode(tea.shownCode || tea.code || '');
  // Level M is asked for; the QR library raises it to Q by itself whenever the
  // address still fits version 2, which every code to V99T999 does.
  return (
    <div className="tea-tag" data-tag-code={tea.code} data-tag-url={url}>
      <QRCodeSVG value={url} level="M" size={100} bgColor="white" fgColor="black" />
      <div className="tea-tag-words">
        <FitText className="tea-tag-name" text={tea.name} largest="--tag-name-largest" smallest="--tag-name-smallest" />
        <FitText className="tea-tag-code" text={`${vendor} ${piece}`.trim()} largest="--tag-code-largest" smallest="--tag-code-smallest" oneLine />
      </div>
    </div>
  );
}

/** Short cut marks in the sheet margin, one at the end of every cut. */
function TagCutMarks({ rows }: { rows: number }) {
  const at = (n: number, step: string, start: string) => `calc(var(${start}) + ${n} * var(${step}))`;
  const marks: Array<{ className: string; style: React.CSSProperties }> = [];
  for (let column = 0; column <= TEA_TAGS_ACROSS; column += 1) {
    const left = at(column, '--tag-wide', '--tag-page-left');
    marks.push(
      { className: 'tea-tag-cut tea-tag-cut-v', style: { left, top: 'calc(var(--tag-page-top) - var(--tag-cut-off) - var(--tag-cut-long))' } },
      { className: 'tea-tag-cut tea-tag-cut-v', style: { left, top: `calc(${at(rows, '--tag-tall', '--tag-page-top')} + var(--tag-cut-off))` } },
    );
  }
  for (let row = 0; row <= rows; row += 1) {
    const top = at(row, '--tag-tall', '--tag-page-top');
    marks.push(
      { className: 'tea-tag-cut tea-tag-cut-h', style: { top, left: 'calc(var(--tag-page-left) - var(--tag-cut-off) - var(--tag-cut-long))' } },
      { className: 'tea-tag-cut tea-tag-cut-h', style: { top, left: `calc(${at(TEA_TAGS_ACROSS, '--tag-wide', '--tag-page-left')} + var(--tag-cut-off))` } },
    );
  }
  return <>{marks.map((mark, index) => <span key={index} aria-hidden="true" {...mark} />)}</>;
}

/** The tags as A4 sheets, 80 to a page. */
export function TeaTagPages({ tags }: { tags: ReadonlyArray<{ key: string; item: TeaTagLabel }> }) {
  const printable = tags.filter(tag => teaTagShortUrl(tag.item.code));
  const pages = Array.from({ length: Math.ceil(printable.length / TEA_TAGS_PER_SHEET) }, (_, page) => printable.slice(page * TEA_TAGS_PER_SHEET, (page + 1) * TEA_TAGS_PER_SHEET));
  return <>{pages.map((page, index) => (
    <div key={index} className="tea-tag-page" data-testid="tea-tag-page">
      <TagCutMarks rows={Math.ceil(page.length / TEA_TAGS_ACROSS)} />
      {page.map(({ key, item }) => <TeaTag key={key} tea={item} />)}
    </div>
  ))}</>;
}

/** What the printer gets: the sheets, alone, outside every scrolling panel. */
export function TeaTagPrintRoot({ tags }: { tags: ReadonlyArray<{ key: string; item: TeaTagLabel }> }) {
  if (typeof document === 'undefined') return null;
  return createPortal(<div id="tea-tag-print-root"><TeaTagPages tags={tags} /></div>, document.body);
}

// 4-column removed: 4 × 2.625in = 10.5in which overflows 8.5in letter paper
const COLUMN_OPTIONS = [2, 3] as const;
// Avery 5160: 10 rows per sheet
const AVERY_ROWS_PER_SHEET = 10;

function LabelCell({
  sample,
  qrUrl,
  qrSize,
}: {
  sample: LabelItem;
  qrUrl: string;
  qrSize: number;
}) {
  const typeLine = [sample.type, sample.year].filter(Boolean).join(' · ');

  return (
    <div className="label-cell">
      <div className="label-qr">
        <QRCodeSVG
          value={qrUrl}
          size={qrSize}
          level="M"
          bgColor="#ffffff"
          fgColor="#000000"
        />
      </div>
      <div className="label-body">
        <div className="label-name">{sample.name || 'Unnamed'}</div>
        {sample.chineseName && (
          <div className="label-chinese">{sample.chineseName}</div>
        )}
        {typeLine && <div className="label-meta">{typeLine}</div>}
        {sample.originRegion && (
          <div className="label-region">{sample.originRegion}</div>
        )}
      </div>
      <span className="label-id">{sample.id.slice(0, 6)}</span>
    </div>
  );
}

export const SampleLabelSheet: React.FC<SampleLabelSheetProps> = ({
  samples,
  columns: initialColumns = 3,
  labelSize: initialSize = 'medium',
  showSetName,
  qrBaseUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://teajia.com'}/s/`,
  qrUrlFor,
  copies = false,
  qrSays,
}) => {
  const [counts, setCounts] = useState<Record<string, number>>({}); // history: in-page
  const setCount = (id: string, next: number) => setCounts(now => ({ ...now, [id]: Math.min(99, Math.max(1, next)) }));
  const [columns, setColumns] = useState<2 | 3>(initialColumns ?? 3);
  const [labelSize, setLabelSize] = useState(initialSize);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(samples.map(s => s.id))
  );

  const selected = useMemo(
    () => labelsToPrint(samples, selectedIds, copies ? counts : {}),
    [samples, selectedIds, counts, copies]
  );

  const hasSelection = selected.length > 0;
  const pageEstimate = Math.max(1, Math.ceil(selected.length / (columns * AVERY_ROWS_PER_SHEET)));
  const qrSize = labelSize === 'small' ? 52 : 62;

  const toggleOne = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  if (samples.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-tea-text-sec">
        <p className="text-sm">No samples to print.</p>
      </div>
    );
  }

  return (
    <>
      {/* print-color-adjust ensures QR code fill isn't stripped by the browser */}
      <style>{`
        @media print {
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          body > * { visibility: hidden; }
          #label-print-root,
          #label-print-root * { visibility: visible; }
          #label-print-root {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
          }
          .label-sheet-inner {
            margin: 0.5in 0.1875in;
            padding: 0;
            background: white;
          }
          .label-print-grid {
            display: grid !important;
            grid-template-columns: repeat(${columns}, 2.625in) !important;
            gap: 0 !important;
            padding: 0 !important;
          }
          .label-row-group {
            display: contents !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .label-cell {
            width: 2.625in !important;
            height: 1in !important;
            padding: 0.05in 0.05in 0.05in 0.04in !important;
            overflow: hidden !important;
            box-sizing: border-box !important;
            border: 0.5px dashed #ccc !important;
            background: white !important;
            break-inside: avoid !important;
            display: flex !important;
            align-items: center !important;
            gap: 0.07in !important;
            position: relative !important;
          }
          .label-qr {
            flex-shrink: 0 !important;
            padding: 0 !important;
            background: transparent !important;
            border-radius: 0 !important;
          }
          .label-qr svg {
            width: 0.7in !important;
            height: 0.7in !important;
          }
          .label-body {
            flex: 1 !important;
            min-width: 0 !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: center !important;
            padding-bottom: 8pt !important;
          }
          .label-name {
            font-size: 8.5pt !important;
            font-weight: 700 !important;
            line-height: 1.2 !important;
            color: black !important;
            font-family: Georgia, serif !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
          }
          .label-chinese {
            font-size: 7pt !important;
            line-height: 1.2 !important;
            color: #333 !important;
            font-family: Georgia, serif !important;
            font-style: italic !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
          }
          .label-meta {
            font-size: 6pt !important;
            line-height: 1.3 !important;
            color: #555 !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
          }
          .label-region {
            font-size: 6pt !important;
            line-height: 1.3 !important;
            color: #666 !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
          }
          .label-id {
            position: absolute !important;
            bottom: 2.5pt !important;
            right: 4pt !important;
            font-size: 5pt !important;
            color: #bbb !important;
            font-family: monospace !important;
            letter-spacing: 0.02em !important;
          }
          .print-hide { display: none !important; }
        }

        @media screen {
          .label-cell {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 7px 8px 16px 7px;
            position: relative;
            background: #faf7f2;
            border: 1px dashed rgba(180, 155, 110, 0.35);
            border-radius: 2px;
            overflow: hidden;
            min-height: 72px;
          }
          .label-qr {
            flex-shrink: 0;
            background: white;
            border-radius: 2px;
            padding: 2px;
            line-height: 0;
          }
          .label-body {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            justify-content: center;
          }
          .label-name {
            font-size: 11px;
            font-weight: 600;
            line-height: 1.3;
            color: #1a1008;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            font-family: var(--font-display, Georgia, serif);
          }
          .label-chinese {
            font-size: 9px;
            line-height: 1.3;
            color: #5a4432;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            font-family: var(--font-display, Georgia, serif);
            font-style: italic;
          }
          .label-meta {
            font-size: 8.5px;
            line-height: 1.3;
            color: #7a6450;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .label-region {
            font-size: 8px;
            line-height: 1.3;
            color: #9a8468;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .label-id {
            position: absolute;
            bottom: 3px;
            right: 5px;
            font-size: 7px;
            color: #c0ab8a;
            font-family: monospace;
            letter-spacing: 0.05em;
          }
          .label-print-grid {
            display: grid;
            gap: 5px;
          }
          .label-row-group {
            display: contents;
          }
          .label-sheet-inner {
            background: #f5f0e8;
            border-radius: 4px;
            padding: 12px;
            margin: 12px auto 32px;
            width: calc(100% - 40px);
            box-shadow: 0 4px 32px rgba(0,0,0,0.45), 0 1px 4px rgba(0,0,0,0.2);
            max-width: 640px;
          }
        }
      `}</style>

      {/* Controls — sticky within the scrollable container so they stay accessible during preview */}
      <div className="print-hide sticky top-[env(safe-area-inset-top)] z-10 bg-tea-bg/98 backdrop-blur-sm border-b border-tea-border shadow-[0_4px_12px_rgba(0,0,0,0.3)]">
        {/* Info row */}
        <div className="px-5 pt-4 pb-2">
          {showSetName && (
            <p className="text-ui-10 font-medium uppercase tracking-widest text-tea-text-dim mb-1">
              {showSetName}
            </p>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-sm ${!hasSelection ? 'text-tea-gold/70' : 'text-tea-text'}`}>
              {copies ? `${selected.length} label${selected.length !== 1 ? 's' : ''}` : `${selected.length} of ${samples.length} label${samples.length !== 1 ? 's' : ''} selected`}
            </span>
            {hasSelection ? (
              <span className="text-xs text-tea-text-dim">
                · ~{pageEstimate} sheet{pageEstimate !== 1 ? 's' : ''}
              </span>
            ) : (
              <span className="text-xs text-tea-gold/50">— select labels to print</span>
            )}
          </div>
          <p className="text-ui-10 text-tea-text-dim mt-1 leading-relaxed">
            {qrSays ?? <>QR links to <span className="font-mono text-tea-text-sec">teajia.com/s/</span></>}
            {' · '}Format: <span className="text-tea-text-sec">Avery 5160</span> · 8.5 × 11in, 30 per sheet
          </p>
        </div>

        {/* Controls + Print button row */}
        <div className="px-5 pb-3 flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-ui-10 font-medium uppercase tracking-widest text-tea-text-dim">
              Columns
            </span>
            <div className="flex rounded-md border border-tea-border overflow-hidden">
              {COLUMN_OPTIONS.map((n, i) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setColumns(n)}
                  className={`w-9 py-1.5 text-xs font-medium transition-colors ${
                    i > 0 ? 'border-l border-tea-border' : ''
                  } ${
                    columns === n
                      ? 'bg-tea-gold/15 text-tea-gold'
                      : 'text-tea-text-dim hover:text-tea-text hover:bg-tea-surface'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-ui-10 font-medium uppercase tracking-widest text-tea-text-dim">
              Size
            </span>
            <div className="flex rounded-md border border-tea-border overflow-hidden">
              {(['Small', 'Medium'] as const).map((s, i) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setLabelSize(s.toLowerCase() as 'small' | 'medium')}
                  className={`px-3 py-1.5 text-xs transition-colors ${
                    i > 0 ? 'border-l border-tea-border' : ''
                  } ${
                    labelSize === s.toLowerCase()
                      ? 'bg-tea-gold/15 text-tea-gold'
                      : 'text-tea-text-dim hover:text-tea-text hover:bg-tea-surface'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-auto">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!hasSelection}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors ${
                hasSelection
                  ? 'bg-tea-gold text-tea-bg hover:bg-tea-gold/90'
                  : 'bg-tea-surface text-tea-text-dim cursor-not-allowed'
              }`}
            >
              <Printer size={12} />
              Print
            </button>
          </div>
        </div>
      </div>

      {/* Label selection list */}
      <div className="print-hide px-5 py-3 border-b border-tea-border">
        <div className="flex items-center justify-between mb-2">
          <span className="text-ui-10 font-medium uppercase tracking-widest text-tea-text-dim">
            Select labels
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set(samples.map(s => s.id)))}
              className="text-ui-10 font-medium uppercase tracking-widest text-tea-text-sec hover:text-tea-gold transition-colors"
            >
              All
            </button>
            <span className="text-tea-text-dim text-ui-10">·</span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-ui-10 font-medium uppercase tracking-widest text-tea-text-sec hover:text-tea-gold transition-colors"
            >
              None
            </button>
          </div>
        </div>
        <div className="max-h-44 overflow-y-auto overscroll-contain space-y-0.5">
          {samples.map((s) => (
            <label
              key={s.id}
              className="flex items-center gap-2.5 px-1 py-1.5 rounded cursor-pointer hover:bg-tea-surface/60 transition-colors select-none"
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={selectedIds.has(s.id)}
                onChange={() => toggleOne(s.id)}
              />
              <span
                className={`flex-shrink-0 w-3.5 h-3.5 rounded-md border flex items-center justify-center transition-colors ${
                  selectedIds.has(s.id)
                    ? 'bg-tea-gold border-tea-gold'
                    : 'border-tea-border bg-transparent'
                }`}
              >
                {selectedIds.has(s.id) && (
                  <Check size={9} strokeWidth={3} className="text-tea-bg" />
                )}
              </span>
              <span className="text-xs text-tea-text truncate flex-1">
                {s.name || 'Unnamed'}
              </span>
              {s.type && (
                <span className="text-ui-10 text-tea-text-dim shrink-0">{s.type}</span>
              )}
              {copies && selectedIds.has(s.id) && (
                <span className="flex shrink-0 items-center gap-1" onClick={event => event.preventDefault()}>
                  <button type="button" className="btn-icon btn-sm tap-target" aria-label={`One fewer ${s.name || 'label'}`} disabled={(counts[s.id] ?? 1) <= 1} onClick={() => setCount(s.id, (counts[s.id] ?? 1) - 1)}><Minus size={12} aria-hidden="true" /></button>
                  <span className="w-6 text-center text-ui-12 text-tea-text tabular-nums" aria-label={`${counts[s.id] ?? 1} of ${s.name || 'this label'}`}>{counts[s.id] ?? 1}</span>
                  <button type="button" className="btn-icon btn-sm tap-target" aria-label={`One more ${s.name || 'label'}`} onClick={() => setCount(s.id, (counts[s.id] ?? 1) + 1)}><Plus size={12} aria-hidden="true" /></button>
                </span>
              )}
            </label>
          ))}
        </div>
      </div>

      {/* Preview heading */}
      <div className="print-hide px-5 pt-3">
        <span className="text-ui-10 font-medium uppercase tracking-widest text-tea-text-dim">
          Preview
        </span>
      </div>

      {/* Label grid — screen preview + print target */}
      <div id="label-print-root">
        <div className="label-sheet-inner">
          {hasSelection ? (
            <div
              className="label-print-grid"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {/* Row groups: display:contents on screen keeps grid flow; break-inside:avoid on print */}
              {Array.from({ length: Math.ceil(selected.length / columns) }, (_, rowIdx) => (
                <div key={rowIdx} className="label-row-group">
                  {selected.slice(rowIdx * columns, (rowIdx + 1) * columns).map(({ key, item }) => (
                    <LabelCell
                      key={key}
                      sample={item}
                      qrUrl={qrUrlFor ? qrUrlFor(item) : `${qrBaseUrl}${item.id}`}
                      qrSize={qrSize}
                    />
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="print-hide py-10 text-center">
              <p className="text-xs text-tea-text-dim">No labels selected — check the list above.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
