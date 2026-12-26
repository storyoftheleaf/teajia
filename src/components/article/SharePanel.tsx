import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DbArticle } from '../../admin/types';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { usePublicationChecking } from '../../pages/read/PublicationCheck';
import { focusArticleTarget } from '../../pages/read/articleReturnLink';

// All the panel reads from an article. The hand-built Read pieces have no
// DbArticle row, so they pass just these fields.
export type ShareArticle = Pick<DbArticle, 'id' | 'title' | 'subtitle' | 'slug'> & {
  /** The small line at the top of the card. Defaults to the magazine's. */
  kicker?: string;
  /** One object from the story, set small on the cover card. Same-origin path. */
  image?: string;
  /** The person's own line for the cover card; '==phrase==' is set in bronze. */
  line?: { text: string; who?: string };
  /** A tea's framed name, as its page opens (Folio): the card becomes the tea's
   *  photo with this plate resting on its lower part (Adrian, 2026-12-20, look C). */
  plate?: { kind?: string; pinyin?: string; chinese?: string; year?: string };
};

// Restored from MagazinePageReader (commit 3dae784^). Adapted to the new
// Page model in src/pages/ArticlePage.tsx and the DbArticle type. Behaviour
// preserved: per-page or whole-article scope, 4:5 poster preview, native
// Web Share Level 2 with image fallback, copy-link / save-image / SMS /
// Instagram / X / email destinations.

const T = {
  bg: 'var(--tea-bg)',
  text: 'var(--tea-text)',
  textSec: 'var(--tea-text-sec)',
  textDim: 'var(--tea-text-dim)',
  gold: 'var(--tea-gold)',
  border: 'var(--tea-border)',
  display: 'var(--font-display)',
  body: 'var(--font-body)',
  ui: 'var(--font-sans)',
  mono: 'var(--font-mono)',
} as const;

const labelStyle: React.CSSProperties = {
  fontFamily: T.ui, fontSize: 'var(--fs-ui-10)', fontWeight: 400,
  letterSpacing: '0.22em', textTransform: 'uppercase', color: T.textSec,
};

// Mirror of the Page union from ArticlePage.tsx, duplicated locally to keep
// the share module independent. Only the kinds the composer cares about need
// fields; everything else falls through to the cover composition.
export type SharePage =
  | { kind: 'cover'; title: string; subtitle?: string }
  | { kind: 'masthead'; intro: string }
  | { kind: 'colophon'; title: string }
  | { kind: 'end'; title: string }
  | { kind: 'body'; head: string; paragraphs: string[] }
  | { kind: 'section'; title: string; numeral: string }
  | { kind: 'quote'; text: string; attribution?: string }
  | { kind: 'image'; caption?: string; alt: string }
  | { kind: 'paragraph_styled'; text: string }
  | { kind: 'block_cover'; title: string; subtitle?: string; kicker?: string }
  | { kind: 'block_chapter'; title: string; subtitle?: string; number?: string }
  | { kind: 'qa'; items: Array<{ q: string; a: string }> }
  | { kind: 'pull_sidebar'; body: string; sidebar: string }
  | { kind: 'epilogue'; text: string; signature?: string }
  | { kind: 'stat'; value: string; label: string; context?: string }
  | { kind: 'definition'; term: string; body: string }
  | { kind: 'recipe'; title: string; ingredients: string[]; steps: string[] }
  | { kind: 'tasting_notes'; items: Array<{ label: string; note: string }> }
  | { kind: 'poem'; text: string }
  | { kind: 'map'; caption?: string }
  | { kind: 'list'; title?: string; items: string[] }
  | { kind: 'embed'; caption?: string; description?: string }
  | { kind: 'back_matter'; lines: string[] }
  | { kind: string; [k: string]: unknown }; // catch-all

// ─── Composition model ───────────────────────────────────────────────────────

type ShareComposition =
  | { type: 'quote'; content: string; footer?: string }
  | { type: 'passage'; head: string; text?: string }
  | { type: 'qa'; head: string; qa?: { q: string; a: string } }
  | { type: 'cover'; title: string; subtitle?: string };

function compositionForPage(page: SharePage | null, article: ShareArticle): ShareComposition {
  if (!page) return { type: 'cover', title: article.title, subtitle: article.subtitle ?? undefined };
  const k = page.kind;

  if (k === 'cover' || k === 'masthead' || k === 'colophon' || k === 'end' || k === 'back_matter') {
    return { type: 'cover', title: article.title, subtitle: article.subtitle ?? undefined };
  }
  if (k === 'quote' && (page as any).text) {
    return { type: 'quote', content: String((page as any).text), footer: (page as any).attribution };
  }
  if (k === 'pull_sidebar') {
    const body = (page as any).body ?? (page as any).sidebar;
    if (body) return { type: 'quote', content: String(body) };
  }
  if (k === 'qa' && Array.isArray((page as any).items) && (page as any).items.length) {
    return { type: 'qa', head: 'In Conversation', qa: (page as any).items[0] };
  }
  if (k === 'body') {
    const paragraphs = (page as any).paragraphs as string[] | undefined;
    return { type: 'passage', head: (page as any).head ?? article.title, text: paragraphs?.[0] };
  }
  if (k === 'epilogue') {
    return { type: 'passage', head: 'Coda', text: (page as any).text };
  }
  if (k === 'section' || k === 'block_chapter') {
    return { type: 'passage', head: (page as any).title ?? '', text: (page as any).subtitle };
  }
  if (k === 'block_cover') {
    return { type: 'cover', title: (page as any).title ?? article.title, subtitle: (page as any).subtitle ?? (page as any).kicker };
  }
  if (k === 'paragraph_styled') {
    return { type: 'passage', head: article.title, text: (page as any).text };
  }
  if (k === 'stat') {
    return { type: 'passage', head: (page as any).value ?? '', text: (page as any).label };
  }
  if (k === 'definition') {
    return { type: 'passage', head: (page as any).term ?? '', text: (page as any).body };
  }
  if (k === 'recipe') {
    const step = Array.isArray(page.steps) ? page.steps[0] : undefined;
    const ingredient = Array.isArray(page.ingredients) ? page.ingredients[0] : undefined;
    const head = typeof page.title === 'string' && page.title ? page.title : 'Recipe';
    return { type: 'passage', head, text: typeof step === 'string' ? step : typeof ingredient === 'string' ? ingredient : undefined };
  }
  if (k === 'tasting_notes') {
    const items = (page as any).items as Array<{ label: string; note: string }> | undefined;
    if (items?.length) return { type: 'passage', head: items[0].label, text: items[0].note };
  }
  if (k === 'poem') {
    return { type: 'quote', content: String((page as any).text ?? '') };
  }
  if (k === 'list') {
    const items: string[] = (page as any).items ?? [];
    return { type: 'passage', head: (page as any).title ?? '', text: items.join(' · ') };
  }
  if (k === 'embed') {
    return { type: 'passage', head: (page as any).caption ?? '', text: (page as any).description };
  }
  if (k === 'image') {
    return { type: 'passage', head: '', text: (page as any).caption ?? (page as any).alt };
  }
  return { type: 'cover', title: article.title, subtitle: article.subtitle ?? undefined };
}

function shortPageLabel(page: SharePage | null): string {
  if (!page) return '—';
  const k = page.kind;
  if (k === 'cover') return 'Cover';
  if (k === 'masthead') return 'Letter before you begin';
  if (k === 'colophon') return 'Colophon';
  if (k === 'end') return 'End of story';
  if (k === 'section' || k === 'block_chapter') {
    const numeral = (page as any).numeral ?? (page as any).number;
    const title = (page as any).title ?? '';
    return numeral ? `${numeral} · ${title}` : title || k;
  }
  if (k === 'quote' && (page as any).text) return '“' + truncate(String((page as any).text), 32) + '”';
  if (k === 'body') return (page as any).head ?? 'Reading';
  if (k === 'qa') return 'In Conversation';
  if (k === 'recipe') return (page as any).title ?? 'Recipe';
  if (k === 'definition') return (page as any).term ?? 'Definition';
  if (k === 'stat') return (page as any).label ?? 'Stat';
  if (k === 'tasting_notes') return 'Tasting notes';
  if (k === 'image') return (page as any).caption ?? 'Plate';
  return k;
}

type Run = { text: string; hi: boolean };

/** Words of a line, each marked whether it sits inside '==…==' (the phrase the article sets in bronze). */
function markedWords(text: string): Run[] {
  const out: Run[] = [];
  text.split('==').forEach((part, i) => {
    for (const w of part.split(/\s+/).filter(Boolean)) out.push({ text: w, hi: i % 2 === 1 });
  });
  return out;
}

function wrapWords(ctx: CanvasRenderingContext2D, words: Run[], maxWidth: number): Run[][] {
  const lines: Run[][] = [];
  let line: Run[] = [];
  const measure = (text: string) => ctx.measureText(text).width;

  for (const word of words) {
    if (line.length && measure([...line, word].map(run => run.text).join(' ')) > maxWidth) {
      lines.push(line);
      line = [];
    }
    if (measure(word.text) <= maxWidth) {
      line.push(word);
      continue;
    }

    // Canvas does not wrap a long token. Break it at a measured character
    // boundary, preserving its text and highlight across lines.
    let fragment = '';
    for (const character of word.text) {
      if (fragment && measure(fragment + character) > maxWidth) {
        lines.push([{ ...word, text: fragment }]);
        fragment = '';
      }
      fragment += character;
    }
    if (fragment) line.push({ ...word, text: fragment });
  }
  if (line.length) lines.push(line);
  return lines;
}

function drawMarked(ctx: CanvasRenderingContext2D, line: Run[], x: number, y: number, centred: boolean, ink: string, accent: string) {
  const space = ctx.measureText(' ').width;
  const total = ctx.measureText(line.map((w) => w.text).join(' ')).width;
  let cx = centred ? x - total / 2 : x;
  const align = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const w of line) {
    ctx.fillStyle = w.hi ? accent : ink;
    ctx.fillText(w.text, cx, y);
    cx += ctx.measureText(w.text).width + space;
  }
  ctx.textAlign = align;
}

const SHARE_IMAGE_WAIT_MS = 5000;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const finish = (result: HTMLImageElement | null) => {
      clearTimeout(timeout);
      img.onload = null;
      img.onerror = null;
      if (!result) img.removeAttribute('src');
      resolve(result);
    };
    const timeout = setTimeout(() => finish(null), SHARE_IMAGE_WAIT_MS);
    img.crossOrigin = 'anonymous';
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
}

function truncate(s: string, n: number): string {
  if (!s) return '';
  return s.length > n ? s.slice(0, n - 1).trim() + '…' : s;
}

// ─── Canvas poster ────────────────────────────────────────────────────────────

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean).map(word => ({ text: word, hi: false }));
  return wrapWords(ctx, words, maxWidth).map(line => line.map(word => word.text).join(' '));
}

/** 'portrait' is the 4:5 card a reader saves or sends; 'landscape' is the 1200×630 picture a chat app shows under a pasted link. */
export type ShareCardFormat = 'portrait' | 'landscape';

/**
 * A tea's card: its photo fills the card in true colour, darkening only toward
 * the foot so the framed name can rest there, drawn like the tea page's Folio
 * top: the type and the year cut into the frame line, the name, its pinyin in
 * capitals, the characters faint, and the wordmark under it.
 */
async function renderPlateCard(article: ShareArticle, format: ShareCardFormat): Promise<HTMLCanvasElement> {
  const plate = article.plate ?? {};
  const wide = format === 'landscape';
  const W = wide ? 1200 : 800, H = wide ? 630 : 1000;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const root = getComputedStyle(document.documentElement);
  const bg = root.getPropertyValue('--tea-bg').trim();
  const text = root.getPropertyValue('--tea-text').trim();
  const gold = root.getPropertyValue('--tea-gold').trim();
  const bgRgb = (root.getPropertyValue('--tea-bg-rgb').trim() || '29 27 24').replace(/\s+/g, ', ');
  const shade = (a: number) => `rgba(${bgRgb}, ${a})`;
  const ledgerRgb = (root.getPropertyValue('--tea-ledger-rgb').trim() || '46 39 32').replace(/\s+/g, ', ');
  const goldLight = root.getPropertyValue('--tea-gold-lt').trim() || gold;
  const displayFam = root.getPropertyValue('--font-display').trim() || "'Cormorant Garamond', Georgia, serif";
  const sansFam = root.getPropertyValue('--font-sans').trim() || "'Plus Jakarta Sans', system-ui, sans-serif";
  const spaced = (px: string) => { if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = px; };

  await Promise.all([
    document.fonts.load(`400 56px ${displayFam}`, article.title),
    document.fonts.load(`500 18px ${sansFam}`, 'ABC'),
    plate.chinese ? document.fonts.load(`400 26px ${displayFam}`, plate.chinese) : Promise.resolve([]),
  ]).catch(() => undefined);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const photo = article.image ? await loadImage(article.image) : null;
  if (photo) {
    // Cover the card, centred: the photo is never stretched or re-lit.
    const sc = Math.max(W / photo.naturalWidth, H / photo.naturalHeight);
    const pw = photo.naturalWidth * sc, ph = photo.naturalHeight * sc;
    ctx.drawImage(photo, (W - pw) / 2, (H - ph) / 2, pw, ph);
    const fade = ctx.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0.35, shade(0));
    fade.addColorStop(0.72, shade(0.6));
    fade.addColorStop(1, shade(0.85));
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, H);
  }

  // The plate: measured first, then set above the wordmark.
  const PAD = wide ? 64 : 44;
  const boxW = W - PAD * 2;
  const inner = boxW - 56;
  ctx.font = `400 ${wide ? 50 : 56}px ${displayFam}`;
  const allTitle = wrapText(ctx, article.title, inner);
  const titleLines = allTitle.slice(0, 2);
  if (allTitle.length > 2) titleLines[1] = truncate(titleLines[1] + ' ' + allTitle[2], Math.max(8, titleLines[1].length));
  const titleSize = wide ? 50 : 56, titleLh = Math.round(titleSize * 1.1);
  ctx.font = `500 ${wide ? 17 : 18}px ${sansFam}`;
  spaced('3px');
  const pinyinAll = plate.pinyin ? wrapText(ctx, plate.pinyin.toUpperCase(), inner) : [];
  const pinyinLines = pinyinAll.slice(0, 2);
  if (pinyinAll.length > 2) pinyinLines[1] = truncate(pinyinLines[1] + ' ' + pinyinAll[2], Math.max(8, pinyinLines[1].length));
  spaced('0px');
  const pinyinLh = 30;
  const chinese = plate.chinese ? Array.from(plate.chinese.replace(/\s+/g, '')).slice(0, Math.floor(inner / 40)).join('') : '';
  const boxH = 48 + titleLines.length * titleLh + (pinyinLines.length ? 16 + pinyinLines.length * pinyinLh : 0) + (chinese ? 46 : 0) + 40;
  const markH = wide ? 28 : 32;
  const boxBottom = H - PAD - markH - 28;
  const boxTop = boxBottom - boxH;
  const cx = W / 2;

  // A see-through brown behind the name, like the tea page's plate (Adrian, 2026-12-20): the leaves still show.
  ctx.fillStyle = `rgba(${ledgerRgb}, 0.62)`;
  ctx.fillRect(PAD, boxTop, W - PAD * 2, boxH);

  // The frame line, broken where the type and the year cut into it.
  ctx.font = `500 ${wide ? 17 : 18}px ${sansFam}`;
  spaced('3px');
  const kind = plate.kind ? plate.kind.toUpperCase() : '';
  const year = plate.year ? plate.year.toUpperCase() : '';
  const kindW = kind ? ctx.measureText(kind).width : 0;
  const yearW = year ? ctx.measureText(year).width : 0;
  const L = PAD, R = W - PAD, gap = 12, inset = 26;
  ctx.strokeStyle = gold;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.5;
  const seg = (x1: number, y1: number, x2: number, y2: number) => { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); };
  ctx.beginPath();
  if (kind) { seg(L, boxTop, L + inset - gap, boxTop); seg(L + inset + kindW + gap, boxTop, R, boxTop); } else seg(L, boxTop, R, boxTop);
  if (year) { seg(L, boxBottom, R - inset - yearW - gap, boxBottom); seg(R - inset + gap, boxBottom, R, boxBottom); } else seg(L, boxBottom, R, boxBottom);
  seg(L, boxTop, L, boxBottom);
  seg(R, boxTop, R, boxBottom);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if (kind) { ctx.fillStyle = gold; ctx.fillText(kind, L + inset, boxTop + 1); }
  if (year) { ctx.fillStyle = goldLight; ctx.fillText(year, R - inset - yearW, boxBottom + 1); }
  spaced('0px');
  ctx.textBaseline = 'alphabetic';

  ctx.textAlign = 'center';
  let y = boxTop + 48;
  ctx.font = `400 ${titleSize}px ${displayFam}`;
  ctx.fillStyle = text;
  for (const l of titleLines) { y += titleLh; ctx.fillText(l, cx, y - titleLh * 0.22); }
  if (pinyinLines.length) {
    y += 16;
    ctx.font = `500 ${wide ? 17 : 18}px ${sansFam}`;
    spaced('3px');
    ctx.fillStyle = goldLight;
    for (const l of pinyinLines) { y += pinyinLh; ctx.fillText(l, cx, y - 8); }
    spaced('0px');
  }
  if (chinese) {
    y += 46;
    ctx.font = `400 26px ${displayFam}, serif`;
    spaced('14px');
    ctx.fillStyle = text;
    ctx.globalAlpha = 0.22;
    ctx.fillText(chinese, cx + 7, y - 10);
    ctx.globalAlpha = 1;
    spaced('0px');
  }

  // The wordmark, in the site's gold.
  const mark = await loadImage('/logos/wordmark.svg');
  if (mark) {
    const mw = Math.round(markH * (mark.naturalWidth / mark.naturalHeight || 2.5));
    const tint = document.createElement('canvas');
    tint.width = mw * 2; tint.height = markH * 2;
    const t = tint.getContext('2d')!;
    t.drawImage(mark, 0, 0, tint.width, tint.height);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = gold;
    t.fillRect(0, 0, tint.width, tint.height);
    ctx.drawImage(tint, cx - mw / 2, H - PAD - markH, mw, markH);
  } else {
    ctx.font = `400 22px ${displayFam}`;
    ctx.fillStyle = gold;
    ctx.fillText('teajia', cx, H - PAD - 6);
  }
  ctx.textAlign = 'left';
  return canvas;
}

async function renderPosterToCanvas(comp: ShareComposition, article: ShareArticle, format: ShareCardFormat = 'portrait'): Promise<HTMLCanvasElement> {
  await document.fonts.ready;
  if (article.plate && comp.type === 'cover') return renderPlateCard(article, format);
  const wide = format === 'landscape';
  const W = wide ? 1200 : 800, H = wide ? 630 : 1000, PAD = 52;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const root = getComputedStyle(document.documentElement);
  const C = {
    bg:      root.getPropertyValue('--tea-bg').trim()       || '#18130e',
    text:    root.getPropertyValue('--tea-text').trim()     || '#ede4d6',
    textSec: root.getPropertyValue('--tea-text-sec').trim() || '#b5a79a',
    textDim: root.getPropertyValue('--tea-text-dim').trim() || '#7a6e66',
    gold:    root.getPropertyValue('--tea-gold').trim()     || '#b8924e',
  };
  const displayFam = root.getPropertyValue('--font-display').trim() || "'Cormorant Garamond', Georgia, serif";
  const bodyFam    = root.getPropertyValue('--font-body').trim()    || "'Lora', serif";
  const monoFam    = root.getPropertyValue('--font-mono').trim()    || "'Lora', Georgia, serif";

  const setDisplay = (size: number, style = 'normal') => { ctx.font = `${style} 400 ${size}px ${displayFam}`; };
  const setBody    = (size: number, style = 'normal') => { ctx.font = `${style} 400 ${size}px ${bodyFam}`; };
  const setMono    = (size: number)                   => { ctx.font = `400 ${size}px ${monoFam}`; };

  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  const spaced = (px: string) => { if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = px; };
  setMono(13);
  spaced('3px');
  ctx.fillStyle = C.gold;
  ctx.textAlign = 'left';
  ctx.fillText((article.kicker ?? 'Teajia · Journal').toUpperCase(), PAD, PAD + 14);
  spaced('0px');

  const bodyTop = PAD + 60;
  const bodyW   = W - PAD * 2;

  if (comp.type === 'cover') {
    // One object from the story, set small with room around it, and the
    // person's own line under it. With no object the line carries the card on
    // its own; with no line either, the title does.
    const photo = article.image ? await loadImage(article.image) : null;
    const line = article.line;
    const top = PAD + 40, bottom = H - PAD - 44 - 30;
    const under = line ? line.who : comp.subtitle;
    // Wide, the object stands at the left and the words sit beside it; tall,
    // the object sits above and the words are centred under it.
    const beside = wide && !!photo;
    let pw = 0, ph = 0;
    if (photo) {
      const maxW = beside ? 360 : 300;
      const maxH = beside ? bottom - top : (line ? 400 : 500);
      const sc = Math.min(maxW / photo.naturalWidth, maxH / photo.naturalHeight);
      pw = Math.round(photo.naturalWidth * sc); ph = Math.round(photo.naturalHeight * sc);
    }
    const textX = beside ? PAD + 24 + pw + 64 : PAD;
    const textW = beside ? W - PAD - textX : bodyW;
    const centred = !!photo && !beside;
    const x = centred ? W / 2 : textX;
    const size = line ? (photo ? 46 : (wide ? 60 : 70)) : (photo ? 54 : (wide ? 66 : 76));
    const lh = Math.round(size * 1.08);
    setDisplay(size);
    const text = line ? line.text : truncate(comp.title, 60);
    const shown = wrapWords(ctx, markedWords(text), textW).slice(0, photo || wide ? 3 : 5);
    setBody(19, 'italic');
    const underLines = under ? wrapText(ctx, truncate(under, 120), textW * (beside ? 1 : 0.85)).slice(0, wide ? 2 : 3) : [];
    const gap = 56;
    const wordsH = shown.length * lh + (underLines.length ? 18 + underLines.length * 28 : 0);
    // Measure first, then set everything in the middle of the space between
    // the kicker and the closing rule.
    let y: number;
    if (beside && photo) {
      ctx.drawImage(photo, PAD + 24, Math.round(top + (bottom - top - ph) / 2), pw, ph);
      y = Math.round(top + Math.max(0, (bottom - top - wordsH) / 2));
    } else {
      const blockH = (photo ? ph + gap : 0) + wordsH;
      y = Math.round(top + Math.max(0, (bottom - top - blockH) / 2));
      if (photo) { ctx.drawImage(photo, Math.round((W - pw) / 2), y, pw, ph); y += ph + gap; }
    }
    ctx.textAlign = centred ? 'center' : 'left';
    setDisplay(size);
    for (const l of shown) { drawMarked(ctx, l, x, y + size * 0.8, centred, C.text, C.gold); y += lh; }
    if (underLines.length) {
      setBody(19, 'italic');
      ctx.fillStyle = C.textSec;
      y += 18;
      for (const u of underLines) { ctx.fillText(u, x, y + 10); y += 28; }
    }
    ctx.textAlign = 'left';
  } else if (comp.type === 'quote') {
    setDisplay(180, 'italic');
    ctx.fillStyle = C.gold;
    ctx.globalAlpha = 0.38;
    ctx.fillText('“', PAD - 10, bodyTop + 80);
    ctx.globalAlpha = 1;
    setDisplay(26, 'italic');
    ctx.fillStyle = C.text;
    const qLines = wrapText(ctx, truncate(comp.content, 160), bodyW);
    const lineH = 38;
    const midY = bodyTop + (H - PAD - 120 - bodyTop) / 2;
    let y = midY - (qLines.length * lineH) / 2;
    for (const line of qLines) { ctx.fillText(line, PAD, y); y += lineH; }
    ctx.fillStyle = C.gold;
    ctx.fillRect(PAD, y + 20, 40, 1);
    setBody(15, 'italic');
    ctx.fillStyle = C.textSec;
    ctx.fillText(article.title, PAD, y + 46);
  } else if (comp.type === 'passage') {
    setDisplay(32, 'italic');
    ctx.fillStyle = C.text;
    const headLines = wrapText(ctx, truncate(comp.head, 60), bodyW);
    let y = bodyTop + 50;
    for (const line of headLines) { ctx.fillText(line, PAD, y); y += 42; }
    y += 14;
    if (comp.text) {
      setBody(17);
      ctx.fillStyle = C.textSec;
      const bodyLines = wrapText(ctx, truncate(comp.text, 210), bodyW);
      for (const line of bodyLines.slice(0, 9)) { ctx.fillText(line, PAD, y); y += 27; }
    }
  } else if (comp.type === 'qa') {
    setDisplay(26, 'italic');
    ctx.fillStyle = C.text;
    const headLines = wrapText(ctx, truncate(comp.head, 48), bodyW);
    let y = bodyTop + 50;
    for (const line of headLines) { ctx.fillText(line, PAD, y); y += 34; }
    y += 20;
    if (comp.qa) {
      setBody(16, 'italic');
      ctx.fillStyle = C.gold;
      const qLines = wrapText(ctx, `Q. ${truncate(comp.qa.q, 100)}`, bodyW);
      for (const line of qLines.slice(0, 4)) { ctx.fillText(line, PAD, y); y += 25; }
      y += 14;
      setBody(16);
      ctx.fillStyle = C.textSec;
      const aLines = wrapText(ctx, `A. ${truncate(comp.qa.a, 180)}`, bodyW);
      for (const line of aLines.slice(0, 7)) { ctx.fillText(line, PAD, y); y += 25; }
    }
  }

  // The title closes the card, unless the card already is the title.
  const btmY = H - PAD - 44;
  ctx.strokeStyle = 'rgba(184,146,78,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(PAD, btmY); ctx.lineTo(W - PAD, btmY); ctx.stroke();
  if (!(comp.type === 'cover' && !article.line)) {
    setDisplay(24);
    ctx.fillStyle = C.text;
    ctx.fillText(truncate(article.title, 44), PAD, btmY + 34);
  }
  setMono(13);
  spaced('2px');
  ctx.fillStyle = C.textDim;
  ctx.textAlign = 'right';
  ctx.fillText('teajia.com', W - PAD, btmY + 34);
  ctx.textAlign = 'left';
  spaced('0px');

  return canvas;
}

function ShareTab({ active, disabled, onClick, label, sub }: { active: boolean; disabled?: boolean; onClick: () => void; label: string; sub: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      style={{
        flex: 1, minWidth: 0, textAlign: 'left', padding: '12px 2px 14px',
        marginBottom: -1,
        opacity: disabled ? 0.35 : 1,
        display: 'flex', flexDirection: 'column', gap: 4,
        background: 'none', border: 'none', borderBottom: active ? `1px solid ${T.gold}` : '1px solid transparent',
        cursor: disabled ? 'default' : 'pointer', font: 'inherit',
      } as React.CSSProperties}
    >
      <span style={{ ...labelStyle, color: active ? T.gold : T.textSec }}>{label}</span>
      <span style={{ fontFamily: T.display, fontStyle: 'italic', fontSize: 15, color: T.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{sub}</span>
    </button>
  );
}

// Four choices to a row. Under 376px the words and the gaps draw closer, so the
// fourth is never cut off at the edge of a small phone, even in the wider
// letters a phone shows until the site's own have loaded.
const DEST_GAP = 'clamp(2px, calc(2px + (100vw - 320px) * 0.072), 6px)';
const DEST_TRACKING = 'clamp(0.02em, calc((100vw - 320px) * 0.033), 0.16em)';

function ShareDest({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
        padding: '12px 4px', border: `1px solid ${T.border}`, borderRadius: 3,
        background: 'transparent',
        cursor: onClick ? 'pointer' : 'default', font: 'inherit',
        transition: 'border-color 0.15s, background 0.15s',
      }}
    >
      <span style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.text }}>{icon}</span>
      <span style={{ ...labelStyle, fontSize: 'var(--fs-ui-9)', letterSpacing: DEST_TRACKING, color: T.textSec, whiteSpace: 'nowrap' }}>{label}</span>
    </button>
  );
}

const IcCopy = () => <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M5 4V2.5A1.5 1.5 0 016.5 1h7A1.5 1.5 0 0115 2.5v7A1.5 1.5 0 0113.5 11H12M2.5 5h7A1.5 1.5 0 0111 6.5v7A1.5 1.5 0 019.5 15h-7A1.5 1.5 0 011 13.5v-7A1.5 1.5 0 012.5 5z" stroke="currentColor" strokeWidth="1.1"/></svg>;
const IcSave = () => <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M8 2v9M8 11l-3-3M8 11l3-3M3 13h10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const IcMsg  = () => <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M2 4a2 2 0 012-2h8a2 2 0 012 2v6a2 2 0 01-2 2H7l-3 3v-3a2 2 0 01-2-2V4z" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round"/></svg>;
const IcMore = () => <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><circle cx="3" cy="8" r="1.2" fill="currentColor"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/><circle cx="13" cy="8" r="1.2" fill="currentColor"/></svg>;
const IcIG   = () => <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><rect x="2" y="2" width="12" height="12" rx="3" stroke="currentColor" strokeWidth="1.1"/><circle cx="8" cy="8" r="2.8" stroke="currentColor" strokeWidth="1.1"/><circle cx="11.6" cy="4.4" r="0.7" fill="currentColor"/></svg>;
const IcX    = () => <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/></svg>;
const IcMail = () => <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><rect x="2" y="3.5" width="12" height="9" rx="1" stroke="currentColor" strokeWidth="1.1"/><path d="M2.5 4.5l5.5 4 5.5-4" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round"/></svg>;

export interface SharePanelProps {
  page: SharePage | null;
  article: ShareArticle;
  onClose: () => void;
  returnFocusTo?: HTMLElement | null;
  /** What is shared, when it is not this page's own address (a tea, a collection, a sit). */
  url?: string;
  /** Something other than a piece of Read: no "This page" and "The article", and the words name Teajia. */
  notAPiece?: boolean;
}

/**
 * The article's cover card as an image, outside the sheet: the phone's one-tap
 * share attaches it, and the preview script saves the wide one as the picture
 * a chat app shows under a pasted link. One drawing, so all three match.
 */
export async function renderShareCard(article: ShareArticle, format: ShareCardFormat = 'portrait'): Promise<Blob | null> {
  const canvas = await renderPosterToCanvas({ type: 'cover', title: article.title, subtitle: article.subtitle ?? undefined }, article, format);
  return new Promise((res) => canvas.toBlob(res, format === 'landscape' ? 'image/jpeg' : 'image/png', 0.9));
}

export function SharePanel({ page, article, onClose, returnFocusTo, url, notAPiece = false }: SharePanelProps) {
  const dialogRef = useFocusTrap<HTMLDivElement>(true);
  const checking = usePublicationChecking();
  const activeShare = useRef<symbol | null>(null);
  const [scope, setScope] = useState<'page' | 'article'>(page ? 'page' : 'article');
  const effectiveScope = (!page && scope === 'page') ? 'article' : scope;
  const [status, setStatus] = useState<string | null>(null);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [poster, setPoster] = useState<{ composition: ShareComposition; blob: Blob | null; url?: string } | null>(null);

  const comp = useMemo<ShareComposition>(() => {
    if (effectiveScope === 'article') return { type: 'cover', title: article.title, subtitle: article.subtitle ?? undefined };
    return compositionForPage(page, article);
  }, [effectiveScope, page, article]);

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    renderPosterToCanvas(comp, article)
      .then(canvas => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png')))
      .catch(() => null)
      .then(blob => {
        if (cancelled) return;
        url = blob ? URL.createObjectURL(blob) : undefined;
        setPoster({ composition: comp, blob, url });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [comp, article]);

  // A pending scope must never send the previous scope's card.
  const currentPoster = poster?.composition === comp ? poster : null;
  const posterBlob = currentPoster?.blob ?? null;
  const previewUrl = currentPoster?.url;
  const posterReady = posterBlob !== null;

  useEffect(() => () => {
    if (statusTimer.current) clearTimeout(statusTimer.current);
  }, []);

  const shareUrl = url ?? window.location.href;
  // A piece of the journal names the journal; anything else on the site, Teajia.
  const shareText = `${article.title}${article.subtitle ? ` · ${article.subtitle}` : ''} · ${notAPiece ? 'Teajia' : 'Teajia Journal'}`;
  // "This page" and "The article" only mean something inside a piece.
  const scoped = !notAPiece;
  const articleId = article.slug ?? article.id;

  // An operating-system share response can arrive after this sheet or its
  // public edition is gone. It cannot start a fallback for that older action.
  useLayoutEffect(() => {
    activeShare.current = checking ? null : Symbol();
    return () => { activeShare.current = null; };
  }, [checking, comp, shareUrl]);
  const beginShareAction = () => {
    if (!activeShare.current) return null;
    const action = Symbol();
    activeShare.current = action;
    return action;
  };
  const dismiss = useCallback(() => {
    activeShare.current = null;
    onClose();
    if (returnFocusTo) focusArticleTarget(returnFocusTo, () => {});
  }, [onClose, returnFocusTo]);

  useEffect(() => {
    if (checking) return;
    // A touch browser may leave focus on the document after tapping a button.
    const onDialogKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
        return;
      }
      const dialog = dialogRef.current;
      if (event.key !== 'Tab' || !dialog || dialog.contains(document.activeElement)) return;
      const controls = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))
        .filter(button => button.getClientRects().length > 0);
      const target = event.shiftKey ? controls.at(-1) : controls[0];
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      target.focus();
    };
    document.addEventListener('keydown', onDialogKey, true);
    return () => document.removeEventListener('keydown', onDialogKey, true);
  }, [checking, dialogRef, dismiss]);

  const flash = (msg: string) => {
    setStatus(msg);
    if (statusTimer.current) clearTimeout(statusTimer.current);
    statusTimer.current = setTimeout(() => setStatus(null), 2800);
  };

  const nativeShare = async (blob: Blob | null): Promise<'success' | 'cancelled' | 'unavailable'> => {
    if (!navigator.share) return 'unavailable';
    const data: ShareData = { title: article.title, text: shareText, url: shareUrl };
    if (blob) {
      const file = new File([blob], `teajia-${articleId}.png`, { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        data.files = [file];
      }
    }
    try {
      await navigator.share(data);
      return 'success';
    } catch (e) {
      return (e as Error).name === 'AbortError' ? 'cancelled' : 'unavailable';
    }
  };

  const copyImageToClipboard = async (blob: Blob): Promise<boolean> => {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    } catch {
      return false;
    }
  };

  const handleCopyLink = async () => {
    const action = beginShareAction();
    if (!action) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      if (activeShare.current === action) flash('Link copied');
    } catch {
      if (activeShare.current === action) flash('Could not copy. Select the URL bar manually.');
    }
  };

  const handleSaveImage = async () => {
    if (!beginShareAction()) return;
    if (!posterBlob) { flash('Still preparing image…'); return; }
    const url = URL.createObjectURL(posterBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teajia-${articleId || 'journal'}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash('Image saved');
  };

  const withShareFallback = async (fallback: (isCurrent: () => boolean) => void | Promise<void>) => {
    const action = beginShareAction();
    if (!action) return;
    const result = await nativeShare(posterBlob);
    const isCurrent = () => activeShare.current === action;
    if (result === 'unavailable' && isCurrent()) await fallback(isCurrent);
  };

  const handleMessages = () => withShareFallback(() => {
    window.open(`sms:?&body=${encodeURIComponent(`${shareText} ${shareUrl}`)}`);
  });

  const handleMore = () => withShareFallback(async isCurrent => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      if (isCurrent()) flash('Link copied');
    } catch {
      if (isCurrent()) flash('Use the Copy link button');
    }
  });

  const handleInstagram = () => withShareFallback(async isCurrent => {
    const copied = posterBlob ? await copyImageToClipboard(posterBlob) : false;
    if (!isCurrent()) return;
    window.open('https://www.instagram.com', '_blank', 'noopener');
    if (posterBlob) flash(copied
      ? 'Poster copied. Paste into your Instagram story.'
      : 'Save the image first, then share on Instagram.');
  });

  const handleX = () => withShareFallback(async isCurrent => {
    const t = encodeURIComponent(shareText);
    const u = encodeURIComponent(shareUrl);
    const copied = posterBlob ? await copyImageToClipboard(posterBlob) : false;
    if (!isCurrent()) return;
    window.open(`https://x.com/intent/tweet?text=${t}&url=${u}`, '_blank', 'noopener');
    if (posterBlob) flash(copied ? 'Poster copied. Paste it into your post on X.' : 'Link opened in X');
  });

  const handleEmail = () => withShareFallback(async isCurrent => {
    const subject = encodeURIComponent(article.title);
    const body = encodeURIComponent(`${shareText}\n\n${shareUrl}`);
    const copied = posterBlob ? await copyImageToClipboard(posterBlob) : false;
    if (!isCurrent()) return;
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
    if (copied) flash('Poster copied. Paste it into your email.');
  });

  return (
    <div
      ref={dialogRef}
      onClick={dismiss}
      role="dialog"
      aria-modal="true"
      aria-label={notAPiece ? `Share ${article.title}` : 'Share article'}
      data-testid="share-panel"
      style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(10,7,4,0.85)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 520, maxHeight: '92vh',
          overflowY: 'auto', overscrollBehavior: 'contain',
          background: T.bg, borderTop: `1px solid ${T.border}`,
          display: 'flex', flexDirection: 'column',
          boxShadow: '0 -20px 60px rgba(24,19,14,0.6)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 18px 4px' }}>
          <span style={labelStyle}>Share</span>
          <button type="button" onClick={dismiss} aria-label="Close" className="btn-icon btn-sm">✕</button>
        </div>

        {scoped && (
          <div style={{ display: 'flex', padding: '0 18px', borderBottom: `1px solid ${T.border}` }}>
            <ShareTab active={effectiveScope === 'page'} disabled={!page} onClick={() => setScope('page')} label="This page" sub={shortPageLabel(page)} />
            <ShareTab active={effectiveScope === 'article'} onClick={() => setScope('article')} label="The article" sub={article.title} />
          </div>
        )}

        <div style={{ flex: '0 1 auto', padding: '18px 18px 8px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 0, overflow: 'hidden' }}>
          <div style={{
            // A set height, not a max: the poster inside is absolutely placed and
            // has no size of its own, so width:auto collapsed the box to nothing.
            aspectRatio: '4/5', height: 'min(46vh, calc((min(100vw, 520px) - 36px) * 1.25))', maxWidth: '100%',
            background: T.bg, border: `1px solid ${posterReady ? T.border : 'rgba(184,146,78,0.2)'}`,
            position: 'relative', overflow: 'hidden',
            boxShadow: '0 10px 30px rgba(24,19,14,0.4)',
            transition: 'border-color 0.4s',
          }}>
            {previewUrl && (
              <img src={previewUrl} alt="The image that will be shared" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
            )}
            {!posterReady && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', padding: 10, pointerEvents: 'none' }}>
                <span style={{ fontFamily: T.mono, fontSize: 'var(--fs-ui-8)', color: T.gold, letterSpacing: '0.12em', opacity: 0.7 }}>{currentPoster ? 'Image unavailable' : 'Preparing…'}</span>
              </div>
            )}
          </div>
        </div>

        <div style={{ padding: '10px 14px 8px', display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', columnGap: DEST_GAP, rowGap: 6 }}>
          <ShareDest icon={<IcCopy />} label="Copy link"                        onClick={handleCopyLink} />
          <ShareDest icon={<IcSave />} label="Save image" onClick={posterReady ? handleSaveImage : undefined} />
          <ShareDest icon={<IcMsg  />} label="Messages"                          onClick={handleMessages} />
          <ShareDest icon={<IcMore />} label="More…"                             onClick={handleMore} />
          <ShareDest icon={<IcIG   />} label="Instagram"                         onClick={handleInstagram} />
          <ShareDest icon={<IcX    />} label="X"                                 onClick={handleX} />
          <ShareDest icon={<IcMail />} label="Email"                             onClick={handleEmail} />
        </div>

        <div style={{ padding: '8px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderTop: `1px solid ${T.border}`, marginTop: 6, paddingBottom: 'calc(18px + env(safe-area-inset-bottom, 0px))' }}>
          <div style={{ fontFamily: T.mono, fontSize: 'var(--fs-ui-9)', color: status ? T.gold : T.textDim, transition: 'color 0.2s', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span role="status">{status}</span>
            {!status && <span aria-hidden="true">{`TEAJIA · ${article.title.toUpperCase()}`}</span>}
          </div>
          <button
            onClick={handleMore}
            style={{ fontFamily: T.mono, fontSize: 'var(--fs-ui-9)', color: T.gold, background: 'none', border: 0, cursor: 'pointer', letterSpacing: '0.1em', textTransform: 'uppercase' as const, flexShrink: 0 }}
          >
            Share ↗
          </button>
        </div>
      </div>
    </div>
  );
}
