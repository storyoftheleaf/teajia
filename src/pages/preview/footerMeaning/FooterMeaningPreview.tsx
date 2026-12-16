// Dev-only build of the home page's closing section ("The house"), round 6: the photographic Hanging Scroll
// in three options, chosen with ?opt=1|2|3 at /preview/footer-meaning.
//   1  Gallery label: each meaning hangs on the wall beside its own character; the ending is a wall label.
//   2  Written on the scroll: a wider sheet, the meanings and the motto in ink on the paper.
//   3  Spread: the scroll in the middle of a strict grid, the house on its left, the meanings on its right.
// Desktop: the scroll is drawn slowly up past the window, each meaning level with its character, and it stays on
// the wall through the ending. Phone: one sheet for each character, each sliding up over the one before.
// The sheets, brocade and rollers are photographs in /public/home/scroll; the ink is the photograph's own, laid
// back over an unlit copy in stroke order. Mounted from App.tsx inside the import.meta.env.DEV block only.
// Throwaway: the chosen build moves into HomeV2Page and this folder is deleted.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogoText } from '../../../components/Logos/LogoText';
import { INSTAGRAM_URL } from '../../../lib/siteMeta';

const DISPLAY = 'font-display font-normal';

/** Adrian's words (2026-09-22), unchanged. */
const FACETS = [
  { zi: '佳', title: 'Excellence', text: 'The commitment to doing everything we do, well.' },
  { zi: '家', title: 'Home', text: 'The place we live physically and inside of ourselves. Devoted to authenticity.' },
  { zi: '嘉', title: 'Celebration', text: 'The act of sharing, giving and receiving, in reverence.' },
];
const HOME_LINE = 'Teajia is a home for tea. A place to source, study, and share with those who gather around the leaf.';
const JIA_LINE = 'The jiā in Teajia brings together three Chinese characters, each pronounced jiā.';
const MOTTO = ['Honor the past.', 'Live in the present.', 'Create for the future.'];

type Layout = 'desk' | 'phone';
type Opt = 1 | 2 | 3;

/* ── The photographs ──────────────────────────────────────────────────── */
const DIR = '/home/scroll';
// A sheet: its size in the photograph's pixels and each character's box on it (left, top, right, bottom).
type Sheet = { w: number; h: number; boxes: number[][] };
/** The narrow scroll: the paper just wider than the brushwork. */
const NARROW: Sheet = { w: 812, h: 2110, boxes: [[118, 200, 670, 632], [173, 775, 693, 1235], [140, 1367, 638, 1845]] };
/** The wide scroll: characters down the right, bare paper on the left and at the foot for the words. */
const WIDE: Sheet = { w: 1640, h: 2400, boxes: [[855, 230, 1407, 662], [910, 832, 1430, 1292], [877, 1462, 1375, 1940]] };
/** The phone's sheets, one photograph for each character (720 wide); each box is on its own sheet. */
const LEAF_W = 720;
const LEAF_BOX = [[84, 230, 636, 662], [100, 230, 620, 690], [111, 230, 609, 708]];
// How much of each leaf shows, as height over width, for each option.
const LEAF_RATIO: Record<Opt, number> = { 1: 1.3, 2: 1.62, 3: 2.0833 };
const midX = (s: Sheet) => s.boxes.map(b => ((b[0] + b[2]) / 2 / s.w) * 100);
const midY = (s: Sheet) => s.boxes.map(b => ((b[1] + b[3]) / 2 / s.h) * 100);
const WALL_GRAIN = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 .95  0 0 0 0 .85  0 0 0 .6 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>")}")`;

const CSS = `
/* Local to this preview: the wall the photographs were taken against, the lamp, and the brown of ink on paper. */
.fm-root { --fm-night: rgb(20 14 9); --fm-lamp: 255 206 150; --fm-brown: 46 31 18; --fm-rust: 128 74 32;
  --fm-spot-x: 50%; --fm-spot-y: 16%; --fm-spot-a: 0; --fm-pos: 0; --fm-out: 0; --fm-dim: .56; }
/* The sheet is --fm-w wide; the rollers' sizes follow from the photographs. */
.fm-desk, .fm-ph { --fm-top: calc(var(--fm-w) * .3213); --fm-bot: calc(var(--fm-w) * .248); }
.fm-wall { position: relative; background: var(--fm-night); }
.fm-grain { position: absolute; inset: 0; z-index: 20; pointer-events: none; background-image: ${WALL_GRAIN}; opacity: .05; }

/* ── Type: one 28px line on desktop, 26px on the phone; everything sits on it or on its half ── */
.fm-desk { --fm-l: 28px; }
.fm-ph { --fm-l: 26px; }
.fm-body { font-family: var(--font-body); font-size: 16px; line-height: var(--fm-l); text-wrap: pretty; }
.fm-meta { font-family: var(--font-sans); font-size: 12px; line-height: var(--fm-l); letter-spacing: .04em; }
.fm-say { font-family: var(--font-display); font-style: italic; font-weight: 400; }

/* The house: the mark, what it is, the entry for its two halves, and the line that opens the scroll. */
.fm-house { color: var(--tea-text-sec); }
.fm-house .fm-logo { display: block; height: calc(var(--fm-l) * 2); width: auto; }
.fm-house .fm-what { margin-top: var(--fm-l); }
.fm-house .fm-entry { margin-top: var(--fm-l); font-family: var(--font-display); font-size: 23px; line-height: var(--fm-l); color: var(--tea-text);
  display: grid; grid-template-columns: max-content max-content 1fr; column-gap: .42em; }
.fm-house .fm-entry dt { grid-column: 1; }
.fm-house .fm-entry dd { display: contents; }
.fm-house .fm-entry .fm-dot { color: var(--tea-text-dim); }
.fm-house .fm-entry i { color: var(--tea-text-sec); }
.fm-house .fm-entry .fm-gold { color: var(--tea-gold-lt); }
.fm-house .fm-entry .fm-gold ~ dd i { color: var(--tea-text); }
.fm-house .fm-three { margin-top: calc(var(--fm-l) * .5); color: var(--tea-text-sec); }

/* The closing line: one sentence after another. */
.fm-motto { font-family: var(--font-display); font-style: italic; font-weight: 400; color: var(--tea-text); }
.fm-motto > span { display: block; opacity: 0; transform: translateY(.4em); transition: opacity 1.2s ease, transform 1.4s cubic-bezier(.2,.7,.2,1); }
.fm-motto > span:nth-child(2) { transition-delay: .45s; }
.fm-motto > span:nth-child(3) { transition-delay: .9s; }
[data-done='true'] .fm-motto > span, .fm-in.fm-motto > span { opacity: 1; transform: none; }

/* ── The hanging scroll: three photographs joined at the brocade seams ── */
.fm-scroll { position: relative; width: var(--fm-w); height: var(--fm-h); }
.fm-scroll img, .fm-leaf img, .fm-caplayer img { display: block; max-width: none; user-select: none; }
.fm-cap { position: absolute; pointer-events: none; }
.fm-cap-top { bottom: calc(100% - 1px); left: calc(var(--fm-w) * -.1939); width: calc(var(--fm-w) * 1.3908); filter: brightness(.96); }
.fm-cap-bot { top: calc(100% - 1px); left: calc(var(--fm-w) * -.131); width: calc(var(--fm-w) * 1.263); filter: brightness(.9); }
/* Lamp light on the wall above the scroll. */
.fm-halo { position: absolute; left: -110%; right: -110%; top: calc(var(--fm-top) * -3.6); height: calc(var(--fm-w) * 2.9); pointer-events: none;
  background: radial-gradient(50% 50% at 50% 50%, rgb(var(--fm-lamp) / .2), rgb(var(--fm-lamp) / .07) 55%, transparent 100%); }
.fm-sheet { position: absolute; inset: 0; overflow: hidden; background: rgb(203 180 142);
  box-shadow: 0 calc(var(--fm-w) * .07) calc(var(--fm-w) * .16) rgb(0 0 0 / .7), calc(var(--fm-w) * -.03) calc(var(--fm-w) * .04) calc(var(--fm-w) * .09) rgb(0 0 0 / .5), 0 0 2px rgb(0 0 0 / .8); }
.fm-sheet > img { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
/* The room is dim; the lamp opens on the character being written and moves on with the brush. */
.fm-dim, .fm-fall, .fm-pool { position: absolute; inset: 0; pointer-events: none; }
.fm-dim { background: rgb(126 100 72); mix-blend-mode: multiply;
  -webkit-mask-image: radial-gradient(var(--fm-spot-size) at var(--fm-spot-x) var(--fm-spot-y), rgb(0 0 0 / calc(var(--fm-dim) - var(--fm-dim) * var(--fm-spot-a))) 8%, rgb(0 0 0 / var(--fm-dim)) 100%);
  mask-image: radial-gradient(var(--fm-spot-size) at var(--fm-spot-x) var(--fm-spot-y), rgb(0 0 0 / calc(var(--fm-dim) - var(--fm-dim) * var(--fm-spot-a))) 8%, rgb(0 0 0 / var(--fm-dim)) 100%); }
.fm-fall { background: linear-gradient(to bottom, rgb(255 236 200 / .16), transparent 14%, transparent 60%, rgb(40 24 10 / .3)), linear-gradient(to right, rgb(40 24 10 / .16), transparent 12%, transparent 88%, rgb(40 24 10 / .16)); mix-blend-mode: hard-light; }
.fm-pool { mix-blend-mode: soft-light; opacity: var(--fm-spot-a);
  background: radial-gradient(var(--fm-pool-size) at var(--fm-spot-x) var(--fm-spot-y), rgb(var(--fm-lamp) / .5), transparent 100%); }

/* A character: live text for readers; the photograph's ink arrives on a canvas. */
.fm-zi { position: absolute; display: block; }
.fm-zi canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.fm-zi .fm-glow { mix-blend-mode: screen; filter: blur(calc(var(--fm-w) * .012)); }

/* Words in ink on the paper. */
.fm-ink { position: absolute; color: rgb(var(--fm-brown)); mix-blend-mode: multiply; }
.fm-ink h3 { font-family: var(--font-display); font-weight: 400; line-height: 1; letter-spacing: .005em; }
.fm-ink .fm-say { color: rgb(var(--fm-rust)); margin-left: .45em; font-size: .5em; letter-spacing: .01em; }
.fm-ink p { font-family: var(--font-body); color: rgb(var(--fm-brown) / .92); text-wrap: pretty; }
.fm-ink.fm-motto { color: rgb(var(--fm-brown)); }

.fm-track { position: relative; }
.fm-stage { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: clip; }

/* ══ Desktop ══ the house stays upper left; the scroll is drawn slowly up past the window and every meaning rides
   with it, level with its own character. --fm-x is the scroll's left edge, --fm-tail the wall kept under its roller. */
.fm-desk { --fm-L: calc(var(--teajia-sidebar-w, 0px) + 4rem); --fm-h: calc(var(--fm-w) * var(--fm-ratio));
  --fm-y0: calc(5vh + var(--fm-top)); --fm-y1: calc(100vh - var(--fm-tail) - var(--fm-bot) - var(--fm-h));
  --fm-spot-size: 110% 27%; --fm-pool-size: 80% 17%; }
.fm-desk .fm-track { height: 440vh; }
.fm-desk .fm-scroll { position: absolute; top: 0; left: var(--fm-x); will-change: transform;
  transform: translate3d(0, calc(var(--fm-y0) + (var(--fm-y1) - var(--fm-y0)) * var(--fm-pos)), 0); }
.fm-desk .fm-house { position: absolute; left: var(--fm-L); top: calc(var(--fm-l) * 2); width: var(--fm-house-w); opacity: calc(1 - var(--fm-out)); }
.fm-desk .fm-rail { position: absolute; top: 0; bottom: 0; width: var(--fm-col); }
.fm-desk .fm-mean { position: absolute; left: 0; right: 0; transform: translateY(-50%); }
.fm-desk .fm-mean-in { display: grid; column-gap: 14px; align-items: baseline;
  opacity: 0; transform: translateY(18px); transition: opacity 1s ease, transform 1.3s cubic-bezier(.2,.7,.2,1); }
.fm-desk .fm-mean[data-on='true'] .fm-mean-in { opacity: 1; transform: none; }
.fm-rail .fm-mean[data-on='true'][data-now='false'] .fm-mean-in { opacity: .5; }
.fm-rail .fm-mean h3 { display: contents; }
.fm-rail .fm-mean .fm-title { font-family: var(--font-display); font-size: clamp(36px, 3.2vw, 46px); line-height: calc(var(--fm-l) * 2); letter-spacing: .005em;
  color: var(--tea-text-sec); transition: color 1s ease; }
.fm-rail .fm-mean .fm-say { font-size: 20px; line-height: calc(var(--fm-l) * 2); color: var(--tea-text-sec); transition: color 1s ease; }
.fm-rail .fm-mean p { color: var(--tea-text-sec); transition: color 1s ease; text-wrap: balance; }
.fm-rail .fm-mean[data-now='true'] .fm-title, .fm-rail .fm-mean[data-now='true'] p { color: var(--tea-text); }
.fm-rail .fm-mean[data-now='true'] .fm-say { color: var(--tea-gold-lt); }
/* The motto under the bottom roller, centred on the scroll. */
.fm-desk .fm-under { position: absolute; top: calc(100% + var(--fm-bot) + var(--fm-l)); left: -30%; right: -30%; text-align: center;
  font-size: 27px; line-height: calc(var(--fm-l) * 1.5); }
/* The ending is on the same wall, starting level with the foot of the scroll. */
.fm-desk .fm-end { position: relative; z-index: 5; margin-top: calc(var(--fm-l) - var(--fm-tail)); padding-bottom: calc(var(--fm-l) * 2.5); }

/* 1 · Gallery label: the scroll right of centre, the meanings on the wall against its left edge. */
.fm-o1.fm-desk { --fm-w: min(33vw, 54vh, 560px); --fm-ratio: 2.5985; --fm-x: calc(100% - clamp(72px, 8vw, 200px) - var(--fm-w));
  --fm-tail: calc(var(--fm-l) * 7.5); --fm-house-w: min(21vw, 300px); --fm-col: min(21vw, 300px); }
.fm-o1.fm-desk .fm-rail { right: calc(100% + clamp(36px, 3.6vw, 60px)); }
.fm-o1.fm-desk .fm-mean-in { grid-template-columns: 1fr auto; text-align: right; }
.fm-o1.fm-desk .fm-title { grid-column: 1; grid-row: 1; }
.fm-o1.fm-desk .fm-say { grid-column: 2; grid-row: 1; }
.fm-o1.fm-desk .fm-rail .fm-mean p { grid-column: 1; margin-left: auto; max-width: 15.5em; }
.fm-o1.fm-desk .fm-end { padding-left: var(--fm-L); margin-top: calc(var(--fm-l) - var(--fm-tail) - var(--fm-bot)); }
.fm-o1 .fm-plaque { width: min(29vw, 400px); border: 1px solid var(--tea-border); padding: calc(var(--fm-l) * 1) calc(var(--fm-l) * 1.25) calc(var(--fm-l) * .75); }

/* 2 · Written on the scroll: the wide sheet, the meanings in ink on its left-hand paper, the motto at its foot. */
.fm-o2.fm-desk { --fm-w: min(50vw, 84vh, 780px); --fm-ratio: 1.4634; --fm-x: calc(100% - clamp(40px, 5vw, 96px) - var(--fm-w));
  --fm-tail: calc(var(--fm-l) * 2); --fm-house-w: min(21vw, 300px); --fm-spot-size: 62% 26%; --fm-pool-size: 46% 17%; }
.fm-o2.fm-desk .fm-halo { left: -45%; right: -45%; top: calc(var(--fm-top) * -1.9); height: calc(var(--fm-w) * 1.5); }
.fm-o2.fm-desk .fm-ink.fm-mean { left: 11.4%; right: auto; width: 38%; }
.fm-o2.fm-desk .fm-ink .fm-mean-in { display: block; }
.fm-o2.fm-desk .fm-ink h3 { display: block; font-size: calc(var(--fm-w) * .0585); }
.fm-o2.fm-desk .fm-ink p { font-size: calc(var(--fm-w) * .0232); line-height: 1.6; margin-top: calc(var(--fm-w) * .02); max-width: 16.5em; color: rgb(var(--fm-brown) / .92); }
.fm-o2.fm-desk .fm-ink.fm-motto { left: 11.4%; top: 85.2%; font-size: calc(var(--fm-w) * .0375); line-height: 1.32; }
.fm-o2.fm-desk .fm-end { margin-top: calc(var(--fm-l) * -13.5); height: calc(var(--fm-l) * 13.5); padding-left: var(--fm-L); display: flex; align-items: flex-end; }
.fm-o2.fm-desk .fm-end-in { width: var(--fm-house-w); }
/* A short window has no room under the house: the ending follows the scroll instead and the house lets go. */
@media (max-height: 859px) { .fm-o2.fm-desk .fm-end { margin-top: calc(var(--fm-l) * 1.5); height: auto; display: block; } }

/* 3 · Spread: the scroll in the middle of the page, the house in the left column, the meanings in the right. */
.fm-o3.fm-desk { --fm-w: min(31vw, 54vh, 540px); --fm-ratio: 2.5985; --fm-x: calc((100% + var(--fm-L) - 4rem) / 2 - var(--fm-w) / 2);
  --fm-tail: calc(var(--fm-l) * 7.5); --fm-gap: clamp(48px, 5.4vw, 84px); --fm-house-w: min(21vw, 300px); --fm-col: min(22vw, 310px); }
.fm-o3.fm-desk .fm-rail { left: calc(100% + var(--fm-gap)); }
.fm-o3.fm-desk .fm-mean-in { grid-template-columns: auto 1fr; }
.fm-o3.fm-desk .fm-say { grid-column: 1; grid-row: 1; }
.fm-o3.fm-desk .fm-title { grid-column: 2; grid-row: 1; }
.fm-o3.fm-desk .fm-rail .fm-mean p { grid-column: 2; max-width: 15.5em; }
.fm-o3.fm-desk .fm-end-a { margin-left: var(--fm-L); width: var(--fm-house-w); }
.fm-o3.fm-desk .fm-end-b { position: absolute; top: 0; left: calc(var(--fm-x) + var(--fm-w) + var(--fm-gap)); width: var(--fm-col); }

/* ══ Phone ══ one sheet for each character; each is held under the roller while it is written, then the next
   slides up over it. */
.fm-ph .fm-house { padding: calc(var(--fm-l) * 3) 24px calc(var(--fm-l) * 3.5); }
.fm-ph .fm-house .fm-entry { font-size: 24px; line-height: calc(var(--fm-l) * 1.25); }
.fm-ph { --fm-leaf-h: calc(var(--fm-w) * var(--fm-ratio)); --fm-cap-top: 12px; --fm-card-top: calc(var(--fm-cap-top) + var(--fm-top) - 1px);
  --fm-dim: .4; --fm-spot-size: 105% 46%; --fm-pool-size: 85% 34%; }
.fm-stack { position: relative; }
.fm-card { position: sticky; top: var(--fm-card-top); height: var(--fm-card-h); }
.fm-dwell { height: 82svh; }
.fm-dwell:last-child { height: 64svh; }
.fm-leaf { position: relative; width: var(--fm-w); height: var(--fm-leaf-h); margin: 0 auto; }
.fm-leaf .fm-sheet { box-shadow: 0 calc(var(--fm-w) * -.03) calc(var(--fm-w) * .1) rgb(0 0 0 / .55), 0 calc(var(--fm-w) * .05) calc(var(--fm-w) * .12) rgb(0 0 0 / .6), 0 0 2px rgb(0 0 0 / .8); }
.fm-leaf .fm-sheet > img { height: auto; }
/* The top roller is held over every sheet and let go with them. */
.fm-capped { padding-top: calc(var(--fm-top) - 1px); }
.fm-caplayer { position: absolute; left: 0; right: 0; top: 0; bottom: calc(var(--fm-card-h) - 1px); z-index: 10; pointer-events: none; }
.fm-caplayer > span { display: block; position: sticky; top: var(--fm-cap-top); width: var(--fm-w); height: var(--fm-top); margin: 0 auto; }
.fm-caplayer .fm-cap-top { bottom: -1px; }
.fm-ph .fm-ink h3 { font-size: calc(var(--fm-w) * .122); }
.fm-ph .fm-ink .fm-say { font-size: .5em; }
.fm-ph .fm-ink p { font-size: calc(var(--fm-w) * .0505); line-height: 1.5; margin-top: calc(var(--fm-w) * .034); }
.fm-ph .fm-tail { padding-top: calc(var(--fm-l) * 2); padding-left: 24px; padding-right: 24px; }
.fm-ph .fm-tail .fm-motto { font-size: 26px; line-height: calc(var(--fm-l) * 1.5); }

/* 1 · Gallery label: a short sheet between its two rollers, the meaning on the wall beneath it. */
.fm-o1.fm-ph { --fm-w: min(84vw, calc((100svh - 264px) / 1.805)); --fm-ratio: 1.3; --fm-card-h: calc(var(--fm-leaf-h) + var(--fm-bot) * .74 + var(--fm-l) * 6); }
.fm-o1.fm-ph .fm-leaf { z-index: 1; }
/* A label is on the wall only while its own sheet is the one on top. */
.fm-o1.fm-ph .fm-label { position: absolute; left: 0; right: 0; bottom: 0; top: var(--fm-leaf-h); transition: opacity .25s ease;
  display: flex; flex-direction: column; justify-content: flex-end; }
.fm-o1.fm-ph .fm-label[data-now='false'] { opacity: 0; }
.fm-o1.fm-ph .fm-label > div { width: var(--fm-w); margin: 0 auto; height: calc(var(--fm-l) * 6); padding-top: calc(var(--fm-l) * .75); }
.fm-o1.fm-ph .fm-label h3 { font-family: var(--font-display); font-weight: 400; font-size: 34px; line-height: calc(var(--fm-l) * 1.5); color: var(--tea-text); }
.fm-o1.fm-ph .fm-label .fm-say { font-size: 18px; margin-left: .55em; color: var(--tea-gold-lt); }
.fm-o1.fm-ph .fm-label p { color: var(--tea-text-sec); margin-top: calc(var(--fm-l) * .25); max-width: 19em; }
.fm-o1.fm-ph .fm-tail { text-align: left; padding-left: 8vw; padding-right: 8vw; }

/* 2 · Written on the scroll: a tall sheet, the meaning in ink under its character. */
.fm-o2.fm-ph { --fm-w: min(86vw, calc((100svh - 106px) / 2.125)); --fm-ratio: 1.62; --fm-card-h: calc(var(--fm-leaf-h) + var(--fm-bot) * .74); }
.fm-o2.fm-ph .fm-ink.fm-mean { left: 13.5%; right: 12%; top: 66.5%; }
.fm-o2.fm-ph .fm-tail { text-align: center; }

/* 3 · Spread: the sheet fills the phone edge to edge and top to bottom, the meaning set on a grid under the character. */
.fm-o3.fm-ph { --fm-w: 100vw; --fm-ratio: 2.0833; --fm-card-top: 0px; --fm-card-h: var(--fm-leaf-h); --fm-spot-size: 110% 34%; --fm-pool-size: 90% 24%; }
.fm-o3.fm-ph .fm-ink.fm-mean { left: 11.5%; right: 11.5%; top: 51%; padding-top: calc(var(--fm-w) * .05); border-top: 1px solid rgb(var(--fm-brown) / .55); }
.fm-o3.fm-ph .fm-ink h3 { display: flex; justify-content: space-between; align-items: baseline; font-size: calc(var(--fm-w) * .128); }
.fm-o3.fm-ph .fm-ink .fm-say { font-size: .44em; }
.fm-o3.fm-ph .fm-ink p { max-width: 17em; }
.fm-o3.fm-ph .fm-tail { padding-top: calc(var(--fm-l) * 3); }

/* ── The quiet ending ── */
.fm-invite .fm-line { font-family: var(--font-display); font-style: italic; font-weight: 400; font-size: 30px; line-height: calc(var(--fm-l) * 1.5); color: var(--tea-text); }
.fm-invite form { position: relative; margin-top: calc(var(--fm-l) * .75); }
.fm-invite input { font-family: var(--font-display); font-size: 18px; line-height: var(--fm-l); letter-spacing: .03em; width: 100%; background: transparent; color: var(--tea-text);
  outline: none; border: 0; border-bottom: 1px solid var(--tea-border); border-radius: 0; padding: 0 3rem calc(var(--fm-l) * .25) 0; }
.fm-invite input::placeholder { font-style: italic; color: var(--tea-text-dim); }
.fm-invite input:focus { border-bottom-color: var(--tea-gold); }
.fm-invite button { position: absolute; right: 0; bottom: calc(var(--fm-l) * .25); font-family: var(--font-display); font-style: italic; font-size: 18px; line-height: var(--fm-l);
  color: var(--tea-text-sec); background: transparent; border: 0; cursor: pointer; transition: color .3s; }
.fm-invite button:hover { color: var(--tea-gold); }
.fm-invite .fm-acct { margin-top: calc(var(--fm-l) * .75); }
.fm-end a, .fm-tail a { color: var(--tea-text-sec); transition: color .3s; }
.fm-end a:hover, .fm-tail a:hover { color: var(--tea-text); }
.fm-end a:focus-visible, .fm-tail a:focus-visible { color: var(--tea-gold); }
.fm-links { color: var(--tea-text-dim); }
.fm-links-trio { display: grid; grid-template-columns: repeat(3, auto); justify-content: space-between; }
.fm-links-list { display: grid; font-family: var(--font-display); font-size: 21px; letter-spacing: .01em; }
.fm-links-list a { line-height: var(--fm-l); }
.fm-links-pair { display: grid; grid-template-columns: auto auto; justify-content: start; column-gap: 40px; font-family: var(--font-display); font-size: 21px; letter-spacing: .01em; }

/* With motion reduced nothing is pinned: every character is lit and every meaning shown. */
.fm-still .fm-track { height: auto; }
.fm-still .fm-dim { -webkit-mask-image: none; mask-image: none; opacity: .28; }
.fm-still .fm-pool { display: none; }
.fm-still .fm-stage { position: relative; }
.fm-still .fm-desk .fm-stage { height: calc(var(--fm-y0) + var(--fm-h) + var(--fm-bot) + var(--fm-tail)); min-height: 100vh; }
.fm-still .fm-card { position: relative; top: auto; margin-bottom: calc(var(--fm-l) * 2); }
.fm-still .fm-dwell { display: none; }
.fm-still .fm-caplayer > span { position: relative; top: auto; }
@media (prefers-reduced-motion: reduce) {
  .fm-motto > span, .fm-mean-in { opacity: 1 !important; transform: none !important; transition: none !important; }
}
`;

/* ── Stroke-by-stroke ink ─────────────────────────────────────────────── */
const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => (img.decode ? img.decode().catch(() => undefined) : Promise.resolve()).then(() => resolve(img));
  img.onerror = reject;
  img.src = src;
});
type Ink = { photo: HTMLImageElement; w: number; h: number; when: Uint16Array; cover: Uint8Array; dark: Uint8Array };
const inks: Record<number, Promise<Ink>> = {};
/** A character's own ink, cut from the photograph, and its time map at half size: when the brush reaches each
 *  pixel (0..65534 through the strokes in order) and how much of the pixel belongs to the brushwork. */
function loadInk(n: number): Promise<Ink> {
  inks[n] ??= Promise.all([loadImage(`${DIR}/ink-${n}.webp`), loadImage(`${DIR}/ink-${n}-map.png`)]).then(([photo, map]) => {
    const c = document.createElement('canvas');
    const w = c.width = map.naturalWidth, h = c.height = map.naturalHeight;
    const cx = c.getContext('2d', { willReadFrequently: true })!;
    cx.drawImage(map, 0, 0);
    const d = cx.getImageData(0, 0, w, h).data;
    const when = new Uint16Array(w * h), cover = new Uint8Array(w * h);
    for (let i = 0; i < when.length; i++) { cover[i] = d[i * 4 + 2]; when[i] = cover[i] ? Math.min(65534, (d[i * 4] << 8) | d[i * 4 + 1]) : 65535; }
    // How dark the photograph is at each pixel, so the brush's warmth sits in the ink and not on the paper.
    cx.drawImage(photo, 0, 0, w, h);
    const ph = cx.getImageData(0, 0, w, h).data;
    const dark = new Uint8Array(w * h);
    for (let i = 0; i < dark.length; i++) dark[i] = Math.max(0, Math.min(255, (190 - ph[i * 4 + 1]) * 1.7));
    return { photo, w, h, when, cover, dark };
  });
  return inks[n];
}

const painters = new WeakMap<Element, (lit: number) => void>();
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** One character. Unlit it is the grey ghost already in the sheet's photograph; `lit` 0..1 runs the brush through
 *  its strokes in order, laying the photograph's own ink back. The brush front glows warm and cools to the black. */
const InkZi: React.FC<{ index: number; sheet: Sheet; box?: number[] }> = ({ index, sheet, box }) => {
  const host = useRef<HTMLSpanElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = host.current, ink = inkRef.current, glow = glowRef.current;
    if (!el || !ink || !glow) return;
    let src: Ink | null = null;
    let lit = 0;
    let dead = false;
    const css = getComputedStyle(el);
    const rgb = (v: string, fallback: number[]) => { const n = v.match(/[\d.]+/g)?.slice(0, 3).map(Number); return n?.length === 3 ? n : fallback; };
    const ember = rgb(css.getPropertyValue('--tea-gold-rgb'), [176, 141, 87]);
    const flare = rgb(css.getPropertyValue('--fm-lamp'), [255, 206, 150]);
    const layer = () => document.createElement('canvas');
    const cut = layer(), warmth = layer();
    let cutD: ImageData, warmD: ImageData, haloD: ImageData;
    const paint = () => {
      if (!src || dead) return;
      const { w, h, when, cover, dark, photo } = src;
      // The brush overruns the end a little so the last stroke also cools.
      const p = lit * 1.1;
      const c = cutD.data, t = warmD.data, g = haloD.data;
      for (let i = 0; i < when.length; i++) {
        const o = i * 4 + 3;
        if (when[i] === 65535) { c[o] = 0; t[o] = 0; g[o] = 0; continue; }
        const dt = p - when[i] / 65535;
        const on = clamp(dt * 42);
        const warm = on * (1 - clamp((dt - 0.012) * 10));
        c[o] = on * cover[i];
        t[o] = 0.75 * dark[i] * warm;
        g[o] = 70 * warm * warm;
      }
      cut.getContext('2d')!.putImageData(cutD, 0, 0);
      warmth.getContext('2d')!.putImageData(warmD, 0, 0);
      glow.getContext('2d')!.putImageData(haloD, 0, 0);
      const cx = ink.getContext('2d')!;
      cx.imageSmoothingQuality = 'high';
      cx.globalCompositeOperation = 'copy';
      cx.drawImage(photo, 0, 0);
      cx.globalCompositeOperation = 'lighter';
      cx.drawImage(warmth, 0, 0, w, h, 0, 0, ink.width, ink.height);
      cx.globalCompositeOperation = 'destination-in';
      cx.drawImage(cut, 0, 0, w, h, 0, 0, ink.width, ink.height);
    };
    painters.set(el, v => { if (Math.abs(v - lit) > 0.0004 || ((v === 0 || v === 1) && v !== lit)) { lit = v; paint(); } });
    loadInk(index + 1).then(s => {
      if (dead) return;
      src = s;
      ink.width = s.photo.naturalWidth; ink.height = s.photo.naturalHeight;
      cut.width = warmth.width = glow.width = s.w; cut.height = warmth.height = glow.height = s.h;
      const fill = (c: number[]) => { const d = new ImageData(s.w, s.h); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = c[0]; d.data[i + 1] = c[1]; d.data[i + 2] = c[2]; } return d; };
      cutD = fill([255, 255, 255]); warmD = fill(ember); haloD = fill(flare);
      paint();
    }).catch(() => undefined);
    return () => { dead = true; painters.delete(el); };
  }, [index]);
  const [x0, y0, x1, y1] = box ?? sheet.boxes[index];
  return (
    <span ref={host} lang="zh" className="fm-zi" data-zi={index}
      style={{ left: `${(x0 / sheet.w) * 100}%`, top: `${(y0 / sheet.h) * 100}%`, width: `${((x1 - x0) / sheet.w) * 100}%`, height: `${((y1 - y0) / sheet.h) * 100}%` }}>
      <span className="sr-only">{FACETS[index].zi}</span>
      <canvas ref={inkRef} aria-hidden />
      <canvas ref={glowRef} aria-hidden className="fm-glow" />
    </span>
  );
};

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

// Desktop: where in the pinned track each character is written, and how far the scroll has been drawn up by then
// (track position, share of its travel). It moves least while the first character is written, so that meaning
// arrives just under the house.
const SPANS = [[0.05, 0.28], [0.37, 0.61], [0.69, 0.92]];
const PAN = [[0, 0], [0.28, 0.06], [0.62, 0.4], [0.93, 0.82], [1, 1]];
const smooth = (v: number) => v * v * (3 - 2 * v);
const panAt = (p: number) => {
  for (let k = 1; k < PAN.length; k++) if (p <= PAN[k][0]) { const [a, ya] = PAN[k - 1], [b, yb] = PAN[k]; return ya + ((yb - ya) * (p - a)) / (b - a); }
  return 1;
};

/** Lights the three characters from the scroll position. Each follows the scroll but never faster than a calm hand
 *  would write it, so a flick of the wheel still shows the strokes being laid. A meaning arrives as its character
 *  starts and stays; the one being written is marked as the present one. */
function useLighting(root: React.RefObject<HTMLDivElement | null>, layout: Layout, sheet: Sheet, reduced: boolean) {
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const zis = Array.from(host.querySelectorAll<HTMLElement>('[data-zi]'));
    const means = Array.from(host.querySelectorAll<HTMLElement>('[data-mean]'));
    const track = host.querySelector<HTMLElement>('.fm-track');
    const cards = Array.from(host.querySelectorAll<HTMLElement>('.fm-card'));
    const dwells = Array.from(host.querySelectorAll<HTMLElement>('.fm-dwell'));
    const cur = zis.map(() => 0);
    const mx = midX(sheet), my = midY(sheet);
    const said = new Map<string, string>();
    const say = (el: HTMLElement, key: string, name: string, v: string) => { if (said.get(key) !== v) { said.set(key, v); el.setAttribute(name, v); } };
    const put = (name: string, v: string, el: HTMLElement = host, key = name) => { if (said.get(key) !== v) { said.set(key, v); el.style.setProperty(name, v); } };
    const apply = (want: number[]) => {
      zis.forEach((el, i) => painters.get(el)?.(cur[i]));
      const now = want[2] > 0.02 ? 2 : want[1] > 0.02 ? 1 : 0;
      means.forEach(el => {
        const i = Number(el.dataset.mean);
        say(el, `on${i}`, 'data-on', String(reduced || want[i] > 0.03));
        say(el, `now${i}`, 'data-now', String(reduced || i === now));
      });
      say(host, 'done', 'data-done', String(reduced || cur[2] > 0.9));
      if (layout === 'phone') {
        // Each sheet has its own lamp, opening as its character is written.
        cards.forEach((el, i) => put('--fm-spot-a', clamp(cur[i] * 5).toFixed(3), el, `a${i}`));
        return;
      }
      // The lamp moves on as soon as the next character starts.
      const f = clamp(cur[1] * 5) + clamp(cur[2] * 5);
      const at = (v: number[]) => (f <= 1 ? v[0] + (v[1] - v[0]) * smooth(f) : v[1] + (v[2] - v[1]) * smooth(f - 1));
      put('--fm-spot-x', `${at(mx).toFixed(2)}%`);
      put('--fm-spot-y', `${at(my).toFixed(2)}%`);
      put('--fm-spot-a', clamp(cur[0] * 5).toFixed(3));
    };
    if (reduced) {
      cur.fill(1);
      put('--fm-pos', '0');
      put('--fm-out', '0');
      apply([1, 1, 1]);
      // The ink photographs may still be loading; painters register and then paint lit.
      const t = window.setInterval(() => zis.forEach(el => painters.get(el)?.(1)), 300);
      const stop = window.setTimeout(() => clearInterval(t), 4000);
      return () => { clearInterval(t); clearTimeout(stop); };
    }
    const targets = (): { want: number[]; pos: number; out: number } => {
      const vh = window.innerHeight;
      if (layout === 'phone') {
        // A sheet starts to be written halfway through its slide up and is finished well before the next arrives.
        const want = dwells.map((d, i) => {
          const card = cards[i];
          if (!card) return 0;
          const top = parseFloat(getComputedStyle(card).top) || 0;
          const since = top + card.offsetHeight - d.getBoundingClientRect().top;
          const slide = (vh - top) * 0.5;
          return clamp((since + slide) / (slide + d.offsetHeight * 0.6));
        });
        return { want, pos: 0, out: 0 };
      }
      if (!track) return { want: [0, 0, 0], pos: 0, out: 0 };
      const r = track.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, r.height - vh));
      // Past the pinned track the whole wall moves on; the house, cut by the window's top, is let go.
      return { want: SPANS.map(([a, b]) => clamp((p - a) / (b - a))), pos: panAt(p), out: clamp((vh - r.bottom) / 48) };
    };
    let raf = 0;
    let last = performance.now();
    let seen = false;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { want, pos, out } = targets();
      cur.forEach((c, i) => { cur[i] = c + clamp(want[i] - c, -dt * 0.62, dt * 0.62); });
      put('--fm-pos', pos.toFixed(4));
      put('--fm-out', out.toFixed(3));
      apply(want);
      if (seen) raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (seen) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }, { rootMargin: '20% 0px' });
    io.observe(host);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [root, layout, sheet, reduced]);
}

/** The sheet of paper: its photograph, its characters, anything written on it, and the lamp over all of it. */
const Paper: React.FC<{ src: string; srcSet?: string; sheet: Sheet; only?: number; children?: React.ReactNode }> = ({ src, srcSet, sheet, only, children }) => (
  <div className="fm-sheet" style={only === undefined ? undefined : { '--fm-spot-x': '50%', '--fm-spot-y': `${midY(sheet)[only]}%` } as React.CSSProperties}>
    <img alt="" src={src} srcSet={srcSet} sizes={srcSet ? '33vw' : undefined} />
    {FACETS.map((c, i) => (only === undefined || only === i) && <InkZi key={c.zi} index={i} sheet={sheet} />)}
    {children}
    <span aria-hidden className="fm-dim" />
    <span aria-hidden className="fm-pool" />
    <span aria-hidden className="fm-fall" />
  </div>
);
const CapTop = () => <img aria-hidden alt="" className="fm-cap fm-cap-top" src={`${DIR}/scroll-top.webp`} width={1420} height={328} />;
const CapBottom = () => <img aria-hidden alt="" className="fm-cap fm-cap-bot" src={`${DIR}/scroll-bottom.webp`} width={1436} height={282} />;

/** The house: the mark, what it is, the entry for its two halves, and the line that opens the scroll. One block. */
const House: React.FC = () => (
  <div className="fm-house">
    <LogoText size="panel" color="var(--tea-text)" className="fm-logo" />
    <p className="fm-body fm-what">{HOME_LINE}</p>
    <dl className="fm-entry">
      <dt>tea</dt><dd><span className="fm-dot">·</span><i>leaf and water</i></dd>
      <dt className="fm-gold">jiā</dt><dd><span className="fm-dot">·</span><i>one sound, three pillars…</i></dd>
    </dl>
    <p className="fm-body fm-three">{JIA_LINE}</p>
  </div>
);

/** One meaning on the wall, level with its character: the sound, the word, then what it holds. */
const WallMeaning: React.FC<{ index: number; sheet: Sheet }> = ({ index, sheet }) => (
  <div className="fm-mean" data-mean={index} data-on="false" data-now="false" style={{ top: `${midY(sheet)[index]}%` }}>
    <div className="fm-mean-in">
      <h3><span className="fm-say">jiā</span><span className="fm-title">{FACETS[index].title}</span></h3>
      <p className="fm-body">{FACETS[index].text}</p>
    </div>
  </div>
);

/** One meaning in ink on the paper: the word with its sound after it, then what it holds. */
const InkMeaning: React.FC<{ index: number; top?: string }> = ({ index, top }) => (
  <div className="fm-ink fm-mean" data-mean={index} data-on="false" data-now="false" style={top ? { top } : undefined}>
    <div className="fm-mean-in">
      <h3><span>{FACETS[index].title}</span><span className="fm-say">jiā</span></h3>
      <p>{FACETS[index].text}</p>
    </div>
  </div>
);

const MottoLines = () => <>{MOTTO.map(m => <span key={m}>{m}</span>)}</>;

/** The closing line where it is not tied to the scroll: it rises the first time it is seen. */
const SeenMotto: React.FC = () => {
  const ref = useRef<HTMLParagraphElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <p ref={ref} className={`fm-motto ${seen ? 'fm-in' : ''}`}><MottoLines /></p>;
};

/** The invitation: stay connected, the line, the email, the account. */
const Invite: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`fm-invite ${className}`}>
    <p className="fm-meta text-tea-text-sec">stay connected</p>
    <p className="fm-line">it&apos;s nothing without you</p>
    <form onSubmit={e => e.preventDefault()}>
      <input type="email" placeholder="your email" aria-label="Email address" />
      <button type="submit" aria-label="Subscribe" className="tap-target">join</button>
    </form>
    <p className="fm-meta fm-acct text-tea-text-sec">
      <Link to="/signup" className="inline-block py-2 -my-2">Create an account</Link>
      {' · '}
      <Link to="/signin" className="inline-block py-2 -my-2">Sign in</Link>
    </p>
  </div>
);

const LINKS: { label: string; to?: string; href?: string }[] = [
  { label: 'tables', to: '/events' }, { label: 'people', to: '/people' }, { label: 'tea spaces', to: '/tea-houses' },
  { label: 'about', to: '/about' }, { label: 'instagram', href: INSTAGRAM_URL }, { label: 'contact', href: 'mailto:hello@teajia.com' },
];
/** The six links: three columns, a list, or two columns of three. */
const Links: React.FC<{ as: 'trio' | 'list' | 'pair'; className?: string }> = ({ as, className = '' }) => (
  <nav aria-label="More from Teajia" className={`fm-links fm-links-${as} ${as === 'trio' ? 'fm-meta' : ''} ${className}`}>
    {LINKS.map(l => (
      l.to ? <Link key={l.label} to={l.to} className="py-1">{l.label}</Link> : <a key={l.label} href={l.href} className="py-1">{l.label}</a>
    ))}
  </nav>
);

/* ── Desktop ── */
const Desktop: React.FC<{ opt: Opt }> = ({ opt }) => {
  const sheet = opt === 2 ? WIDE : NARROW;
  return (
    <div className={`fm-desk fm-o${opt}`}>
      <div className="fm-track">
        <div className="fm-stage">
          <div className="fm-scroll">
            <span aria-hidden className="fm-halo" />
            <CapTop />
            <CapBottom />
            {opt === 2 ? (
              <Paper src={`${DIR}/scroll-wide.webp`} sheet={sheet}>
                {FACETS.map((c, i) => <InkMeaning key={c.zi} index={i} top={`${midY(sheet)[i]}%`} />)}
                <p className="fm-ink fm-motto"><MottoLines /></p>
              </Paper>
            ) : (
              <>
                <Paper src={`${DIR}/scroll-unlit.webp`} srcSet={`${DIR}/scroll-unlit-406.webp 406w, ${DIR}/scroll-unlit.webp 812w`} sheet={sheet} />
                <div className="fm-rail">{FACETS.map((c, i) => <WallMeaning key={c.zi} index={i} sheet={sheet} />)}</div>
                <p className="fm-motto fm-under"><MottoLines /></p>
              </>
            )}
          </div>
          <House />
        </div>
      </div>
      <div className="fm-end">
        {opt === 1 && (
          <div className="fm-plaque">
            <Invite />
            <Links as="trio" className="mt-[14px]" />
          </div>
        )}
        {opt === 2 && (
          <div className="fm-end-in">
            <Invite />
            <Links as="pair" className="mt-[28px]" />
          </div>
        )}
        {opt === 3 && (
          <>
            <Invite className="fm-end-a" />
            <Links as="list" className="fm-end-b" />
          </>
        )}
      </div>
    </div>
  );
};

/* ── Phone ── */
const Phone: React.FC<{ opt: Opt }> = ({ opt }) => {
  const sheet = (i: number): Sheet => ({ w: LEAF_W, h: LEAF_W * LEAF_RATIO[opt], boxes: LEAF_BOX.map((b, k) => (k === i ? b : [0, 0, 0, 0])) });
  return (
    <div className={`fm-ph fm-o${opt}`}>
      <House />
      <div className={`fm-stack ${opt !== 3 ? 'fm-capped' : ''}`}>
        {opt !== 3 && <div aria-hidden className="fm-caplayer"><span><CapTop /></span></div>}
        {FACETS.map((c, i) => (
          <React.Fragment key={c.zi}>
            <div className="fm-card" style={{ zIndex: i + 1 }}>
              <div className="fm-leaf">
                <Paper src={`${DIR}/leaf-${i + 1}.webp`} sheet={sheet(i)} only={i}>
                  {opt !== 1 && <InkMeaning index={i} />}
                </Paper>
                {opt !== 3 && <CapBottom />}
              </div>
              {opt === 1 && (
                <div className="fm-label" data-mean={i} data-on="false" data-now="false">
                  <div>
                    <h3>{c.title}<span className="fm-say">jiā</span></h3>
                    <p className="fm-body">{c.text}</p>
                  </div>
                </div>
              )}
            </div>
            <div className="fm-dwell" />
          </React.Fragment>
        ))}
      </div>
      <div className="fm-tail pb-nav-gap-lg">
        <SeenMotto />
        {opt === 3 ? (
          <>
            <Invite className="mt-[52px]" />
            <Links as="pair" className="mt-[26px]" />
          </>
        ) : (
          <>
            <Invite className={`mt-[52px] ${opt === 2 ? 'mx-auto max-w-[300px]' : ''}`} />
            <Links as="trio" className={`mt-[13px] ${opt === 2 ? 'mx-auto max-w-[300px] text-center' : 'max-w-[300px]'}`} />
          </>
        )}
      </div>
    </div>
  );
};

const readOpt = (): Opt => {
  const n = Number(new URLSearchParams(window.location.search).get('opt'));
  return n === 2 || n === 3 ? n : 1;
};

const FooterMeaningPreview: React.FC = () => {
  const reduced = useReducedMotion();
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const layout: Layout = wide ? 'desk' : 'phone';
  const opt = readOpt();
  const root = useRef<HTMLDivElement>(null);
  useLighting(root, layout, opt === 2 ? WIDE : NARROW, reduced);
  return (
    // The app's page padding is undone so the section runs edge to edge, as it does on the home page.
    <div className="fm-root min-h-screen bg-tea-bg lining-nums -mx-4 -mb-[calc(2rem+80px)] md:-mx-6 lg:-mr-10 lg:-mb-8 lg:ml-[calc(-1*var(--teajia-sidebar-w)-2.5rem)]">
      <style>{CSS}</style>
      <section aria-label="The house" data-look="3" data-opt={opt} data-layout={layout}>
        <div ref={root} key={layout} className={`fm-wall ${reduced ? 'fm-still' : ''}`} style={{ overflow: 'clip' }}>
          {layout === 'desk' ? <Desktop opt={opt} /> : <Phone opt={opt} />}
          <div aria-hidden className="fm-grain z-20" />
        </div>
      </section>
    </div>
  );
};

export default FooterMeaningPreview;
