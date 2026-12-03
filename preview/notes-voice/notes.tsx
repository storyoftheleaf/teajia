// Design preview, Source in Curate: three ways to make voice the way a note
// goes in, with the tasting's words read from the tasting and typing as a
// small fallback. Open /preview/notes-voice/?v=1 (or 2, 3) on the local
// server. Made-up tea and words; nothing is recorded or sent. The card around
// the notes is the live Source card's own markup and classes, so each option
// is seen in place.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Camera, ChevronDown, ChevronRight, Mic, Plus, Share2, Sparkles, Square } from 'lucide-react';
import { getStockTypeFinish } from '../../src/admin/themeUtils';
import '../../src/styles/tailwind.css';
import '../../src/styles/card-utilities.css';
import '../../src/styles/curate-directions.css';
import './style.css';

type Version = '1' | '2' | '3';

const PHOTO = '/craft/tea-reference.jpg';

const TASTING = {
  when: '2 Dec',
  quality: 8,
  words: 'Thick, smooth, long. Roasted, mineral. Calm.',
  note: 'The roast sits behind the fruit. By the third cup it turns to wet stone and orchid.',
  brewed: 'Gaiwan · 98°C',
};

// Newest first, as the thread shows them.
const VOICE = [
  { id: 'v3', day: 'Today', time: '14:12', length: '0:42', text: 'He fires it three times over charcoal, the last firing in October. He is holding twenty jin back for spring.' },
  { id: 'v2', day: 'Today', time: '13:50', length: '0:15', text: 'Asked about the 2023. Sold out, a little may come back from a buyer in Xiamen.' },
  { id: 'v1', day: '1 Dec', time: '16:40', length: '0:21', text: 'Upper garden, old bushes, picked late after the rain.' },
];

/** Record: one tap starts, the same tap stops. Here it only shows the two states. */
function RecordButton({ wide = false, label = 'Record a note' }: { wide?: boolean; label?: string }) {
  const [on, setOn] = useState(false);
  return (
    <button type="button" className={`nv-record ${wide ? 'is-wide' : ''}`} aria-pressed={on} onClick={() => setOn(!on)}>
      {on ? <Square size={16} fill="currentColor" aria-hidden="true" /> : <Mic size={20} strokeWidth={1.6} aria-hidden="true" />}
      <span>{on ? 'Recording 0:07 · Stop' : label}</span>
    </button>
  );
}

/** The fallback: a quiet word that opens one field. */
function TypeInstead({ word = 'Type instead' }: { word?: string }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="nv-quiet" onClick={() => setOpen(true)}>{word}</button>;
  return (
    <div className="nv-type">
      <textarea aria-label="Type a note" rows={2} autoFocus placeholder="Type a note" />
      <button type="button" className="nv-quiet" onClick={() => setOpen(false)}>Add</button>
    </div>
  );
}

function PhotoThumb({ size }: { size: 'small' | 'large' }) {
  return (
    <button type="button" className={`nv-photo is-${size}`} aria-label="Photo 1, add another">
      <img src={PHOTO} alt="" />
    </button>
  );
}

function VoiceNote({ note, gutter = false }: { note: typeof VOICE[number]; gutter?: boolean }) {
  if (gutter) return (
    <li className="nv-entry">
      <span className="nv-when"><b>{note.day}</b>{note.time}</span>
      <div><p className="nv-words">{note.text}</p><span className="nv-meta">Voice · {note.length}</span></div>
    </li>
  );
  return (
    <li>
      <span className="nv-meta">{note.day} {note.time} · {note.length}</span>
      <p className="nv-words">{note.text}</p>
    </li>
  );
}

/** 1. Record takes the note box's place; the reading sits below the decision: voice notes first, then the tasting. */
function OptionOne() {
  return {
    row: (
      <div className="nv-row">
        <PhotoThumb size="small" />
        <RecordButton wide />
        <TypeInstead word="Type" />
      </div>
    ),
    record: (
      <>
        <section className="nv-block" aria-label="Voice notes">
          <header><span className="nv-label">Voice notes · {VOICE.length}</span></header>
          <ul className="nv-list">{VOICE.slice(0, 2).map(n => <VoiceNote key={n.id} note={n} />)}</ul>
          <footer><button type="button" className="nv-quiet">1 earlier</button></footer>
        </section>
        <section className="nv-block" aria-label="From the tasting">
          <header><span className="nv-label">From the tasting · {TASTING.when}</span><span className="nv-score">{TASTING.quality}<small>/10</small></span></header>
          <p className="nv-words is-italic">{TASTING.words}</p>
          <p className="nv-words">{TASTING.note}</p>
          <footer><span className="nv-meta">{TASTING.brewed}</span><button type="button" className="nv-quiet">Open tasting <ChevronRight size={14} aria-hidden="true" /></button></footer>
        </section>
      </>
    ),
  };
}

/** 2. Photo and Record as one pair; below, one dated journal: voice and tasting in the order they happened. */
function OptionTwo() {
  return {
    row: (
      <div className="nv-pair">
        <button type="button" className="nv-half"><Camera size={18} strokeWidth={1.6} aria-hidden="true" /><span>Photo · 1</span></button>
        <RecordButton label="Record" />
      </div>
    ),
    record: (
      <section className="nv-block" aria-label="Journal">
        <ol className="nv-journal">
          <VoiceNote note={VOICE[0]} gutter />
          <VoiceNote note={VOICE[1]} gutter />
          <li className="nv-entry">
            <span className="nv-when"><b>{TASTING.when}</b>Tasting</span>
            <div>
              <p className="nv-words"><span className="nv-score is-inline">{TASTING.quality}<small>/10</small></span> <i>{TASTING.words}</i> {TASTING.note}</p>
              <button type="button" className="nv-quiet is-flush">Open tasting <ChevronRight size={14} aria-hidden="true" /></button>
            </div>
          </li>
          <VoiceNote note={VOICE[2]} gutter />
        </ol>
        <footer><TypeInstead /></footer>
      </section>
    ),
  };
}

/** 3. The newest words sit beside the photo like its caption; Record under them; nothing lower on the page. */
function OptionThree() {
  const [all, setAll] = useState(false);
  return {
    row: (
      <div className="nv-caption">
        <div className="nv-caption-top">
          <PhotoThumb size="large" />
          <div className="min-w-0 flex-1">
            <span className="nv-meta">{VOICE[0].day} {VOICE[0].time} · {VOICE[0].length}</span>
            <p className="nv-words">{VOICE[0].text}</p>
          </div>
        </div>
        {all && <ul className="nv-list is-inset">{VOICE.slice(1).map(n => <VoiceNote key={n.id} note={n} />)}</ul>}
        <div className="nv-row is-flush">
          <RecordButton wide />
          <button type="button" className="nv-quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Fewer' : '2 earlier'}</button>
          <TypeInstead word="Type" />
        </div>
        <button type="button" className="nv-tasting-line">
          <span className="nv-label">Tasting</span>
          <span className="nv-score is-inline">{TASTING.quality}<small>/10</small></span>
          <span className="nv-words is-italic is-one-line">{TASTING.words}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    ),
    record: null,
  };
}

const OPTIONS: Record<Version, { name: string; build: () => { row: React.ReactNode; record: React.ReactNode } }> = {
  '1': { name: 'Record where the note box was', build: OptionOne },
  '2': { name: 'One journal, by date', build: OptionTwo },
  '3': { name: 'The words beside the photo', build: OptionThree },
};

const WEIGHTS = ['50', '100', '150', '250', '500', '600', '1 kg'];

function Source({ version }: { version: Version }) {
  const { row, record } = OPTIONS[version].build();
  const finish = getStockTypeFinish('Oolong');
  const cardStyle = { '--library-accent': finish.text, '--library-metal-hue': finish.tint, '--library-metal-l': finish.lightness } as React.CSSProperties;
  const card = 'library-tea-card curate-flow-card !overflow-visible';
  const chrome = 'curate-compact-chrome w-full border border-tea-border bg-tea-surface text-tea-text-sec';
  return (
    <div className="relative mx-auto w-full max-w-3xl pb-1.5" data-curate-source data-visual-layout="cards" data-form-layout="flow">
      <section className="library-supplier-group">
        <div className="library-supplier-header curate-flow-where capture-context-toolbar">
          <button type="button" className="library-supplier-heading w-full"><span className="flex min-w-0 items-center gap-1.5"><span className="library-supplier-name !flex-initial truncate">Huang Wei</span><ChevronDown size={16} aria-hidden="true" /></span></button>
          <button type="button" className="curate-support pill-quiet shrink-0"><span>Context</span><ChevronDown size={14} aria-hidden="true" /></button>
          <button type="button" aria-label="Start a new entry" className="curate-support pill-quiet"><Plus size={18} aria-hidden="true" /></button>
          <button type="button" className="btn-quiet btn-sm tap-target">Save</button>
        </div>
        <div className="grid gap-1.5">
          <article className={card} style={cardStyle} data-zone="identity">
            <div className="library-card-title-row curate-flow-name">
              <div className="min-w-0 flex-1"><input readOnly aria-label="Tea name" value="Bai Ji Guan" className="text-base w-full curate-primary min-h-tap rounded-none border-0 border-b border-tea-border bg-transparent px-1 py-2 font-medium focus:outline-none" /></div>
              <button type="button" className="curate-compact-target px-0.5 curate-action shrink-0" aria-label="Scan label"><span className="curate-compact-chrome border border-tea-border text-tea-text-sec"><Sparkles size={18} strokeWidth={1.5} aria-hidden="true" /></span></button>
            </div>
            <div className="library-card-subrow curate-flow-band">
              <div className="curate-flow-cell relative min-w-0 flex-1"><input readOnly aria-label="Origin" value="Wuyi" className="text-base curate-flow-input w-full" /></div>
              <button type="button" className="curate-flow-cell relative flex min-w-0 shrink-0 items-center gap-1 text-left"><span className="curate-flow-value min-w-0 truncate">Oolong</span><ChevronDown size={14} aria-hidden="true" /></button>
              <div className="curate-flow-cell relative w-[4.5rem] shrink-0"><input readOnly aria-label="Year" value="2025" className="curate-flow-input w-full text-right tabular-nums" /></div>
            </div>
            <div className="curate-flow-row curate-flow-purchase" data-zone="purchase">
              <div className="space-y-1"><div className="capture-quote space-y-1">
                <div className="capture-quote-grid capture-quote-with-form">
                  <div className="min-h-tap flex-1 min-w-0 flex items-center capture-quote-field"><button type="button" className="btn-quiet btn-sm capture-currency-trigger"><span>CN¥</span></button><input readOnly aria-label="Price" value="1400" className="curate-primary min-h-tap flex-1 min-w-0 bg-transparent text-tea-text px-1 py-2.5 outline-none tabular-nums" /></div>
                  <div className="min-h-tap flex-1 min-w-0 flex items-center capture-quote-field"><input readOnly aria-label="Grams" value="500" className="capture-weight-input curate-primary min-h-tap flex-1 min-w-0 bg-transparent text-tea-text px-1 py-2.5 outline-none tabular-nums text-right" /><span className="curate-support self-center pr-1 pl-1 text-tea-text-dim">g</span></div>
                  <button type="button" className="btn-field capture-form-trigger text-tea-text-sec"><span className="truncate">Loose</span><ChevronDown size={14} aria-hidden="true" /></button>
                </div>
                <div className="capture-mobile-weight-tools min-w-0 items-center gap-2"><div className="relative min-w-0 flex-1">
                  <div className="gram-slider"><div className="gram-slider-inner">
                    <div className="gram-slider-rail"><div className="gram-slider-rail-fill" style={{ width: '66.6667%' }} />{WEIGHTS.map((w, i) => <span key={w} className="gram-slider-tick" style={{ left: `${(i * 100) / 6}%` }} />)}</div>
                    <div className="gram-slider-knob" style={{ left: '66.6667%' }} />
                    <div className="gram-slider-scale">{WEIGHTS.map((w, i) => <button key={w} type="button" aria-pressed={i === 4} className="gram-slider-num gram-slider-mark tap-target font-sans text-ui-12 tabular-nums text-tea-text-sec" style={{ left: `${(i * 100) / 6}%`, transform: 'translateX(-50%)' }}>{w}</button>)}</div>
                  </div></div>
                </div></div>
              </div></div>
            </div>
          </article>

          <article className={card} style={cardStyle} data-zone="capture" data-arrangement="panel">
            <div className="nv-notes" data-option={version} id="notes">{row}</div>
            <div className="curate-flow-row curate-flow-buttons" data-zone="decide">
              <div className="decision-pair-wrap w-full"><div role="group" aria-label="Want or reject this tea" className="decision-pair decision-pair-full" data-look="1">
                <button type="button" aria-pressed="false" className="decision-pair-word tap-target" data-answer="reject">Reject</button>
                <button type="button" aria-pressed="false" className="decision-pair-word tap-target" data-answer="want">Want</button>
              </div></div>
            </div>
            <div className="curate-flow-row curate-flow-buttons">
              <div className="grid grid-cols-3 gap-2" data-testid="capture-action-footer">
                {['Tasting 8/10', 'Sample', 'Order'].map(word => <button key={word} type="button" className="curate-action curate-compact-target w-full min-w-0"><span className={chrome}>{word}</span></button>)}
              </div>
            </div>
          </article>

          {record && <article className={`${card} curate-flow-record nv-record-card`} style={cardStyle} data-zone="record" data-option={version}>{record}</article>}

          <div className="curate-flow-details">
            <div className="min-w-0 flex-1"><button type="button" className="btn-quiet btn-sm tap-target"><span>Tea details</span></button></div>
            <button type="button" aria-label="Share" className="curate-support pill-quiet shrink-0"><Share2 size={18} aria-hidden="true" /></button>
            <div className="flex shrink-0 flex-col items-end gap-1"><button type="button" className="btn-primary"><span>Save</span></button></div>
          </div>
        </div>
      </section>
    </div>
  );
}

function Preview() {
  const params = new URLSearchParams(window.location.search);
  const start = (['1', '2', '3'] as const).find(v => v === params.get('v')) ?? '1';
  const [version, setVersion] = useState<Version>(start);
  const choose = (v: Version) => { window.history.pushState(null, '', `?v=${v}`); setVersion(v); };
  return (
    <div className="nv-screen">
      <header className="nv-top">
        <div className="nv-rooms">
          <ArrowLeft size={20} aria-hidden="true" />
          <b>Source</b><span>Library</span><span>Orders</span>
          <span className="nv-versions" role="group" aria-label="Option">
            {(['1', '2', '3'] as const).map(v => <button key={v} type="button" aria-pressed={v === version} onClick={() => choose(v)}>{v}</button>)}
          </span>
        </div>
        <p className="nv-line">{version}. {OPTIONS[version].name}</p>
      </header>
      <main className="nv-scroll"><Source key={version} version={version} /></main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Preview />);
