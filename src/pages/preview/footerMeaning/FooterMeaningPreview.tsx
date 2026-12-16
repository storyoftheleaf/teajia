// Dev-only build of the home page's closing section ("The house"), round 7: the photographic Hanging Scroll
// with three endings, chosen with ?foot=a|b|c at /preview/footer-meaning.
// Desktop (Spread): the scroll in the middle of a strict grid, the house on its left, each meaning on its right
// level with its character; the scroll is drawn slowly up past the window.
// Phone: one long scroll that moves with the page. Each character waits as a grey ghost; as it reaches the light
// it is written stroke by stroke and its meaning is written on the paper under it, over the next ghost.
// The ending is the scroll's own ending on the same wall, under the bottom roller:
//   a  Inscription: the motto, a gold hairline, the invitation and one line of links, all on the scroll's axis.
//   b  Colophon: the three characters small in gold, the motto, then the invitation and the links in two columns.
//   c  Mount label: a slip of the same paper hung from the roller, everything on it in ink.
// The sheets, brocade and rollers are photographs in /public/home/scroll; the ink is the photograph's own, laid
// back over an unlit copy in stroke order. Mounted from App.tsx inside the import.meta.env.DEV block only.
// Throwaway: the chosen build moves into HomeV2Page and this folder is deleted.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogoText } from '../../../components/Logos/LogoText';
import { INSTAGRAM_URL } from '../../../lib/siteMeta';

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
type Foot = 'a' | 'b' | 'c';

/* ── The photographs ──────────────────────────────────────────────────── */
const DIR = '/home/scroll';
// A sheet: its size in the photograph's pixels and each character's box on it (left, top, right, bottom).
type Sheet = { w: number; h: number; boxes: number[][] };
/** Desktop: the paper just wider than the brushwork. */
const NARROW: Sheet = { w: 812, h: 2110, boxes: [[118, 200, 670, 632], [173, 775, 693, 1235], [140, 1367, 638, 1845]] };
/** Phone: one long sheet, each character most of the paper's width, bare paper under the last for its words. */
const LONG: Sheet = { w: 720, h: 2260, boxes: [[84, 170, 636, 602], [100, 752, 620, 1212], [111, 1362, 609, 1840]] };
const midX = (s: Sheet) => s.boxes.map(b => ((b[0] + b[2]) / 2 / s.w) * 100);
const midY = (s: Sheet) => s.boxes.map(b => ((b[1] + b[3]) / 2 / s.h) * 100);
const WALL_GRAIN = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 .95  0 0 0 0 .85  0 0 0 .6 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>")}")`;

const CSS = `
/* Local to this preview: the wall the photographs were taken against, the lamp, the paper, and the brown of ink on it. */
.fm-root { --fm-night: rgb(20 14 9); --fm-lamp: 255 206 150; --fm-brown: 46 31 18; --fm-rust: 128 74 32; --fm-paper: 217 191 157;
  --fm-spot-x: 50%; --fm-spot-y: 16%; --fm-spot-a: 0; --fm-pos: 0; --fm-out: 0; --fm-dim: .56; }
/* The sheet is --fm-w wide; the rollers' sizes follow from the photographs. */
.fm-desk, .fm-ph { --fm-top: calc(var(--fm-w) * .3213); --fm-bot: calc(var(--fm-w) * .248); --fm-h: calc(var(--fm-w) * var(--fm-ratio)); }
.fm-wall { position: relative; background: var(--fm-night); }
.fm-grain { position: absolute; inset: 0; z-index: 20; pointer-events: none; background-image: ${WALL_GRAIN}; opacity: .05; }

/* ── Type: one 28px line on desktop, 26px on the phone; everything sits on it or on its half ── */
.fm-desk { --fm-l: 28px; }
.fm-ph { --fm-l: 26px; }
.fm-body { font-family: var(--font-body); font-size: 16px; line-height: var(--fm-l); text-wrap: pretty; }
.fm-say { font-family: var(--font-display); font-style: italic; font-weight: 400; }
/* Small capitals in the display face, opened up. */
.fm-sc { font-family: var(--font-display); font-weight: 500; font-variant-caps: all-small-caps; font-variant-numeric: lining-nums;
  font-size: 20px; line-height: var(--fm-l); letter-spacing: .16em; }
.fm-sc.fm-label { font-size: 18px; letter-spacing: .2em; }
.fm-ph .fm-links.fm-sc { font-size: 17px; letter-spacing: .14em; }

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

/* ── The hanging scroll: three photographs joined at the brocade seams ── */
.fm-scroll { position: relative; width: var(--fm-w); height: var(--fm-h); }
.fm-scroll img { display: block; max-width: none; user-select: none; }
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

.fm-track { position: relative; }
.fm-stage { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: clip; }

/* ══ Desktop ══ the scroll in the middle of the page, the house in the left column, the meanings in the right.
   The house stays upper left; the scroll is drawn slowly up past the window and every meaning rides with it, level
   with its own character. --fm-x is the scroll's left edge, --fm-tail the wall kept under its roller. */
.fm-desk { --fm-L: calc(var(--teajia-sidebar-w, 0px) + 4rem); --fm-w: min(31vw, 54vh, 540px); --fm-ratio: 2.5985;
  --fm-x: calc((100% + var(--fm-L) - 4rem) / 2 - var(--fm-w) / 2); --fm-tail: calc(var(--fm-l) * 3);
  --fm-gap: clamp(48px, 5.4vw, 84px); --fm-house-w: min(21vw, 300px); --fm-col: min(22vw, 310px);
  --fm-y0: calc(5vh + var(--fm-top)); --fm-y1: calc(100vh - var(--fm-tail) - var(--fm-bot) - var(--fm-h));
  --fm-spot-size: 110% 27%; --fm-pool-size: 80% 17%; }
.fm-desk .fm-track { height: 440vh; }
.fm-desk .fm-scroll { position: absolute; top: 0; left: var(--fm-x); will-change: transform;
  transform: translate3d(0, calc(var(--fm-y0) + (var(--fm-y1) - var(--fm-y0)) * var(--fm-pos)), 0); }
.fm-desk .fm-house { position: absolute; left: var(--fm-L); top: calc(var(--fm-l) * 2); width: var(--fm-house-w); opacity: calc(1 - var(--fm-out)); }
.fm-desk .fm-rail { position: absolute; top: 0; bottom: 0; left: calc(100% + var(--fm-gap)); width: var(--fm-col); }
.fm-desk .fm-mean { position: absolute; left: 0; right: 0; transform: translateY(-50%); }
.fm-desk .fm-mean-in { display: grid; grid-template-columns: auto 1fr; column-gap: 14px; align-items: baseline;
  opacity: 0; transform: translateY(18px); transition: opacity 1s ease, transform 1.3s cubic-bezier(.2,.7,.2,1); }
.fm-desk .fm-mean[data-on='true'] .fm-mean-in { opacity: 1; transform: none; }
.fm-rail .fm-mean[data-on='true'][data-now='false'] .fm-mean-in { opacity: .5; }
.fm-rail .fm-mean h3 { display: contents; }
.fm-rail .fm-mean .fm-title { grid-column: 2; grid-row: 1; font-family: var(--font-display); font-size: clamp(36px, 3.2vw, 46px); line-height: calc(var(--fm-l) * 2); letter-spacing: .005em;
  color: var(--tea-text-sec); transition: color 1s ease; }
.fm-rail .fm-mean .fm-say { grid-column: 1; grid-row: 1; font-size: 20px; line-height: calc(var(--fm-l) * 2); color: var(--tea-text-sec); transition: color 1s ease; }
.fm-rail .fm-mean p { grid-column: 2; max-width: 15.5em; color: var(--tea-text-sec); transition: color 1s ease; text-wrap: balance; }
.fm-rail .fm-mean[data-now='true'] .fm-title, .fm-rail .fm-mean[data-now='true'] p { color: var(--tea-text); }
.fm-rail .fm-mean[data-now='true'] .fm-say { color: var(--tea-gold-lt); }
/* The ending is on the same wall, on the scroll's own axis, one line under its roller. */
.fm-desk .fm-end { position: relative; z-index: 5; margin-top: calc(var(--fm-l) - var(--fm-tail)); padding: 0 0 calc(var(--fm-l) * 3) var(--teajia-sidebar-w, 0px); }

/* ══ Phone ══ one long scroll that moves with the page. */
.fm-ph { --fm-w: min(82vw, 420px); --fm-ratio: 3.1389; --fm-dim: .46; --fm-spot-size: 125% 21%; --fm-pool-size: 95% 13%; }
.fm-ph .fm-house { padding: calc(var(--fm-l) * 3) 24px calc(var(--fm-l) * 2); }
.fm-ph .fm-house .fm-entry { font-size: 24px; line-height: calc(var(--fm-l) * 1.25); }
.fm-ph .fm-scroll { margin: calc(var(--fm-top) + var(--fm-l)) auto 0; }
.fm-ph .fm-end { padding-top: calc(var(--fm-bot) + var(--fm-l) * .5); padding-left: 24px; padding-right: 24px; }
/* Words written on the paper under a character, over the ghost of the next: ink over a breath of clean paper. */
.fm-over { position: absolute; left: 11.5%; right: 11.5%; opacity: 0; transition: opacity .9s ease; }
.fm-over[data-on='true'] { opacity: 1; transition: opacity 1.4s ease .15s; }
.fm-veil { position: absolute; inset: calc(var(--fm-w) * -.03) calc(var(--fm-w) * -.05) calc(var(--fm-w) * -.06); border-radius: 30%;
  background: rgb(var(--fm-paper) / .52); filter: blur(calc(var(--fm-w) * .05)); }
.fm-ink { position: relative; color: rgb(var(--fm-brown)); mix-blend-mode: multiply; }
.fm-ink h3 { display: flex; justify-content: space-between; align-items: baseline; font-family: var(--font-display); font-weight: 500; line-height: 1.1; letter-spacing: .005em;
  font-size: calc(var(--fm-w) * .128); }
.fm-ink .fm-say { color: rgb(var(--fm-rust)); font-size: .44em; letter-spacing: .01em; }
.fm-ink p { font-family: var(--font-body); font-weight: 500; font-size: calc(var(--fm-w) * .0505); line-height: 1.5; margin-top: calc(var(--fm-w) * .026); max-width: 17em; text-wrap: pretty; }

/* ── The ending ── the closing inscription of the house, the invitation, the ways on. */
.fm-foot { position: relative; margin: 0 auto; display: flex; flex-direction: column; align-items: center; text-align: center; }
.fm-motto { font-family: var(--font-display); font-style: italic; font-weight: 400; color: var(--tea-text); letter-spacing: .035em; }
.fm-motto > span { display: block; opacity: 0; transform: translateY(.4em); transition: opacity 1.2s ease, transform 1.4s cubic-bezier(.2,.7,.2,1); }
.fm-motto > span:nth-child(2) { transition-delay: .45s; }
.fm-motto > span:nth-child(3) { transition-delay: .9s; }
.fm-in.fm-motto > span { opacity: 1; transform: none; }
.fm-desk .fm-one > span { display: inline-block; margin: 0 .5em; }
.fm-hair { display: block; width: 56px; height: 1px; background: rgb(var(--tea-gold-rgb) / .75); }
.fm-invite .fm-label { color: var(--tea-text-dim); }
.fm-invite .fm-line { font-family: var(--font-display); font-style: italic; font-weight: 400; font-size: 29px; line-height: calc(var(--fm-l) * 1.5); color: var(--tea-text); }
.fm-invite form { position: relative; width: min(300px, 100%); margin-top: calc(var(--fm-l) * .5); }
.fm-invite input { font-family: var(--font-display); font-size: 19px; line-height: var(--fm-l); letter-spacing: .03em; width: 100%; background: transparent; color: var(--tea-text);
  outline: none; border: 0; border-bottom: 1px solid var(--tea-border); border-radius: 0; padding: 0 3rem calc(var(--fm-l) * .25) 0; }
.fm-invite input::placeholder { font-style: italic; color: var(--tea-text-dim); opacity: 1; }
.fm-invite input:focus { border-bottom-color: var(--tea-gold); }
.fm-invite button { position: absolute; right: 0; bottom: calc(var(--fm-l) * .25); font-family: var(--font-display); font-style: italic; font-size: 19px; line-height: var(--fm-l);
  color: var(--tea-text-sec); background: transparent; border: 0; cursor: pointer; transition: color .3s; }
.fm-invite button:hover, .fm-invite button:focus-visible { color: var(--tea-gold-lt); }
.fm-invite .fm-acct { margin-top: calc(var(--fm-l) * .75); font-family: var(--font-display); font-size: 18px; line-height: var(--fm-l); letter-spacing: .02em; color: var(--tea-text-dim); }
.fm-foot a { color: var(--tea-text-sec); transition: color .3s; }
.fm-foot a:hover { color: var(--tea-text); }
.fm-foot a:focus-visible { color: var(--tea-gold-lt); outline: none; }
.fm-links { color: var(--tea-text-dim); }
.fm-links-line { display: flex; flex-wrap: wrap; justify-content: center; column-gap: .9em; }
.fm-links-cols { display: grid; grid-template-columns: auto auto; column-gap: 44px; font-family: var(--font-display); font-size: 21px; line-height: var(--fm-l); letter-spacing: .015em; }
.fm-links-grid { display: grid; grid-template-columns: repeat(3, auto); justify-content: space-between; }
.fm-links-grid > :nth-child(3n + 2) { text-align: center; }
.fm-links-grid > :nth-child(3n) { text-align: right; }

/* a · Inscription: everything on the scroll's axis, the motto first. */
.fm-foot-a .fm-motto { font-size: 22px; line-height: calc(var(--fm-l) * 1.25); margin-top: calc(var(--fm-l) * .5); }
.fm-foot-a .fm-hair { margin: calc(var(--fm-l) * 1.5) 0; }
.fm-foot-a .fm-invite { display: flex; flex-direction: column; align-items: center; }
.fm-foot-a .fm-invite input { text-align: center; padding-left: 3rem; }
.fm-foot-a .fm-links { margin-top: calc(var(--fm-l) * 1.5); }
.fm-links-line .fm-brk { display: inline; }
.fm-ph .fm-links-line .fm-brk { flex-basis: 100%; height: 0; overflow: hidden; }

/* b · Colophon: the three characters as the house's device, the motto, then two columns that meet on the axis. */
.fm-seal { display: flex; align-items: center; gap: 16px; margin-top: calc(var(--fm-l) * .5); }
.fm-seal i { display: block; height: 27px; background: var(--tea-gold-lt); -webkit-mask: var(--fm-g) center / contain no-repeat; mask: var(--fm-g) center / contain no-repeat; }
.fm-seal .fm-hair { width: 40px; margin: 0 6px; }
.fm-foot-b .fm-motto { font-size: 21px; line-height: calc(var(--fm-l) * 1.25); margin-top: var(--fm-l); }
.fm-foot-b .fm-cols { margin-top: calc(var(--fm-l) * 2); display: grid; grid-template-columns: 1fr 1px 1fr; column-gap: 56px; text-align: left; }
.fm-foot-b .fm-cols > .fm-rule { background: var(--tea-border); }
.fm-foot-b .fm-invite { width: 280px; }
.fm-foot-b .fm-links { align-self: center; justify-self: start; width: 250px; grid-template-columns: 1fr 1fr; column-gap: 0; row-gap: calc(var(--fm-l) * .5); }
.fm-ph .fm-foot-b .fm-cols { display: flex; flex-direction: column; align-items: center; text-align: center; margin-top: calc(var(--fm-l) * 1.5); }
.fm-ph .fm-foot-b .fm-cols > .fm-rule { width: 56px; height: 1px; margin: calc(var(--fm-l) * 1.5) 0 calc(var(--fm-l) * 1.25); background: rgb(var(--tea-gold-rgb) / .75); }
.fm-ph .fm-foot-b .fm-invite { display: flex; flex-direction: column; align-items: center; }
.fm-ph .fm-foot-b .fm-invite input { text-align: center; padding-left: 3rem; }
.fm-ph .fm-foot-b .fm-links { width: auto; grid-template-columns: repeat(3, auto); column-gap: 30px; row-gap: 0; }

/* c · Mount label: a slip of the same paper hung from the roller by two cords; the words are in ink. */
.fm-foot-c { width: var(--fm-w); }
.fm-cord { position: absolute; bottom: 100%; width: 1px; height: calc(var(--fm-l) + var(--fm-bot) * .3); background: linear-gradient(to bottom, rgb(var(--tea-gold-rgb) / .35), rgb(var(--tea-gold-rgb) / .8)); }
.fm-ph .fm-cord { height: calc(var(--fm-l) * .5 + var(--fm-bot) * .3); }
.fm-cord:nth-child(1) { left: 22%; }
.fm-cord:nth-child(2) { right: 22%; }
.fm-slip { position: relative; width: 100%; overflow: hidden; text-align: left; background: rgb(203 180 142) url(${DIR}/slip.webp) center top / cover;
  padding: calc(var(--fm-l) * 1.5) calc(var(--fm-w) * .1) calc(var(--fm-l) * 1.25);
  box-shadow: 0 calc(var(--fm-w) * .05) calc(var(--fm-w) * .12) rgb(0 0 0 / .65), 0 0 2px rgb(0 0 0 / .8); }
.fm-slip::after { content: ''; position: absolute; inset: 0; pointer-events: none; mix-blend-mode: multiply;
  background: radial-gradient(120% 90% at 50% 0%, rgb(126 100 72 / .2), rgb(126 100 72 / .46)); }
.fm-slip > * { position: relative; z-index: 1; }
.fm-slip, .fm-slip .fm-motto, .fm-slip .fm-invite .fm-line, .fm-slip .fm-invite input { color: rgb(var(--fm-brown)); }
.fm-slip .fm-motto { font-size: 25px; line-height: calc(var(--fm-l) * 1.25); letter-spacing: .02em; }
.fm-slip .fm-hair { margin: var(--fm-l) 0; width: 100%; background: rgb(var(--fm-brown) / .5); }
.fm-slip .fm-invite .fm-label, .fm-slip .fm-invite .fm-acct, .fm-slip .fm-links { color: rgb(var(--fm-brown) / .8); }
.fm-slip .fm-invite form { width: 100%; }
.fm-slip .fm-invite input { border-bottom-color: rgb(var(--fm-brown) / .6); }
.fm-slip .fm-invite input::placeholder { color: rgb(var(--fm-brown) / .72); }
.fm-slip .fm-invite input:focus { border-bottom-color: rgb(var(--fm-rust)); }
.fm-slip .fm-invite button { color: rgb(var(--fm-rust)); }
.fm-slip .fm-invite button:hover, .fm-slip .fm-invite button:focus-visible { color: rgb(var(--fm-brown)); }
.fm-slip a { color: rgb(var(--fm-brown)); font-weight: 600; }
.fm-slip a:hover, .fm-slip a:focus-visible { color: rgb(var(--fm-rust)); }
.fm-slip .fm-links { margin-top: var(--fm-l); padding-top: calc(var(--fm-l) * .75); border-top: 1px solid rgb(var(--fm-brown) / .5); }

/* With motion reduced nothing is pinned or animated. Desktop: every character lit and every meaning shown.
   Phone: a character and its words change at once as it comes to the light. */
.fm-still .fm-track { height: auto; }
.fm-still .fm-dim { -webkit-mask-image: none; mask-image: none; opacity: .28; }
.fm-still .fm-pool { display: none; }
.fm-still .fm-stage { position: relative; }
.fm-still .fm-desk .fm-stage { height: calc(var(--fm-y0) + var(--fm-h) + var(--fm-bot) + var(--fm-tail)); min-height: 100vh; }
.fm-still .fm-over { transition: none; }
@media (prefers-reduced-motion: reduce) {
  .fm-motto > span, .fm-desk .fm-mean-in { opacity: 1 !important; transform: none !important; transition: none !important; }
  .fm-over { transition: none !important; }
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
const InkZi: React.FC<{ index: number; sheet: Sheet }> = ({ index, sheet }) => {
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
  const [x0, y0, x1, y1] = sheet.boxes[index];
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
// Phone: a character starts to be written as its middle passes this share of the window's height, and is done here.
const LIGHT_FROM = 0.57;
const LIGHT_TO = 0.39;
const smooth = (v: number) => v * v * (3 - 2 * v);
const panAt = (p: number) => {
  for (let k = 1; k < PAN.length; k++) if (p <= PAN[k][0]) { const [a, ya] = PAN[k - 1], [b, yb] = PAN[k]; return ya + ((yb - ya) * (p - a)) / (b - a); }
  return 1;
};

/** Lights the three characters from the scroll position. Each follows the scroll but never faster than a calm hand
 *  would write it, so a flick of the wheel still shows the strokes being laid. Desktop: a meaning arrives as its
 *  character starts and stays. Phone: a meaning is on the paper from when its character is written until the
 *  ghost under it starts to be written in its turn. */
function useLighting(root: React.RefObject<HTMLDivElement | null>, layout: Layout, sheet: Sheet, reduced: boolean) {
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const zis = Array.from(host.querySelectorAll<HTMLElement>('[data-zi]'));
    const means = Array.from(host.querySelectorAll<HTMLElement>('[data-mean]'));
    const track = host.querySelector<HTMLElement>('.fm-track');
    const phone = layout === 'phone';
    const cur = zis.map(() => 0);
    const mx = midX(sheet), my = midY(sheet);
    const said = new Map<string, string>();
    const say = (el: HTMLElement, key: string, name: string, v: string) => { if (said.get(key) !== v) { said.set(key, v); el.setAttribute(name, v); } };
    const put = (name: string, v: string) => { if (said.get(name) !== v) { said.set(name, v); host.style.setProperty(name, v); } };
    const apply = (want: number[]) => {
      zis.forEach((el, i) => painters.get(el)?.(cur[i]));
      const now = want[2] > 0.02 ? 2 : want[1] > 0.02 ? 1 : 0;
      means.forEach(el => {
        const i = Number(el.dataset.mean);
        const next = i < 2 ? Math.max(want[i + 1], cur[i + 1]) : 0;
        say(el, `on${i}`, 'data-on', String(phone ? cur[i] > 0.42 && next < 0.04 : reduced || want[i] > 0.03));
        say(el, `now${i}`, 'data-now', String(reduced || i === now));
      });
      // The lamp moves on as soon as the next character starts. On the phone it also takes in the words beneath.
      const f = clamp(cur[1] * 5) + clamp(cur[2] * 5);
      const at = (v: number[]) => (f <= 1 ? v[0] + (v[1] - v[0]) * smooth(f) : v[1] + (v[2] - v[1]) * smooth(f - 1));
      put('--fm-spot-x', `${at(mx).toFixed(2)}%`);
      put('--fm-spot-y', `${(at(my) + (phone ? 4.5 : 0)).toFixed(2)}%`);
      put('--fm-spot-a', clamp(cur[0] * 5).toFixed(3));
    };
    if (reduced && !phone) {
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
      if (phone) {
        const want = zis.map(el => {
          const r = el.getBoundingClientRect();
          return clamp((LIGHT_FROM - (r.top + r.height / 2) / vh) / (LIGHT_FROM - LIGHT_TO));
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
      // With motion reduced a character is simply lit or not.
      cur.forEach((c, i) => { cur[i] = reduced ? (want[i] >= 0.5 ? 1 : 0) : c + clamp(want[i] - c, -dt * 0.62, dt * 0.62); });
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
const Paper: React.FC<{ src: string; srcSet?: string; sheet: Sheet; children?: React.ReactNode }> = ({ src, srcSet, sheet, children }) => (
  <div className="fm-sheet">
    <img alt="" src={src} srcSet={srcSet} sizes={srcSet ? '33vw' : undefined} />
    {FACETS.map((c, i) => <InkZi key={c.zi} index={i} sheet={sheet} />)}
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

/** One meaning in ink on the paper, just under its character and over the ghost of the next: the word with its
 *  sound on the same baseline, then what it holds. */
const InkMeaning: React.FC<{ index: number; sheet: Sheet }> = ({ index, sheet }) => (
  <div className="fm-over" data-mean={index} data-on="false" data-now="false" style={{ top: `${((sheet.boxes[index][3] + 4) / sheet.h) * 100}%` }}>
    <span aria-hidden className="fm-veil" />
    <div className="fm-ink">
      <h3><span>{FACETS[index].title}</span><span className="fm-say">jiā</span></h3>
      <p>{FACETS[index].text}</p>
    </div>
  </div>
);

/** The closing inscription: it rises, one sentence after another, the first time it is seen. */
const Motto: React.FC<{ className?: string }> = ({ className = '' }) => {
  const ref = useRef<HTMLParagraphElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <p ref={ref} className={`fm-motto ${className} ${seen ? 'fm-in' : ''}`}>{MOTTO.map(m => <span key={m}>{m}</span>)}</p>;
};

/** The invitation: stay connected, the line, the email, the account. */
const Invite: React.FC = () => (
  <div className="fm-invite">
    <p className="fm-sc fm-label">stay connected</p>
    <p className="fm-line">it&apos;s nothing without you</p>
    <form onSubmit={e => e.preventDefault()}>
      <input type="email" placeholder="your email" aria-label="Email address" />
      <button type="submit" aria-label="Subscribe" className="tap-target">join</button>
    </form>
    <p className="fm-acct">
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
/** The six links: one line with points between, two columns in the display face, or a grid of small capitals. */
const Links: React.FC<{ as: 'line' | 'cols' | 'grid' }> = ({ as }) => (
  <nav aria-label="More from Teajia" className={`fm-links fm-links-${as} ${as === 'cols' ? '' : 'fm-sc'}`}>
    {LINKS.map((l, i) => (
      <React.Fragment key={l.label}>
        {as === 'line' && i > 0 && i !== 3 && <span aria-hidden>·</span>}
        {as === 'line' && i === 3 && <span aria-hidden className="fm-brk">·</span>}
        {l.to ? <Link to={l.to} className="py-1">{l.label}</Link> : <a href={l.href} className="py-1">{l.label}</a>}
      </React.Fragment>
    ))}
  </nav>
);

/** The scroll's ending, under its bottom roller. */
const Ending: React.FC<{ foot: Foot }> = ({ foot }) => (
  <div className="fm-end pb-nav-gap-lg">
    {foot === 'a' && (
      <footer className="fm-foot fm-foot-a">
        <Motto className="fm-one" />
        <span aria-hidden className="fm-hair" />
        <Invite />
        <Links as="line" />
      </footer>
    )}
    {foot === 'b' && (
      <footer className="fm-foot fm-foot-b">
        <div aria-hidden className="fm-seal">
          <span className="fm-hair" />
          {[[173, 132], [151, 132], [138, 132]].map(([w, h], i) => (
            <i key={i} style={{ width: (27 * w) / h, '--fm-g': `url(${DIR}/glyph-${i + 1}.png)` } as React.CSSProperties} />
          ))}
          <span className="fm-hair" />
        </div>
        <Motto className="fm-one" />
        <div className="fm-cols">
          <Invite />
          <span aria-hidden className="fm-rule" />
          <Links as="cols" />
        </div>
      </footer>
    )}
    {foot === 'c' && (
      <footer className="fm-foot fm-foot-c">
        <span aria-hidden className="fm-cord" />
        <span aria-hidden className="fm-cord" />
        <div className="fm-slip">
          <Motto />
          <span aria-hidden className="fm-hair" />
          <Invite />
          <Links as="grid" />
        </div>
      </footer>
    )}
  </div>
);

/* ── Desktop ── */
const Desktop: React.FC<{ foot: Foot }> = ({ foot }) => (
  <div className="fm-desk">
    <div className="fm-track">
      <div className="fm-stage">
        <div className="fm-scroll">
          <span aria-hidden className="fm-halo" />
          <CapTop />
          <CapBottom />
          <Paper src={`${DIR}/scroll-unlit.webp`} srcSet={`${DIR}/scroll-unlit-406.webp 406w, ${DIR}/scroll-unlit.webp 812w`} sheet={NARROW} />
          <div className="fm-rail">{FACETS.map((c, i) => <WallMeaning key={c.zi} index={i} sheet={NARROW} />)}</div>
        </div>
        <House />
      </div>
    </div>
    <Ending foot={foot} />
  </div>
);

/* ── Phone ── */
const Phone: React.FC<{ foot: Foot }> = ({ foot }) => (
  <div className="fm-ph">
    <House />
    <div className="fm-scroll">
      <span aria-hidden className="fm-halo" />
      <CapTop />
      <CapBottom />
      <Paper src={`${DIR}/scroll-long.webp`} sheet={LONG}>
        {FACETS.map((c, i) => <InkMeaning key={c.zi} index={i} sheet={LONG} />)}
      </Paper>
    </div>
    <Ending foot={foot} />
  </div>
);

const readFoot = (): Foot => {
  const f = new URLSearchParams(window.location.search).get('foot');
  return f === 'b' || f === 'c' ? f : 'a';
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
  const foot = readFoot();
  const root = useRef<HTMLDivElement>(null);
  useLighting(root, layout, wide ? NARROW : LONG, reduced);
  return (
    // The app's page padding is undone so the section runs edge to edge, as it does on the home page.
    <div className="fm-root min-h-screen bg-tea-bg lining-nums -mx-4 -mb-[calc(2rem+80px)] md:-mx-6 lg:-mr-10 lg:-mb-8 lg:ml-[calc(-1*var(--teajia-sidebar-w)-2.5rem)]">
      <style>{CSS}</style>
      <section aria-label="The house" data-foot={foot} data-layout={layout}>
        <div ref={root} key={layout} className={`fm-wall ${reduced ? 'fm-still' : ''}`} style={{ overflow: 'clip' }}>
          {layout === 'desk' ? <Desktop foot={foot} /> : <Phone foot={foot} />}
          <div aria-hidden className="fm-grain z-20" />
        </div>
      </section>
    </div>
  );
};

export default FooterMeaningPreview;
