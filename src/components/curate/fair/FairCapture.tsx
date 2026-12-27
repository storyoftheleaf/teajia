import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, X } from 'lucide-react';
import { useAppStore } from '../../../lib/store';
import { compressImage } from '../../../lib/imageCompressor';
import { useFocusTrap } from '../../../hooks/useFocusTrap';
import { useStepParam } from '../../../hooks/useStepParam';
import { useAdminBack } from '../../../admin/hooks/useAdminBack';
import {
  FAIR_KINDS, bagRange, fairKindWord, fairShots, removalNote, shownShots, loadFairDay, newFairDay, nextCode, nextMaker, saveFairDay, takeCode,
  type FairDay, type FairShot, type FairShotKind,
} from './fairStore';
import { sendFairShots, unsent } from './fairSender';

/**
 * Fair capture (Adrian, 2026-12-07, Fable's option 2 "Stand first"): at each
 * maker's stand, Card, then one tap per bag, then Next maker. Every shot is
 * kept on the phone and sent into a Curate import per maker when the Wi-Fi
 * allows; the import's analysis reads, translates and matches the maker.
 * The photos are evidence the analysis reads whole, so they skip the editor.
 */
export const FairCapture: React.FC = () => {
  const accountId = useAppStore(s => s.activeAccountId) ?? 'none';
  return <AccountFair key={accountId} accountId={accountId} />;
};

const AccountFair: React.FC<{ accountId: string }> = ({ accountId }) => {
  const back = useAdminBack('/admin/stock?view=samples');
  const [view, setView] = useStepParam('fair');
  const [day, setDayState] = useState<FairDay>(() => loadFairDay(accountId) ?? newFairDay());
  const [shots, setShots] = useState<FairShot[]>([]);
  const [sending, setSending] = useState(false);
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const [priceOpen, setPriceOpen] = useState(false); // history: not a step
  const [flash, setFlash] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [peek, setPeek] = useState<FairShot | null>(null); // history: not a step

  const capture = useFocusTrap<HTMLElement>(true, { visibleOnly: true });
  // This page lives in a portal over the whole app, including the rails.
  useEffect(() => {
    const app = document.getElementById('root');
    if (!app) return;
    const wasInert = app.inert;
    app.inert = true;
    return () => { app.inert = wasInert; };
  }, []);

  // The sender writes each maker's import into the same record, so every change
  // here starts from what is stored, never from this screen's older copy.
  const updateDay = useCallback((change: (latest: FairDay) => FairDay) => {
    const next = change(loadFairDay(accountId) ?? day);
    saveFairDay(accountId, next);
    setDayState(next);
  }, [accountId, day]);
  useEffect(() => { if (!loadFairDay(accountId)) saveFairDay(accountId, day); }, [accountId, day]);
  // Ask the phone to keep the waiting photos even when it runs short of space.
  useEffect(() => { void navigator.storage?.persist?.().catch(() => undefined); }, []);

  const refresh = useCallback(async () => {
    const latest = loadFairDay(accountId);
    if (!latest) return;
    setDayState(latest);
    try {
      const saved = await fairShots.list(accountId, latest.fairId);
      if (loadFairDay(accountId)?.fairId === latest.fairId) setShots(saved);
    } catch { setPhoneError('Couldn’t open the photos on this device.'); }
  }, [accountId]);
  useEffect(() => { void refresh(); }, [refresh]);

  // The sender: after every shot, every 15 seconds, and when Wi-Fi returns.
  const running = useRef(false);
  const again = useRef(false);
  const send = useCallback(async () => {
    if (running.current) { again.current = true; return; }
    running.current = true;
    setSending(true);
    try {
      do {
        again.current = false;
        try {
          await sendFairShots(accountId, () => { void refresh(); },
            () => (useAppStore.getState().activeAccountId ?? 'none') === accountId);
        } catch { /* kept on the phone; the next round retries */ }
      } while (again.current);
    } finally {
      running.current = false;
      setSending(false);
      void refresh();
    }
  }, [accountId, refresh]);
  useEffect(() => {
    void send();
    const timer = window.setInterval(() => { void send(); }, 15_000);
    const up = () => { setOnline(true); void send(); };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.clearInterval(timer); window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, [send]);

  const visible = shownShots(shots, day);
  const makerShots = visible.filter(s => s.maker === day.maker);
  const code = nextCode(day);
  const codeStyle = { '--fair-digits': code.length } as React.CSSProperties;
  const lastBag = [...makerShots].reverse().find(s => s.kind === 'bag')?.bag ?? null;
  const waiting = unsent(shots);
  const bagsToday = new Set(visible.filter(s => s.kind === 'bag').map(s => s.bag)).size;

  const keep = useCallback(async (kind: FairShotKind, blob: Blob | null, extra: { bag?: string; text?: string; maker?: number } = {}) => {
    const shot: FairShot = { id: crypto.randomUUID(), accountId, fairId: day.fairId, maker: day.maker, kind, createdAt: Date.now(), sent: false, ...extra, ...(blob ? { blob } : {}) };
    try {
      await fairShots.put(shot);
      setShots(current => [...current, shot]);
      setPhoneError(null);
      void send();
      return true;
    } catch {
      setPhoneError('Couldn’t save on this device. Check available storage and try again.');
      return false;
    }
  }, [accountId, day.fairId, day.maker, send]);

  // ── Camera: live in the page where the phone allows it, else the phone's own camera. ──
  const videoRef = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const capturing = view !== 'today';
  useEffect(() => {
    if (!capturing || !navigator.mediaDevices?.getUserMedia) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then(s => {
        if (stopped) { s.getTracks().forEach(t => t.stop()); return; }
        stream = s;
        const video = videoRef.current;
        if (video) { video.srcObject = s; void video.play().catch(() => undefined); }
        setLive(true);
      })
      .catch(() => setLive(false));
    return () => { stopped = true; stream?.getTracks().forEach(t => t.stop()); setLive(false); };
  }, [capturing]);

  const grab = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/jpeg', 0.82));
  }, []);

  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const pendingKind = useRef<FairShotKind>('bag');
  const pendingBag = useRef<string | undefined>(undefined);

  /** Gives the next code of the chosen kind; a code once given is never given again. */
  const giveCode = useCallback(() => {
    const { code, day: next } = takeCode(loadFairDay(accountId) ?? day);
    updateDay(() => next);
    return code;
  }, [accountId, day, updateDay]);

  const shoot = useCallback(async (kind: 'bag' | 'card', again?: string) => {
    const blob = live ? await grab() : null;
    if (!blob) {
      pendingKind.current = kind;
      pendingBag.current = again;
      cameraInput.current?.click();
      return;
    }
    setFlash(true);
    window.setTimeout(() => setFlash(false), 140);
    const code = kind === 'bag' ? (again ?? giveCode()) : undefined;
    await keep(kind, blob, code ? { bag: code } : {});
  }, [giveCode, grab, keep, live]);

  const fromFiles = useCallback(async (files: FileList | null, kind: FairShotKind, bag?: string) => {
    if (!files?.length) return;
    const missed: string[] = [];
    for (const file of Array.from(files)) {
      const blob = await compressImage(file, 1600, 0.82).catch(() => file);
      const label = kind === 'bag' ? bag ?? giveCode() : bag;
      if (!await keep(kind, blob, label != null ? { bag: label } : {})) missed.push(file.name);
    }
    // A later successful write must not erase a failure from the same batch.
    if (missed.length) setPhoneError(`Couldn’t save ${missed.join(', ')}. Check available storage and try again.`);
  }, [giveCode, keep]);

  /** Takes a shot out. Not sent yet: gone from the phone. Already sent: hidden here,
   *  and a line tells the analysis to leave it out; a maker already read is read again. */
  const removeShot = useCallback(async (shown: FairShot) => {
    // The sender may have sent it since this screen last looked: go by what is stored.
    const shot = (await fairShots.get(shown.id)) ?? shown;
    if (!shot.sent) {
      await fairShots.delete(shot.id);
    } else {
      await fairShots.put({ ...shot, removed: true });
      await keep('note', null, { maker: shot.maker, text: removalNote(shot) });
      updateDay(latest => {
        const m = latest.makers[shot.maker];
        return m && m.reading !== 'none' ? { ...latest, makers: { ...latest.makers, [shot.maker]: { ...m, reading: 'none' } } } : latest;
      });
    }
    setPeek(null);
    void refresh();
  }, [keep, refresh, updateDay]);

  /** Takes a whole maker out: what is still on the phone goes, its import in Curate is set aside. */
  const removeMaker = useCallback(async (n: number) => {
    for (const shot of shots.filter(s => s.maker === n && !s.sent)) await fairShots.delete(shot.id);
    updateDay(latest => {
      const makers = { ...latest.makers, [n]: { ...(latest.makers[n] ?? { n, closed: true, reading: 'none' as const }), removed: true, closed: true } };
      if (latest.maker !== n) return { ...latest, makers };
      const next = n + 1;
      return { ...latest, maker: next, makers: { ...makers, [next]: { n: next, closed: false, reading: 'none' } } };
    });
    void refresh();
    void send();
  }, [refresh, send, shots, updateDay]);

  const goNextMaker = () => { updateDay(latest => nextMaker(latest, n => shots.some(s => s.maker === n))); void send(); };
  const finishDay = goNextMaker;

  const status = waiting === 0 ? 'All sent' : !online ? `Waiting for Wi-Fi · ${waiting} on this phone` : sending ? `Sending ${waiting}` : `${waiting} on this phone, will retry`;

  // A full-screen takeover: the camera replaces the app, over the bottom bar.
  return createPortal(
    <main className="fixed inset-0 z-takeover flex flex-col bg-tea-bg text-tea-text">
      <section ref={capture} className="flex min-h-0 flex-1 flex-col" data-testid="fair-capture" aria-label="Tea fair capture">
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden"
          onChange={e => { const files = e.target.files; const kind = pendingKind.current; const bag = pendingBag.current; void (async () => {
            await fromFiles(files, kind, bag);
          })(); e.target.value = ''; }} />
        <input ref={galleryInput} type="file" accept="image/*" multiple className="hidden"
          onChange={e => { void fromFiles(e.target.files, 'card'); e.target.value = ''; }} />

        <header className="flex items-center justify-between px-2 pt-[max(env(safe-area-inset-top),8px)]">
          <button type="button" className="btn btn-quiet btn-sm tap-target" onClick={() => (view === 'today' ? setView(null) : back())}>
            <ChevronLeft size={16} aria-hidden /> Back
          </button>
          <h1 className="font-serif text-ui-18">{view === 'today' ? 'Today' : `Maker ${day.maker}`}</h1>
          <button type="button" className="btn btn-quiet btn-sm tap-target text-tea-gold" onClick={() => setView(view === 'today' ? null : 'today')}>
            {view === 'today' ? `${bagsToday} bags` : `Today · ${bagsToday}`}
          </button>
        </header>
        <p className="max-h-20 overflow-y-auto break-words px-4 pb-1 text-ui-11 text-tea-text-sec" role="status" data-testid="fair-status">{phoneError ?? status}</p>

        {view === 'today'
          ? <FairToday day={day} shots={visible} onPeek={setPeek} onRemoveMaker={n => void removeMaker(n)} onFinish={finishDay} onNewFair={() => { updateDay(latest => newFairDay(Date.now(), latest)); setView(null); }} />
          : (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto min-[568px]:max-lg:landscape:flex-row">
              <div className="flex min-h-52 min-w-0 flex-auto flex-col min-[568px]:max-lg:landscape:min-h-0 min-[568px]:max-lg:landscape:overflow-y-auto">
                <MakerStrip shots={makerShots} onPeek={setPeek} />
                <div className="relative min-h-40 flex-1 overflow-hidden bg-tea-surface">
                  <video ref={videoRef} playsInline muted autoPlay className={`absolute inset-0 h-full w-full object-cover ${live ? '' : 'hidden'}`} />
                  <div className="pointer-events-none absolute left-4 right-3 top-3 flex gap-2">
                    <div className="min-w-0 flex-1 drop-shadow [container-type:inline-size]">
                      <p className="text-ui-11 uppercase tracking-[0.12em] text-tea-text">Write on bag</p>
                      <p className="font-serif font-light leading-none text-tea-text fair-bag-code [font-variant-numeric:lining-nums]" style={codeStyle} data-testid="fair-next-bag">{code}</p>
                      <p className="font-serif text-ui-16 text-tea-text">{fairKindWord(day.kind)}</p>
                    </div>
                    {!live && <p className="max-w-24 text-right text-ui-13 text-tea-text-sec min-[568px]:max-sm:landscape:hidden">Card and Bag open the camera.</p>}
                  </div>
                  {flash && <div className="absolute inset-0 bg-tea-text/40" aria-hidden />}
                </div>
              </div>
              <div className="shrink-0 min-[568px]:max-lg:landscape:w-96 min-[568px]:max-lg:landscape:overflow-y-auto">
                {priceOpen && lastBag != null && (
                  <PriceLine bag={lastBag} onDone={text => { setPriceOpen(false); if (text) void keep('price', null, { bag: lastBag, text }); }} />
                )}

                <div className="flex flex-wrap items-center justify-between px-2 text-ui-13">
                  <button type="button" className="btn btn-quiet btn-sm tap-target" onClick={() => galleryInput.current?.click()}>From photos</button>
                  <div className="flex items-center gap-1">
                    {lastBag != null && <button type="button" className="btn btn-quiet btn-sm tap-target" onClick={() => void shoot('bag', lastBag)}>Again bag {lastBag}</button>}
                    <button type="button" className="btn btn-quiet btn-sm tap-target" disabled={lastBag == null} onClick={() => setPriceOpen(true)}>Price</button>
                  </div>
                </div>
                <KindChips chosen={day.kind} onChoose={kind => updateDay(latest => ({ ...latest, kind }))} />
                <div className="flex items-center justify-between gap-1 px-2 pb-[max(env(safe-area-inset-bottom),16px)] pt-1 landscape:max-lg:pt-0">
                  <button type="button" className="btn btn-secondary btn-sm min-w-[var(--fair-side-button)]" onClick={() => void shoot('card')} data-testid="fair-card">Card</button>
                  <button type="button" onClick={() => void shoot('bag')} data-testid="fair-bag"
                    className="flex h-[var(--fair-shutter)] w-[var(--fair-shutter)] shrink-0 flex-col items-center justify-center rounded-full border-4 border-tea-surface solid-mark shadow-lg active:scale-95 [container-type:inline-size]">
                    <span className="text-ui-11 uppercase tracking-[0.1em]">Bag</span>
                    <span className="font-serif fair-shutter-code leading-none [font-variant-numeric:lining-nums]" style={codeStyle}>{code}</span>
                  </button>
                  <button type="button" className="btn btn-primary btn-sm btn-words min-w-[var(--fair-side-button)]" onClick={goNextMaker} disabled={!makerShots.length} data-testid="fair-next-maker">Next maker</button>
                </div>
              </div>
            </div>
          )}
      </section>
      {peek && <ShotPeek shot={peek} onClose={() => setPeek(null)} onRemove={() => void removeShot(peek)} />}
    </main>,
    document.body,
  );
};

function useBlobUrl(blob?: Blob) {
  // Made and let go in one effect, so a photo never keeps an address that was already let go.
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return url;
}

const Thumb: React.FC<{ shot: FairShot; onPeek: (s: FairShot) => void; size?: number }> = ({ shot, onPeek, size = 44 }) => {
  const url = useBlobUrl(shot.blob);
  return (
    <button type="button" onClick={event => { event.currentTarget.focus({ preventScroll: true }); onPeek(shot); }} className="relative shrink-0 overflow-hidden border border-tea-border bg-tea-elevated" style={{ width: size, height: size }} aria-label={shot.kind === 'bag' ? `Bag ${shot.bag}` : 'Card'}>
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      <span className="absolute bottom-0 right-0.5 font-serif text-ui-11 text-tea-text drop-shadow">{shot.kind === 'bag' ? shot.bag : 'card'}</span>
    </button>
  );
};

const MakerStrip: React.FC<{ shots: FairShot[]; onPeek: (s: FairShot) => void }> = ({ shots, onPeek }) => {
  const photos = shots.filter(s => s.kind !== 'price');
  const cards = shots.filter(s => s.kind === 'card').length;
  const bags = new Set(shots.filter(s => s.kind === 'bag').map(s => s.bag)).size;
  return (
    <div className="flex items-center gap-2 pb-2 pl-4 pr-2 sm:pr-4">
      <div className="flex max-h-24 min-h-tap flex-1 flex-wrap gap-1.5 overflow-y-auto">
        {photos.length ? photos.map(s => <Thumb key={s.id} shot={s} onPeek={onPeek} />) : <p className="self-center text-ui-12 text-tea-text-dim">Card first, then each bag</p>}
      </div>
      {photos.length > 0 && <p className="shrink-0 text-ui-11 text-tea-text-sec">{cards ? 'Card' : 'No card'} · {bags} {bags === 1 ? 'bag' : 'bags'}</p>}
    </div>
  );
};

const PriceLine: React.FC<{ bag: string; onDone: (text: string | null) => void }> = ({ bag, onDone }) => {
  const [text, setText] = useState('');
  return (
    <form className="flex items-center gap-2 border-t border-tea-border px-4 pt-2" onSubmit={e => { e.preventDefault(); onDone(text.trim() || null); }}>
      <label className="shrink-0 text-ui-12 text-tea-text-sec" htmlFor="fair-price">Bag {bag}</label>
      <input id="fair-price" autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="80 a jin" enterKeyHint="done"
        className="min-w-0 flex-1 rounded-md border border-tea-border bg-tea-surface px-3 py-2 text-ui-16 text-tea-text" />
      <button type="submit" className="btn btn-primary btn-sm">Keep</button>
      <button type="button" className="btn btn-icon tap-target" aria-label="Close" onClick={() => onDone(null)}><X size={16} /></button>
    </form>
  );
};

const ShotPeek: React.FC<{ shot: FairShot; onClose: () => void; onRemove: () => void }> = ({ shot, onClose, onRemove }) => {
  const url = useBlobUrl(shot.blob);
  const dialog = useFocusTrap<HTMLDivElement>(true);
  return (
    <div ref={dialog} className="fixed inset-0 z-takeover flex flex-col bg-tea-bg" role="dialog" aria-modal="true"
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }} aria-label={shot.kind === 'bag' ? `Bag ${shot.bag}` : 'Card'}>
      <div className="flex items-center justify-between px-2 pt-[max(env(safe-area-inset-top),8px)]">
        <p className="px-2 font-serif text-ui-18">{shot.kind === 'bag' ? `Bag ${shot.bag}` : shot.kind === 'card' ? 'Card' : `Bag ${shot.bag} price`}</p>
        <button type="button" className="btn btn-icon tap-target" aria-label="Close" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="min-h-0 flex-1 p-3">{url ? <img src={url} alt="" className="h-full w-full object-contain" /> : <p className="p-4 text-ui-16">{shot.text}</p>}</div>
      <div className="flex justify-between px-4 pb-[max(env(safe-area-inset-bottom),16px)]">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-secondary btn-danger" onClick={onRemove} data-testid="fair-remove">Remove</button>
      </div>
    </div>
  );
};

/** Four across on narrow phones keeps the kind and its letter together. */
const KindChips: React.FC<{ chosen: string; onChoose: (letter: string) => void }> = ({ chosen, onChoose }) => (
  <div className="grid grid-cols-4 gap-1 px-2 pt-1 min-[384px]:grid-cols-[repeat(6,minmax(max-content,1fr))] landscape:max-lg:pt-0" role="radiogroup" aria-label="Kind of tea" data-testid="fair-kinds">
    {FAIR_KINDS.map(k => (
      <label key={k.letter}
        className={`flex h-[var(--fair-chip-h)] cursor-pointer flex-col items-center justify-center border border-tea-border text-tea-text focus-within:border-tea-gold ${chosen === k.letter ? 'bg-tea-gold/20' : ''}`}>
        <input type="radio" className="sr-only" name="fair-kind" value={k.letter} checked={chosen === k.letter} onChange={() => onChoose(k.letter)} />
        <span className="font-serif text-ui-18 leading-none">{k.letter}</span>
        <span className="px-1 text-ui-10 leading-tight">{k.word}</span>
      </label>
    ))}
  </div>
);

const READING_WORD: Record<string, string> = { none: '', asked: 'Reading', done: 'Read', failed: 'Read later' };

const FairToday: React.FC<{ day: FairDay; shots: FairShot[]; onPeek: (s: FairShot) => void; onRemoveMaker: (n: number) => void; onFinish: () => void; onNewFair: () => void }> = ({ day, shots, onPeek, onRemoveMaker, onFinish, onNewFair }) => {
  const makers = [...new Set(shots.map(s => s.maker))].sort((a, b) => b - a);
  const [asking, setAsking] = useState<number | null>(null); // history: not a step
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-[max(env(safe-area-inset-bottom),16px)]" data-testid="fair-today">
      <p className="px-4 pb-2 font-serif text-ui-16 text-tea-text-sec">{day.name}</p>
      {!makers.length && <p className="px-4 py-6 text-ui-13 text-tea-text-sec">Nothing yet. Card first, then each bag.</p>}
      <ul>
        {makers.map(n => {
          const mine = shots.filter(s => s.maker === n);
          const left = mine.filter(s => !s.sent).length;
          const maker = day.makers[n];
          const card = mine.some(s => s.kind === 'card');
          const prices = mine.filter(s => s.kind === 'price');
          const state = left ? 'Waiting' : maker?.closed ? READING_WORD[maker.reading] || 'Sent' : 'Sent';
          return (
            <li key={n} className="flex gap-3 border-t border-tea-border px-4 py-3">
              <p className="w-8 shrink-0 font-serif text-ui-24 leading-none">{n}</p>
              <div className="min-w-0 flex-1">
                <p className="text-ui-13">Maker {n}</p>
                <p className="text-ui-11 text-tea-text-sec">{bagRange(mine)} · {card ? 'card' : 'no card'}</p>
                {prices.length > 0 && (
                  <div className="flex flex-wrap gap-x-2">{prices.map(p => (
                    <button key={p.id} type="button" className="text-ui-11 text-tea-text-sec underline decoration-tea-border underline-offset-2" onClick={() => onPeek(p)}>{p.bag}: {p.text}</button>
                  ))}</div>
                )}
                <div className="mt-1.5 flex flex-wrap gap-1">{mine.filter(s => s.kind !== 'price').map(s => <Thumb key={s.id} shot={s} onPeek={onPeek} size={36} />)}</div>
                {asking === n ? (
                  <div className="mt-2 flex items-center gap-2">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAsking(null)}>Cancel</button>
                    <button type="button" className="btn btn-secondary btn-danger btn-words btn-sm" onClick={() => { setAsking(null); onRemoveMaker(n); }} data-testid="fair-remove-maker-yes">Remove maker {n}</button>
                  </div>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <p className="text-ui-11 text-tea-text-sec">{left ? `${state} · ${left}` : state}</p>
                {asking !== n && <button type="button" className="btn btn-quiet btn-sm tap-target" onClick={() => setAsking(n)} data-testid="fair-remove-maker">Remove</button>}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex justify-between gap-3 border-t border-tea-border px-4 pt-4">
        <button type="button" className="btn btn-secondary" onClick={onNewFair} disabled={shots.some(s => !s.sent)}>New fair</button>
        <button type="button" className="btn btn-primary" onClick={onFinish}>Finish the day</button>
      </div>
    </div>
  );
};

export default FairCapture;
