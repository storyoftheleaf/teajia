// Dev-only mock-ups of the home page's closing section ("The house"), round 2:
// /preview/footer-meaning?look=1 (One Sound) and ?look=4 (Steam and Gold).
// Mounted from App.tsx inside the import.meta.env.DEV block only. Throwaway:
// the chosen look moves into HomeV2Page and this folder is deleted.
import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LogoText } from '../../../components/Logos/LogoText';
import { INSTAGRAM_URL } from '../../../lib/siteMeta';

// The same column edge the home page uses: clear of the desktop rail.
const EDGE = 'px-6 sm:px-10 lg:pl-[calc(var(--teajia-sidebar-w)+4rem)] lg:pr-16';
const BODY = 'font-body text-ui-16 leading-[1.65]';
const META = 'font-sans text-ui-12 leading-[1.5] tracking-[0.02em]';
const DISPLAY = 'font-display font-normal tracking-[0.01em]';

/** Adrian's words (2026-09-22), unchanged. The motto's three clauses are his one line, split at its full stops. */
const FACETS = [
  { zi: '佳', title: 'Excellence', text: 'The commitment to doing everything we do, well.', lead: 'Honor the', last: 'past.' },
  { zi: '家', title: 'Home', text: 'The place we live physically and inside of ourselves. Devoted to authenticity.', lead: 'Live in the', last: 'present.' },
  { zi: '嘉', title: 'Celebration', text: 'The act of sharing, giving and receiving, in reverence.', lead: 'Create for the', last: 'future.' },
];
const HOME_LINE = 'Teajia is a home for tea. A place to source, study, and share with those who gather around the leaf.';
const JIA_LINE = 'The jiā in Teajia brings together three Chinese characters, each pronounced jiā.';

const GRAIN = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 .95 0 0 0 0 .85 0 0 0 .6 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;

const CSS = `
.fm-root { --fm-night: color-mix(in srgb, var(--tea-bg) 58%, black); --fm-gold: rgb(var(--tea-gold-rgb)); }
.fm-zi-font { font-family: 'Ma Shan Zheng', cursive; line-height: 1; }
.fm-grain { position: absolute; inset: 0; pointer-events: none; background-image: ${GRAIN}; opacity: .075; }
.fm-rule { display: block; height: 1px; background: var(--tea-keyline); }

/* Lines that rise in once, when their block comes into view. */
.fm-rise > * { opacity: 0; transform: translateY(.45em); transition: opacity 1.1s ease, transform 1.3s cubic-bezier(.2,.7,.2,1); }
.fm-rise.fm-in > * { opacity: 1; transform: none; }
.fm-rise.fm-in > *:nth-child(2) { transition-delay: .22s; }
.fm-rise.fm-in > *:nth-child(3) { transition-delay: .44s; }
.fm-rise.fm-in > *:nth-child(4) { transition-delay: .66s; }

/* ── One Sound ── */
.fm-stage { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: hidden; }
.fm-stage-still { position: relative; height: 100vh; height: 100svh; overflow: hidden; }
.fm-stage-light { position: absolute; inset: 0; pointer-events: none;
  background:
    radial-gradient(60% 55% at 72% 52%, rgb(var(--tea-gold-rgb) / .13), transparent 70%),
    radial-gradient(120% 90% at 60% 50%, transparent 45%, var(--fm-night) 100%); }
.fm-slot { position: absolute; width: 1em; height: 1em; font-size: min(122vw, 60svh); right: -27vw; top: 46%; transform: translateY(-50%); }
.fm-zi { position: absolute; inset: 0; opacity: 0; filter: blur(26px); transform: scale(1.06) translateY(-2%);
  transition: opacity .9s ease, filter .9s ease, transform 1.3s ease; }
.fm-zi[data-on='true'] { opacity: 1; filter: none; transform: none; transition: none;
  -webkit-mask-image: linear-gradient(108deg, #000 0 36%, transparent 56%); mask-image: linear-gradient(108deg, #000 0 36%, transparent 56%);
  -webkit-mask-size: 290% 100%; mask-size: 290% 100%; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
  animation: fm-wipe 1.25s cubic-bezier(.45,.05,.2,1) both; }
@keyframes fm-wipe { from { -webkit-mask-position: 100% 0; mask-position: 100% 0; } to { -webkit-mask-position: 0 0; mask-position: 0 0; } }
.fm-ink { display: block; filter: url(#fm-dry);
  background: linear-gradient(165deg, rgb(var(--tea-gold-lt-rgb)) 8%, rgb(var(--tea-gold-rgb)) 48%, color-mix(in srgb, rgb(var(--tea-gold-rgb)) 52%, var(--fm-night)) 96%);
  -webkit-background-clip: text; background-clip: text; color: transparent; }
.fm-ghost { position: absolute; width: 1em; height: 1em; font-size: min(122vw, 60svh); color: var(--fm-gold); opacity: .05; }
.fm-word { grid-area: 1 / 1; opacity: 0; transform: translateY(14px); transition: opacity .5s ease, transform .9s cubic-bezier(.2,.7,.2,1); }
.fm-word[data-on='true'] { opacity: 1; transform: none; transition-delay: .35s; }
.fm-tick { display: block; height: 1px; width: 14px; background: var(--fm-gold); opacity: .35; transition: width .7s ease, opacity .7s ease; }
.fm-tick[data-on='true'] { width: 34px; opacity: 1; }
@media (min-width: 1024px) {
  .fm-slot, .fm-ghost { font-size: min(58vw, 104vh); }
  .fm-slot { right: -8vw; top: 57%; }
  .fm-stage-light { background:
    radial-gradient(42% 60% at 74% 55%, rgb(var(--tea-gold-rgb) / .12), transparent 70%),
    radial-gradient(110% 100% at 62% 50%, transparent 48%, var(--fm-night) 100%); }
}

/* ── Steam and Gold ── */
.fm-steam { position: sticky; top: 0; height: 100vh; height: 100lvh; margin-bottom: -100vh; margin-bottom: -100lvh; overflow: hidden; pointer-events: none; }
.fm-steam i { position: absolute; display: block; will-change: transform; }
.fm-steam i:nth-child(1) { left: 8%; bottom: -38%; width: 84%; height: 110%;
  background: radial-gradient(closest-side, rgb(var(--tea-gold-rgb) / .32), rgb(var(--tea-gold-rgb) / .13) 45%, rgb(var(--tea-gold-rgb) / .03) 80%, transparent);
  animation: fm-steam-a 26s ease-in-out infinite alternate; }
.fm-steam i:nth-child(2) { left: 34%; bottom: 4%; width: 60%; height: 86%;
  background: radial-gradient(closest-side, rgb(var(--tea-gold-lt-rgb) / .18), rgb(var(--tea-gold-lt-rgb) / .06) 55%, transparent);
  animation: fm-steam-b 34s ease-in-out infinite alternate; }
.fm-steam i:nth-child(3) { left: -18%; bottom: 30%; width: 70%; height: 70%;
  background: radial-gradient(closest-side, rgb(var(--tea-gold-rgb) / .15), rgb(var(--tea-gold-rgb) / .05) 55%, transparent);
  animation: fm-steam-b 41s ease-in-out infinite alternate-reverse; }
@keyframes fm-steam-a { from { transform: translate3d(-6%, 8%, 0) scale(.92, 1); } to { transform: translate3d(7%, -16%, 0) scale(1.1, 1.22); } }
@keyframes fm-steam-b { from { transform: translate3d(8%, 12%, 0) scale(1); } to { transform: translate3d(-12%, -22%, 0) scale(1.25, 1.4); } }
.fm-veil { position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(to bottom, var(--fm-night) 0, transparent 22%, transparent 70%, var(--fm-night) 100%); }
.fm-out { position: absolute; display: block; width: 1em; height: 1em; overflow: visible; --d: 0; --f: 0;
  background: radial-gradient(closest-side, rgb(var(--tea-gold-lt-rgb) / calc(var(--f) * .17)), rgb(var(--tea-gold-rgb) / calc(var(--f) * .06)) 55%, transparent 88%); }
.fm-out text { font-family: 'Ma Shan Zheng', cursive; font-size: 1em; }
.fm-out .fm-line { fill: none; stroke: rgb(var(--tea-gold-lt-rgb)); stroke-width: 1.15px;
  stroke-dasharray: 5.2em; stroke-dashoffset: calc(5.2em * (1 - var(--d))); }
.fm-out .fm-fill { fill: url(#fm-foil); opacity: calc(var(--f) * .4); stroke: none; }
.fm-plate { position: relative; height: 98vw; }
.fm-plate .fm-out { font-size: 118vw; top: -12vw; }
.fm-note::before { content: ''; position: absolute; inset: -34% -30%; z-index: -1; pointer-events: none;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--fm-night) 62%, transparent) 30%, transparent); }
.fm-plate:nth-child(odd) .fm-out { left: -36vw; }
.fm-plate:nth-child(even) .fm-out { right: -34vw; }
.fm-plate .fm-note { position: absolute; bottom: 8vw; width: 52vw; z-index: 1; }
.fm-plate:nth-child(odd) .fm-note { right: 0; }
.fm-plate:nth-child(even) .fm-note { left: 0; }
.fm-motto { container-type: inline-size; }
.fm-motto p { font-size: clamp(38px, 12.4cqw, 132px); line-height: 1.04; }
.fm-motto-stack p { font-size: clamp(48px, 17.5cqw, 132px); line-height: .96; }
.fm-motto-stack p + p { margin-top: .2em; }
.fm-motto-stack p span { display: block; padding-left: 1.15em; }
@media (min-width: 1024px) {
  .fm-spread { position: relative; height: min(92vw, 164vh); }
  .fm-plate { position: static; height: auto; }
  .fm-plate .fm-out { font-size: min(47vw, 84vh); }
  .fm-plate:nth-child(1) .fm-out { left: -7%; right: auto; top: -2%; }
  .fm-plate:nth-child(2) .fm-out { left: 27%; right: auto; top: 15%; }
  .fm-plate:nth-child(3) .fm-out { left: 62%; right: auto; top: 33%; }
  .fm-plate .fm-note { width: 250px; bottom: auto; }
  .fm-note::before { display: none; }
  .fm-plate:nth-child(1) .fm-note { left: 0; right: auto; top: 47%; }
  .fm-plate:nth-child(2) .fm-note { left: 33%; right: auto; top: 66%; }
  .fm-plate:nth-child(3) .fm-note { left: 66%; right: auto; top: 85%; }
  .fm-motto p, .fm-motto-stack p { font-size: clamp(56px, 8.4cqw, 132px); line-height: 1.04; }
  .fm-motto-stack p + p { margin-top: 0; }
  .fm-motto-stack p span { display: inline; padding-left: 0; }
  .fm-motto p:nth-child(2) { padding-left: 6cqw; }
  .fm-motto p:nth-child(3) { padding-left: 12cqw; }
}

@media (prefers-reduced-motion: reduce) {
  .fm-rise > * { opacity: 1; transform: none; transition: none; }
  .fm-zi, .fm-zi[data-on='true'], .fm-word, .fm-tick { transition: none; animation: none; -webkit-mask-image: none; mask-image: none; }
  .fm-steam i { animation: none; }
  .fm-out { --d: 1 !important; --f: .55 !important; }
}
`;

/** Runs `fn` once per frame while the page scrolls or resizes (whatever element does the scrolling). */
function useOnScroll(fn: () => void) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    let raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; latest.current(); });
    };
    on();
    window.addEventListener('scroll', on, { capture: true, passive: true });
    window.addEventListener('resize', on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', on, { capture: true });
      window.removeEventListener('resize', on);
    };
  }, []);
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Adds `fm-in` to a block the first time it is seen. */
const Rise: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`fm-rise ${seen ? 'fm-in' : ''} ${className}`}>{children}</div>;
};

const Dictionary: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={className}>
    <p className={`${BODY} italic tracking-[0.05em] text-tea-text-sec`}>
      <span className="not-italic font-semibold text-tea-text">tea</span> · leaf and water
    </p>
    <p className={`${BODY} italic tracking-[0.05em] text-tea-text-sec`}>
      <span className="not-italic font-semibold text-tea-text">jiā</span> · one sound, three pillars…
    </p>
  </div>
);

const LINK = 'py-2 hover:text-tea-text transition-colors focus-visible:text-tea-gold';

/** The exhale after the piece: the invitation on the left, the six links on the right. */
const QuietEnding: React.FC = () => (
  <div className={`${EDGE} relative pt-20 lg:pt-28 pb-nav-gap-lg`}>
    <span aria-hidden className="fm-rule w-full" />
    <div className="grid grid-cols-1 gap-y-14 pt-12 lg:grid-cols-12 lg:gap-x-10 lg:pt-16 lg:pb-10">
      <div className="lg:col-span-5">
        <p className={`${META} text-tea-text-sec`}>stay connected</p>
        <p className={`${DISPLAY} italic mt-2 leading-[1.1] text-tea-text`} style={{ fontSize: 'clamp(28px, 2.6vw, 38px)' }}>it&apos;s nothing without you</p>
        <form onSubmit={e => e.preventDefault()} className="relative mt-8 max-w-[380px]">
          <input
            type="email"
            placeholder="your email"
            aria-label="Email address"
            className="font-display w-full bg-transparent text-base tracking-[0.04em] text-tea-text outline-none pb-2.5 pr-12 placeholder:italic placeholder:text-tea-text-dim border-0 border-b border-tea-border rounded-none focus:border-tea-gold"
          />
          <button type="submit" aria-label="Subscribe" className="tap-target absolute right-0 bottom-1 font-display italic text-ui-12 text-tea-text-sec hover:text-tea-gold transition-colors bg-transparent border-0 cursor-pointer">
            join
          </button>
        </form>
      </div>
      <nav aria-label="More from Teajia" className={`${META} text-tea-text-sec grid grid-cols-2 content-end gap-x-6 gap-y-1 lg:col-span-5 lg:col-start-8 lg:grid-cols-3`}>
        <Link to="/events" className={LINK}>tables</Link>
        <Link to="/people" className={LINK}>people</Link>
        <Link to="/tea-houses" className={LINK}>tea spaces</Link>
        <Link to="/about" className={LINK}>about</Link>
        <a href={INSTAGRAM_URL} className={LINK}>instagram</a>
        <a href="mailto:hello@teajia.com" className={LINK}>contact</a>
      </nav>
    </div>
  </div>
);

/* ── Look 1: One Sound ──────────────────────────────────────────────────
   One sound, three meanings: the screen holds one monumental character in
   one fixed place. The character changes as you scroll; "jiā" never moves. */
const OneSoundStage: React.FC<{ active: number; still?: boolean }> = ({ active, still = false }) => (
  <div className={still ? 'fm-stage-still' : 'fm-stage'}>
    <div aria-hidden className="fm-stage-light" />

    {/* The other two, felt behind. */}
    <span aria-hidden lang="zh" className="fm-ghost fm-zi-font hidden lg:block" style={{ left: '30vw', top: '-34%' }}>{FACETS[(active + 4) % 3]?.zi ?? FACETS[1].zi}</span>
    <span aria-hidden lang="zh" className="fm-ghost fm-zi-font" style={{ left: '-34vw', bottom: '-22%' }}>{FACETS[(active + 5) % 3]?.zi ?? FACETS[2].zi}</span>

    <div aria-hidden className="fm-slot fm-zi-font">
      {FACETS.map((c, i) => (
        <span key={c.zi} lang="zh" className="fm-zi" data-on={i === active}>
          <span className="fm-ink">{c.zi}</span>
        </span>
      ))}
    </div>
    {/* Phone: the dictionary entry stays put above the character. */}
    <div className="absolute left-6 right-6 top-7 sm:left-10 lg:hidden">
      <Dictionary />
      <p className={`${META} mt-3 max-w-[30ch] text-tea-text-sec`}>{JIA_LINE}</p>
    </div>

    {/* Desktop: the house, fixed in the left half. */}
    <div className={`${EDGE} absolute inset-y-0 left-0 hidden w-[46%] flex-col justify-center lg:flex`}>
      <LogoText size="panel" color="var(--tea-text)" className="h-16 w-auto self-start" />
      <p className={`${BODY} mt-8 max-w-[34ch] text-tea-text-sec`}>{HOME_LINE}</p>
      <span aria-hidden className="fm-rule mt-9 w-14" />
      <Dictionary className="mt-9" />
      <p className={`${META} mt-4 max-w-[36ch] text-tea-text-sec`}>{JIA_LINE}</p>
    </div>

    {/* Which of the three. */}
    <div aria-hidden className="absolute left-0 top-1/2 flex -translate-y-1/2 flex-col gap-3 lg:left-[var(--teajia-sidebar-w)]">
      {FACETS.map((c, i) => <span key={c.zi} className="fm-tick" data-on={i === active} />)}
    </div>

    {/* The sound stays; its meaning changes. */}
    <div className="absolute bottom-[calc(108px+env(safe-area-inset-bottom,0px))] left-6 right-6 sm:left-10 lg:bottom-[9vh] lg:left-[44%] lg:right-16">
      <span aria-hidden className="fm-rule w-14" />
      <p className={`${DISPLAY} mt-4 italic leading-none text-tea-gold-lt`} style={{ fontSize: 'clamp(22px, 2vw, 28px)' }}>jiā</p>
      <div className="mt-1 grid">
        {FACETS.map((c, i) => (
          <div key={c.zi} className="fm-word" data-on={i === active} aria-hidden={i !== active && !still}>
            <h3 className={`${DISPLAY} leading-[1.02] text-tea-text`} style={{ fontSize: 'clamp(52px, 6.6vw, 104px)' }}>{c.title}</h3>
            <p className={`${BODY} mt-3 max-w-[30ch] text-tea-text-sec lg:max-w-[25ch]`}>{c.text}</p>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const LookOneSound: React.FC = () => {
  const reduced = useReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(-1);
  useOnScroll(() => {
    const el = track.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    if (r.top > vh * 0.55) { setActive(-1); return; }
    const p = Math.min(0.999, Math.max(0, -r.top / Math.max(1, r.height - vh)));
    setActive(Math.floor(p * FACETS.length));
  });
  return (
    <div className="relative" style={{ background: 'var(--fm-night)' }}>
      {/* Phone opens quietly; on desktop the same words hold the left half of the stage. */}
      <div className={`${EDGE} relative pb-24 pt-24 lg:hidden`}>
        <LogoText size="panel" color="var(--tea-text)" className="relative h-[84px] w-auto" />
        <p className={`${BODY} relative mt-8 max-w-[30ch] text-tea-text-sec`}>{HOME_LINE}</p>
        <span aria-hidden className="fm-rule relative mt-10 w-14" />
      </div>

      {reduced ? (
        FACETS.map((c, i) => <OneSoundStage key={c.zi} active={i} still />)
      ) : (
        <div ref={track} style={{ height: '380vh' }}>
          <OneSoundStage active={active} />
        </div>
      )}

      <div className={`${EDGE} relative flex min-h-[92svh] flex-col justify-center py-24`}>
        <Rise className={`fm-motto ${DISPLAY} relative italic text-tea-text`}>
          {FACETS.map(c => <p key={c.last}>{c.lead} {c.last}</p>)}
        </Rise>
      </div>
      <QuietEnding />
      <div aria-hidden className="fm-grain z-20" />
    </div>
  );
};

/* ── Look 4: Steam and Gold ─────────────────────────────────────────────
   A near-black field with warm light rising through it. The three
   characters are drawn across it in hairline gold, each one filling as
   its words pass, and the motto closes as the largest type on the page. */
const LookSteamAndGold: React.FC = () => {
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  // Each outline draws toward where the scroll has it (never faster than a
  // full draw in about two seconds) and fills while it holds the middle of the window.
  useEffect(() => {
    const host = root.current;
    if (!host || reduced) return;
    const els = Array.from(host.querySelectorAll<SVGSVGElement>('.fm-out'));
    const cur = els.map(() => ({ d: 0, f: 0, sd: '', sf: '' }));
    const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
    const ease = (v: number) => v * v * (3 - 2 * v);
    let raf = 0;
    let last = performance.now();
    let seen = false;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const vh = window.innerHeight;
      els.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const wantD = clamp((vh * 0.98 - r.top) / (vh * 0.8));
        const wantF = clamp(1.08 - Math.abs(r.top + r.height / 2 - vh / 2) / (vh * 0.3));
        const c = cur[i];
        c.d += clamp(wantD - c.d, -dt * 0.5, dt * 0.5);
        c.f += (wantF - c.f) * Math.min(1, dt * 2.6);
        // Write only what changed, so a still page repaints nothing.
        const d = ease(c.d).toFixed(3);
        const f = ease(c.f).toFixed(3);
        if (d !== c.sd) { c.sd = d; el.style.setProperty('--d', d); }
        if (f !== c.sf) { c.sf = f; el.style.setProperty('--f', f); }
      });
      if (seen) raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (seen) { last = performance.now(); raf = requestAnimationFrame(tick); }
    });
    io.observe(host);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [reduced]);
  return (
    <div ref={root} className="relative" style={{ background: 'var(--fm-night)', overflow: 'clip' }}>
      <div aria-hidden className="fm-steam"><i /><i /><i /></div>
      <div aria-hidden className="fm-veil" />

      <div className={`${EDGE} relative pt-24 lg:pt-28`}>
        <div className="fm-spread">
          {/* The house: mark at the top left, what it is in a narrow column. */}
          <div className="relative z-10 lg:flex lg:items-start lg:justify-between">
            <LogoText size="panel" color="var(--tea-text)" className="h-[72px] w-auto lg:h-[112px]" />
            <div className="mt-8 max-w-[30ch] lg:mt-3 lg:max-w-[300px]">
              <p className={`${BODY} text-tea-text-sec`}>{HOME_LINE}</p>
              <Dictionary className="mt-6" />
              <p className={`${META} mt-3 text-tea-text-sec`}>{JIA_LINE}</p>
            </div>
          </div>

          <div className="mt-24 lg:mt-0">
            {FACETS.map(c => (
              <div key={c.zi} className="fm-plate">
                <svg aria-hidden className="fm-out">
                  <text className="fm-fill" x="0" y=".86em">{c.zi}</text>
                  <text className="fm-line" x="0" y=".86em">{c.zi}</text>
                </svg>
                <div className="fm-note">
                  <span aria-hidden className="fm-rule w-10" />
                  <p className={`${DISPLAY} mt-3 italic leading-none text-tea-gold-lt`} style={{ fontSize: '22px' }}>
                    <span lang="zh" className="sr-only">{c.zi}</span>jiā
                  </p>
                  <h3 className={`${DISPLAY} mt-1 leading-[1.05] text-tea-text`} style={{ fontSize: 'clamp(36px, 3.6vw, 54px)' }}>{c.title}</h3>
                  <p className={`${META} mt-2 text-tea-text-sec`}>{c.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <Rise className={`fm-motto fm-motto-stack ${DISPLAY} relative mt-28 italic text-tea-text lg:mt-10`}>
          {FACETS.map(c => <p key={c.last}>{c.lead} <span className="text-tea-gold-lt">{c.last}</span></p>)}
        </Rise>
      </div>
      <QuietEnding />
      <div aria-hidden className="fm-grain z-20" />
    </div>
  );
};

const FooterMeaningPreview: React.FC = () => {
  const [params] = useSearchParams();
  const look = params.get('look') ?? '1';
  return (
    // The app's page padding is undone so the section runs edge to edge, as it does on the home page.
    <div className="fm-root min-h-screen bg-tea-bg lining-nums -mx-4 md:-mx-6 lg:-mr-10 lg:ml-[calc(-1*var(--teajia-sidebar-w)-2.5rem)]">
      <style>{CSS}</style>
      {/* Dry-brush tooth for the filled characters, and the foil the outlines fill with. */}
      <svg aria-hidden width="0" height="0" className="absolute">
        <defs>
          <filter id="fm-dry" x="-4%" y="-4%" width="108%" height="108%">
            <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="3" seed="4" result="rough" />
            <feDisplacementMap in="SourceGraphic" in2="rough" scale="6" result="edge" />
            <feTurbulence type="fractalNoise" baseFrequency="0.0025 0.6" numOctaves="2" seed="11" result="streak" />
            <feColorMatrix in="streak" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -18 0 0 0 13.9" result="tooth" />
            <feComposite in="edge" in2="tooth" operator="in" />
          </filter>
          <linearGradient id="fm-foil" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="rgb(var(--tea-gold-lt-rgb))" />
            <stop offset="1" stopColor="rgb(var(--tea-gold-rgb))" stopOpacity="0.3" />
          </linearGradient>
        </defs>
      </svg>
      <section aria-label="The house" data-look={look}>
        {look === '4' ? <LookSteamAndGold /> : <LookOneSound />}
      </section>
    </div>
  );
};

export default FooterMeaningPreview;
