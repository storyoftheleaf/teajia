/**
 * mag-send: the magazine draft becomes the page.
 *
 * A story is written and approved as a markdown draft (DEV) in Adrian's vault.
 * Until 2026-09-29 a session copied that draft into a spec file by hand, and
 * the copy drifted: a question reworded, a line of Adrian's set as a question,
 * the glossary marks dropped, the hook moved. Now the story's words and their
 * layout are generated from the draft (`pieces/<name>.story.ts`), and the page
 * facts (title, byline, credit, what to read next) stay in the hand-written
 * piece file. The draft is the one source; the generated file is never edited
 * by hand.
 *
 * This file is pure (no Node, no DOM), so the site's tests can run it, and the
 * command line (`scripts/mag-send.mjs`) can load it with Node directly.
 *
 * ## The draft's markup
 *
 * Words, as the magazine already writes them:
 *   "their words"            → their words ('a')
 *   *"Adrian's question"*    → a question he kept ('q')
 *   plain paragraph          → Adrian's telling ('n'); the first one before any heading is his opening
 *   Plain line. "Their words" → his telling, then their words
 *   **words** inside a pull  → the bronze highlight
 *   _words_                  → emphasis
 *   [[term:id|words]]        → the words (glossary pop-ups are not on the story page yet)
 *   ==line==                 → REFUSED: a connecting line Adrian has not approved yet
 *
 * Layout, in notes the reading view hides (`%%…%%`):
 *   %%photo: FILE · ALT · cover%%                 the cover portrait
 *   %%pull: hook%% then > "…"                     the hook on the cover
 *   ## Title  then  %%photo: FILE · ALT · opener%%  a part, opening as a spread
 *   %%photo: FILE · ALT · wide [aspect=4/5] [narrow] [left|right]%%
 *   %%photo: FILE · ALT · bleed%%
 *   %%photos: FILE · ALT | FILE · ALT · [stagger] [narrow] [aspect=…]%%
 *   %%pull: xl|l|m [follow]%% then > "…"         a sentence set large; `follow` takes the next paragraph as its continuation
 *   %%side: FILE · ALT · [flip] [bleed]%% … %%/side%%   words beside a photograph
 *   %%glyph: 缘分%% … %%/glyph%%                 a large Chinese word beside the words
 *   %%film: YOUTUBE_ID · FILM NAME · [length=1:13]%% then > "…"
 *                                                 one of their films and its caption
 *   %%ending%%                                    the last stretch, after the parts
 *   %%on-photo: FILE · ALT · aspect=… ink=#… accent=#…%% then > "…"
 *   %%saying: FILE · ALT · aspect=…%% then > "…"  their closing saying, then the closing photograph
 *   %%saying%% then > "…"                         their closing saying, with no photograph yet
 *   any paragraph after the saying               Adrian's close
 *
 * Photographs are optional (Adrian, 2026-10-01: "I don't mind publishing
 * without photos"). With no cover the page typesets one; with no closing
 * photograph the story ends on the saying and the close. A photograph that IS
 * placed must still be in the story's image folder, or the send is refused.
 * Every photo note may carry x= and y= (the focal point, 0 to 1).
 * Any other %%note%% is left out of the page.
 */
import type { Block, ConversationSpec, LineSize, Part, Shot } from './spec';

export type Story = Pick<ConversationSpec, 'portrait' | 'intro' | 'hook' | 'opening' | 'parts' | 'ending' | 'closing'>;

export class DraftError extends Error {}

const SEP = ' · ';

// Layout and headings occupy their own lines, even in drafts without blank
// lines around them. Capture them so split keeps the markers as chunks.
const LAYOUT_NOTE = '%%(?:photo|photos|side|glyph|pull|film|on-photo|saying):[^%]*%%|%%(?:/side|/glyph|ending|saying)%%';
const LAYOUT_MARKER = new RegExp(`^(?:${LAYOUT_NOTE})$`);
const PRIVATE_NOTE = '%% note %%';
const ADJACENT_NOTES = `(?:[ \t]*${PRIVATE_NOTE})*[ \t]*`;
const LAYOUT_LINE = new RegExp(`^${ADJACENT_NOTES}(${LAYOUT_NOTE}|## [^\n]+)${ADJACENT_NOTES}$`, 'm');

// ── Text ─────────────────────────────────────────────────────────────────────
/** Straight quotes and apostrophes become the page's typographic ones. Curly ones are left alone. */
export function smarten(t: string): string {
  return t
    .replace(/(\w)'(\w)/g, '$1’$2')
    .replace(/(^|[\s(“])'/g, '$1‘')
    .replace(/'/g, '’')
    .replace(/(^|[\s(‘])"/g, '$1“')
    .replace(/"/g, '”');
}

/** A draft's inline text as the page stores it. */
function pageText(md: string): string {
  if (/==/.test(md)) throw new DraftError(`A connecting line is still marked ==…== (not approved yet): "${md.slice(0, 70)}"`);
  if (/\u2014/.test(md)) throw new DraftError(`An em dash: "${md.slice(0, 70)}"`);
  return smarten(md
    .replace(/%%[\s\S]*?%%/g, '')
    .replace(/\[\[term:[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '==$1==')
    .replace(/[ \t]+\n/g, '\n')
    .trim());
}

const draftText = (page: string) => page.replace(/==([^=]+)==/g, '**$1**');

/** Strip one pair of outer quotation marks, straight or curly. */
function unquote(s: string): string | null {
  const m = s.match(/^["“]([\s\S]*)["”]$/);
  return m ? m[1] : null;
}

// ── Photo notes ──────────────────────────────────────────────────────────────
type PhotoNote = { file: string; alt: string; words: string[]; opts: Record<string, string> };

function photoNote(body: string): PhotoNote {
  const bits = body.split(SEP);
  const [file, alt = '', layout = ''] = [bits[0], bits[1], bits.slice(2).join(SEP)];
  const words: string[] = [];
  const opts: Record<string, string> = {};
  layout.split(/\s+/).filter(Boolean).forEach((w) => {
    const kv = w.match(/^(\w+)=(.+)$/);
    if (kv) opts[kv[1]] = kv[2];
    else if (/^\d+\/\d+$/.test(w)) opts.aspect = w;
    else words.push(w);
  });
  return { file: file.trim(), alt: alt.trim(), words, opts };
}

function photoSlotAllocator(previous: Map<string, string>) {
  const reserved = new Set(previous.values());
  const duplicates = new Set<string>();
  const seen = new Set<string>();
  for (const slot of previous.values()) {
    if (seen.has(slot)) duplicates.add(slot);
    seen.add(slot);
  }
  const slots = new Map<string, string>();
  for (const [file, slot] of previous) {
    // An already-colliding old slot identifies neither photograph reliably.
    if (!duplicates.has(slot)) slots.set(file.normalize('NFC'), slot);
  }
  return (file: string) => {
    const name = file.normalize('NFC');
    const prior = slots.get(name);
    if (prior !== undefined) return prior;
    const stem = name.replace(/\.[a-z]+$/i, '');
    let slot = stem;
    for (let suffix = 2; reserved.has(slot); suffix += 1) slot = `${stem}-${suffix}`;
    reserved.add(slot);
    slots.set(name, slot);
    return slot;
  };
}

function shotOf(n: PhotoNote, slotFor: (file: string) => string): Shot {
  const shot: Shot = { slot: slotFor(n.file), file: n.file, alt: n.alt };
  if (n.opts.x !== undefined) shot.x = Number(n.opts.x);
  if (n.opts.y !== undefined) shot.y = Number(n.opts.y);
  return shot;
}

function noteText(s: Shot, layout: string[]): string {
  const extra = [...layout];
  if (s.x !== undefined) extra.push(`x=${s.x}`);
  if (s.y !== undefined) extra.push(`y=${s.y}`);
  return [s.file, s.alt, extra.join(' ')].filter((x, i) => i < 2 || x).join(SEP);
}

// ── Draft → story ────────────────────────────────────────────────────────────
/** The body of a DEV file: between the metadata block and the closing notes. */
export function draftBody(dev: string): { head: string; body: string; tail: string } {
  const parts = dev.split(/^---[ \t]*$/m);
  if (parts.length < 4) throw new DraftError('The draft needs frontmatter, a metadata block, and a body, each closed by ---.');
  if (parts[0].trim()) throw new DraftError('Move any text before the frontmatter fence into its intended section.');
  // parts: ['', frontmatter, metadata, body, (notes…)]
  const head = ['', parts[1], parts[2]].join('---');
  const body = parts[3];
  const tail = parts.slice(4).join('---');
  return { head, body, tail };
}

type Ids = {
  byText: Map<string, string>;
  contexts?: Map<string, string>;
  slots: Map<string, string>;
  retired?: ReadonlySet<string>;
};

export function parseDraft(body: string, prev: Ids = { byText: new Map(), slots: new Map() }): Story {
  const chunks = body
    .replace(/\r\n/g, '\n')
    // Keep comments opaque before splitting structural lines. Marker syntax
    // can wrap, but an unclosed note must never become reading text.
    .replace(/%%[\s\S]*?%%|%%/g, (note) => {
      if (note === '%%') throw new DraftError('A private note or layout marker is missing its closing %% fence.');
      return LAYOUT_MARKER.test(note) ? note.replace(/\s*\n\s*/g, ' ') : PRIVATE_NOTE;
    })
    .split(LAYOUT_LINE)
    .flatMap((section) => section.split(/\n\s*\n/))
    .map((c) => c.trim())
    .filter(Boolean);
  const slotFor = photoSlotAllocator(prev.slots);
  let portrait: Shot | undefined;
  let intro: string | undefined;
  let hook: string | undefined;
  let closing: string | undefined;
  const opening: Block[] = [];
  const parts: Part[] = [];
  const endingBlocks: Block[] = [];
  let saying: { id: string; text: string } | undefined;
  let endShot: Shot | undefined;
  let endAspect = '';
  let where: 'opening' | 'parts' | 'ending' | 'closing' = 'opening';
  let group: Extract<Block, { kind: 'side' | 'glyph' }> | null = null;
  let pendingFollow: Extract<Block, { kind: 'line' }> | null = null;

  const requireContinuation = () => {
    if (pendingFollow) throw new DraftError('A pull marked follow needs its continuation quote before other content.');
  };
  const requireOutsideGroup = () => {
    if (group) throw new DraftError(`A %%${group.kind}%% block was never closed. Close it before moving to the next section.`);
  };
  const target = (): Block[] => {
    if (group) return group.blocks;
    if (where === 'opening') return opening;
    if (where === 'ending') return endingBlocks;
    if (where === 'parts') return parts[parts.length - 1].blocks;
    throw new DraftError('Nothing may follow Adrian’s close except notes.');
  };
  const push = (b: Block) => {
    requireContinuation();
    if (group && !['q', 'a', 'n', 'line'].includes(b.kind)) {
      throw new DraftError(`A %%${group.kind}%% block only accepts words inside it.`);
    }
    target().push(b);
  };
  const note = (c: string, tag: string) => c.match(new RegExp(`^%%${tag}:\\s*([^%]*)%%$`))?.[1]?.trim();
  let chunkIndex = 0;
  const pullQuote = () => {
    // Consume only the next blockquote, even across one or more blank lines.
    const block = chunks[chunkIndex + 1];
    const q = block?.startsWith('>')
      ? block.replace(/^[ \t]*>[ \t]*/gm, '').split('\n').join(' ').trim()
      : '';
    if (block?.startsWith('>')) chunkIndex += 1;
    const inner = unquote(q);
    if (inner === null) throw new DraftError(`A pull quote must sit in quotation marks: ${q.slice(0, 60)}`);
    return pageText(inner);
  };

  for (; chunkIndex < chunks.length; chunkIndex++) {
    const c = chunks[chunkIndex];
    if (c.startsWith('## ')) {
      requireContinuation();
      requireOutsideGroup();
      if (where === 'ending' || where === 'closing') throw new DraftError('A part heading after %%ending%%.');
      where = 'parts';
      parts.push({ title: pageText(c.slice(3)), blocks: [] });
      continue;
    }
    if (c === '%%ending%%') {
      requireContinuation();
      requireOutsideGroup();
      if (where === 'ending' || where === 'closing') throw new DraftError('A draft can have only one ending marker.');
      where = 'ending';
      continue;
    }
    const close = c.match(/^%%\/(side|glyph)%%$/);
    if (close) {
      requireContinuation();
      if (!group) throw new DraftError(`${c} with nothing open.`);
      if (group.kind !== close[1]) throw new DraftError(`Close the %%${group.kind}%% block before using ${c}.`);
      group = null;
      continue;
    }
    let n: string | undefined;
    if ((n = note(c, 'photo')) !== undefined) {
      requireContinuation();
      if (group) throw new DraftError(`A %%${group.kind}%% block only accepts words inside it. Put the photo after the block closes.`);
      const p = photoNote(n);
      const shot = shotOf(p, slotFor);
      if (p.words.includes('cover')) {
        if (portrait) throw new DraftError('A draft can have only one cover photo.');
        portrait = shot;
      } else if (p.words.includes('opener')) {
        const part = parts[parts.length - 1];
        if (where !== 'parts' || part.blocks.length) throw new DraftError(`An opener photo must come straight after a part heading: ${p.file}`);
        if (part.opener) throw new DraftError('A part can have only one opener photo.');
        part.opener = shot;
      } else if (p.words.includes('bleed')) push({ kind: 'bleed', shot });
      else {
        const b: Extract<Block, { kind: 'wide' }> = { kind: 'wide', shot };
        if (p.opts.aspect) b.aspect = p.opts.aspect;
        if (p.words.includes('narrow')) b.narrow = true;
        if (p.words.includes('left')) b.offset = 'left';
        if (p.words.includes('right')) b.offset = 'right';
        push(b);
      }
      continue;
    }
    if ((n = note(c, 'photos')) !== undefined) {
      const items = n.split(' | ');
      const last = photoNote(items[items.length - 1]);
      const shots = items.map((it, i) => shotOf(i === items.length - 1 ? last : photoNote(it), slotFor));
      const b: Extract<Block, { kind: 'photos' }> = { kind: 'photos', shots };
      if (last.opts.aspect) b.aspect = last.opts.aspect;
      if (last.words.includes('stagger')) b.stagger = true;
      if (last.words.includes('narrow')) b.narrow = true;
      push(b);
      continue;
    }
    if ((n = note(c, 'side')) !== undefined) {
      const p = photoNote(n);
      const b: Extract<Block, { kind: 'side' }> = { kind: 'side', shot: shotOf(p, slotFor), blocks: [] };
      if (p.words.includes('flip')) b.flip = true;
      if (p.words.includes('bleed')) b.bleed = true;
      push(b);
      group = b;
      continue;
    }
    if ((n = note(c, 'glyph')) !== undefined) {
      const b: Extract<Block, { kind: 'glyph' }> = { kind: 'glyph', glyph: n, blocks: [] };
      push(b);
      group = b;
      continue;
    }
    if ((n = note(c, 'pull')) !== undefined) {
      const words = n.split(/\s+/);
      const text = pullQuote();
      if (words[0] === 'hook') {
        if (hook !== undefined) throw new DraftError('A draft can have only one hook quote.');
        hook = text;
        continue;
      }
      const size = words[0] as LineSize;
      if (!['xl', 'l', 'm'].includes(size)) throw new DraftError(`A pull quote size is xl, l or m, or "hook": %%pull: ${n}%%`);
      const b: Extract<Block, { kind: 'line' }> = { kind: 'line', id: '', text, size };
      push(b);
      if (words.includes('follow')) pendingFollow = b;
      continue;
    }
    if ((n = note(c, 'film')) !== undefined) {
      const p = photoNote(n);
      if (!p.file || !p.alt) throw new DraftError(`A film needs its YouTube id and its name: %%film: ${n}%%`);
      const b: Extract<Block, { kind: 'film' }> = { kind: 'film', id: '', text: pullQuote(), video: p.file, name: p.alt };
      if (p.opts.length) b.length = p.opts.length;
      push(b);
      continue;
    }
    if ((n = note(c, 'on-photo')) !== undefined) {
      const p = photoNote(n);
      if (!p.opts.ink || !p.opts.accent || !p.opts.aspect) throw new DraftError(`An on-photo line needs aspect=, ink= and accent= (measured on that photo): ${p.file}`);
      push({ kind: 'on-photo', id: '', shot: shotOf(p, slotFor), text: pullQuote(), ink: p.opts.ink, accent: p.opts.accent, aspect: p.opts.aspect });
      continue;
    }
    // %%saying: FILE · ALT · aspect=…%% places the closing photograph after the
    // saying; a bare %%saying%% is a story sent before its photographs, which
    // ends on the saying and Adrian's close.
    const bareSaying = /^%%saying:?\s*%%$/.test(c);
    if (bareSaying || (n = note(c, 'saying')) !== undefined) {
      requireContinuation();
      requireOutsideGroup();
      if (where !== 'ending') throw new DraftError('The closing saying belongs after %%ending%%.');
      saying = { id: 'e-saying', text: `“${pullQuote()}”` };
      if (!bareSaying) {
        const p = photoNote(n!);
        if (!p.opts.aspect) throw new DraftError(`The closing photograph needs aspect=: ${p.file}`);
        endShot = shotOf(p, slotFor);
        endAspect = p.opts.aspect;
      }
      where = 'closing';
      continue;
    }

    // Words. An embedded layout marker must be placed on a separate line.
    const text = c.split(PRIVATE_NOTE).join('').trim();
    if (text.includes('%%')) throw new DraftError('Put each Magazine layout marker on its own line.');
    if (!text) continue;
    if (where === 'closing') {
      if (closing !== undefined) throw new DraftError('Adrian’s close is one paragraph.');
      closing = pageText(text);
      continue;
    }
    const q = text.match(/^\*(["“][\s\S]*["”])\*$/);
    if (q) { push({ kind: 'q', id: '', text: pageText(unquote(q[1])!) }); continue; }
    const whole = unquote(text);
    if (whole !== null && !/["“”]/.test(whole.replace(/[‘’']/g, ''))) {
      const a = pageText(whole);
      if (pendingFollow) { pendingFollow.follow = { id: '', text: a }; pendingFollow = null; continue; }
      push({ kind: 'a', id: '', text: a });
      continue;
    }
    requireContinuation();
    const mixed = text.match(/^([^"“]+?[.!?])\s+["“]([\s\S]*)["”]$/);
    if (mixed) {
      push({ kind: 'n', id: '', text: pageText(mixed[1]) });
      push({ kind: 'a', id: '', text: pageText(mixed[2]) });
      continue;
    }
    if (where === 'opening' && intro === undefined && !opening.length) { intro = pageText(text); continue; }
    push({ kind: 'n', id: '', text: pageText(text) });
  }

  if (group) throw new DraftError(`A %%${group.kind}%% block was never closed.`);
  requireContinuation();
  // No cover photo is allowed: the page typesets the cover instead (Adrian,
  // 2026-10-01: "I don't mind publishing without photos").
  if (intro === undefined) throw new DraftError('No opening paragraph of Adrian’s before the first part.');
  if (!saying) throw new DraftError('No closing saying (%%saying%%, or %%saying: FILE · ALT · aspect=…%% with its photograph).');
  const ending: Story['ending'] = endShot
    ? { blocks: endingBlocks, saying, shot: endShot, aspect: endAspect }
    : { blocks: endingBlocks, saying };
  const story: Story = portrait
    ? { portrait, intro, opening, parts, ending }
    : { intro, opening, parts, ending };
  if (hook !== undefined) story.hook = hook;
  if (closing !== undefined) story.closing = closing;
  assignIds(story, prev);
  return story;
}

// ── Keys ─────────────────────────────────────────────────────────────────────
// Owner edits on the page are stored by key, so a key must follow its words
// from one send to the next. A block keeps the key of the same words in the
// previous version; new words get a new key that no earlier version used.
const norm = (t: string) => t.normalize('NFC').toLowerCase().replace(/==|_/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function similar(a: string, b: string): boolean {
  const x = norm(a), y = norm(b);
  if (x === y) return true;
  const grams = (s: string) => { const g = new Set<string>(); for (let i = 0; i < s.length - 2; i++) g.add(s.slice(i, i + 3)); return g; };
  const gx = grams(x), gy = grams(y);
  let both = 0; gx.forEach((g) => { if (gy.has(g)) both++; });
  return (2 * both) / (gx.size + gy.size || 1) >= 0.8;
}

type EditableStory = Pick<Story, 'opening' | 'parts' | 'ending'>;
type EditablePassage = { id: string; text: string };

function walkEditablePassages(story: EditableStory, visit: (passage: EditablePassage, scope: string, letter: string, context: string) => void) {
  const walk = (blocks: Block[], scope: string, section: string[]) => blocks.forEach(block => {
    const letter = block.kind === 'line' ? 'l' : block.kind === 'on-photo' ? 'on' : block.kind === 'film' ? 'f' : block.kind;
    if ('id' in block && 'text' in block) visit(block, scope, letter, JSON.stringify([...section, block.kind]));
    if (block.kind === 'line' && block.follow) visit(block.follow, scope, 'a', JSON.stringify([...section, 'pull continuation']));
    if (block.kind === 'side') walk(block.blocks, scope, [...section, 'side', block.shot.file.normalize('NFC')]);
    if (block.kind === 'glyph') walk(block.blocks, scope, [...section, 'glyph', block.glyph]);
  });
  walk(story.opening, 'o', ['opening']);
  story.parts.forEach((part, index) => walk(part.blocks, `p${index + 1}`, ['part', part.title.normalize('NFC')]));
  walk(story.ending.blocks, 'e', ['ending']);
}

export function textKeys(story: EditableStory): Map<string, string> {
  const keys = new Map<string, string>();
  walkEditablePassages(story, passage => keys.set(passage.id, passage.text));
  return keys;
}

function countPassages<T>(passages: T[], identify: (passage: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const passage of passages) {
    const key = identify(passage);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function assignIds(story: Story, memory: Ids): void {
  const previous = [...memory.byText].map(([id, text]) => ({ id, text, words: norm(text), context: memory.contexts?.get(id) }));
  const used = new Set<string>(['e-saying']);
  const all = new Set([...memory.byText.keys(), ...(memory.retired ?? [])]);
  const pending: { passage: EditablePassage; words: string; context: string; scope: string; letter: string }[] = [];
  walkEditablePassages(story, (passage, scope, letter, context) => pending.push({ passage, words: norm(passage.text), context, scope, letter }));
  const contextualKey = (item: { words: string; context?: string }) => JSON.stringify([item.context, item.words]);
  const previousContexts = countPassages(previous, contextualKey);
  const nextContexts = countPassages(pending, contextualKey);
  const previousWords = countPassages(previous, item => item.words);
  const nextWords = countPassages(pending, item => item.words);
  const reuse = (passage: EditablePassage, id: string) => { passage.id = id; used.add(id); };

  // Preserve an unchanged repeated line in its titled part, even when another
  // part disappears. If copies within the same context change in number, the
  // surviving copy is ambiguous and must not inherit either old edit.
  for (const item of pending) {
    const key = contextualKey(item);
    if (previousContexts.get(key) !== nextContexts.get(key)) continue;
    const match = previous.find(old => !used.has(old.id) && contextualKey(old) === key);
    if (match) reuse(item.passage, match.id);
  }
  // Unambiguous exact words can move to a new section. Do this before matching
  // edited passages so a close neighbour cannot absorb an unchanged key.
  for (const { passage, words } of pending) {
    if (passage.id || previousWords.get(words) !== 1 || nextWords.get(words) !== 1) continue;
    const match = previous.find(old => !used.has(old.id) && old.words === words);
    if (match) reuse(passage, match.id);
  }
  for (const { passage, words, context } of pending) {
    if (passage.id || nextWords.get(words) !== 1 || (previousWords.get(words) ?? 0) > 1) continue;
    const close = previous.filter(old => !used.has(old.id) && previousWords.get(old.words) === 1 && similar(old.text, passage.text));
    const inSection = close.filter(old => old.context === context);
    const candidates = inSection.length ? inSection : close;
    if (candidates.length === 1) reuse(passage, candidates[0].id);
  }
  for (const { passage, scope, letter } of pending) {
    if (passage.id) continue;
    let k = 1;
    let id: string;
    do { id = `${scope}-${letter}${k++}`; } while (used.has(id) || all.has(id));
    reuse(passage, id);
  }
}

// ── Story → draft (used once per story to seed a draft from a page built by hand) ──
export function storyToDraft(s: Story): string {
  const out: string[] = [];
  const quote = (t: string) => `"${draftText(t)}"`;
  const blocks = (bs: Block[]) => bs.forEach((b) => {
    switch (b.kind) {
      case 'a': out.push(quote(b.text)); break;
      case 'q': out.push(`*${quote(b.text)}*`); break;
      case 'n': out.push(draftText(b.text)); break;
      case 'line':
        out.push(`%%pull: ${b.size}${b.follow ? ' follow' : ''}%%\n> ${quote(b.text)}`);
        if (b.follow) out.push(quote(b.follow.text));
        break;
      case 'on-photo': out.push(`%%on-photo: ${noteText(b.shot, [`aspect=${b.aspect}`, `ink=${b.ink}`, `accent=${b.accent}`])}%%\n> ${quote(b.text)}`); break;
      case 'wide': out.push(`%%photo: ${noteText(b.shot, ['wide', ...(b.aspect ? [`aspect=${b.aspect}`] : []), ...(b.narrow ? ['narrow'] : []), ...(b.offset ? [b.offset] : [])])}%%`); break;
      case 'bleed': out.push(`%%photo: ${noteText(b.shot, ['bleed'])}%%`); break;
      case 'film': out.push(`%%film: ${[b.video, b.name, ...(b.length ? [`length=${b.length}`] : [])].join(SEP)}%%\n> ${quote(b.text)}`); break;
      case 'photos': {
        if (b.caption) throw new DraftError('Photo captions are not in the draft markup yet.');
        const layout = [...(b.stagger ? ['stagger'] : []), ...(b.narrow ? ['narrow'] : []), ...(b.aspect ? [`aspect=${b.aspect}`] : [])];
        out.push(`%%photos: ${b.shots.map((sh, i) => noteText(sh, i === b.shots.length - 1 ? layout : [])).join(' | ')}%%`);
        break;
      }
      case 'side':
        out.push(`%%side: ${noteText(b.shot, [...(b.flip ? ['flip'] : []), ...(b.bleed ? ['bleed'] : [])])}%%`);
        blocks(b.blocks); out.push('%%/side%%'); break;
      case 'glyph':
        out.push(`%%glyph: ${b.glyph}%%`); blocks(b.blocks); out.push('%%/glyph%%'); break;
    }
  });
  if (s.portrait) out.push(`%%photo: ${noteText(s.portrait, ['cover'])}%%`);
  if (s.hook !== undefined) out.push(`%%pull: hook%%\n> ${quote(s.hook)}`);
  out.push(draftText(s.intro));
  blocks(s.opening);
  s.parts.forEach((p) => {
    out.push(`## ${p.title}`);
    if (p.opener) out.push(`%%photo: ${noteText(p.opener, ['opener'])}%%`);
    blocks(p.blocks);
  });
  out.push('%%ending%%');
  blocks(s.ending.blocks);
  const inner = s.ending.saying.text.replace(/^“/, '').replace(/”$/, '');
  out.push(s.ending.shot
    ? `%%saying: ${noteText(s.ending.shot, [`aspect=${s.ending.aspect}`])}%%\n> ${quote(inner)}`
    : `%%saying%%\n> ${quote(inner)}`);
  if (s.closing !== undefined) out.push(draftText(s.closing));
  return `\n\n${out.join('\n\n')}\n\n`;
}

// ── Story → TypeScript ───────────────────────────────────────────────────────
const camel = (slot: string) => slot.replace(/[-_ ]+(\w)/g, (_, c: string) => c.toUpperCase()).replace(/^\d/, (d) => `s${d}`);

export function storyToTs(s: Story, source: string): string {
  const shots = new Map<Shot, string>();
  const names = new Set<string>();
  const collect = (shot: Shot) => {
    if (shots.has(shot)) return;
    const base = camel(shot.slot);
    let name = base;
    for (let suffix = 2; names.has(name); suffix += 1) name = `${base}_${suffix}`;
    names.add(name);
    shots.set(shot, name);
  };
  if (s.portrait) collect(s.portrait);
  const walk = (bs: Block[]) => bs.forEach((b) => {
    if ('shot' in b) collect(b.shot);
    if (b.kind === 'photos') b.shots.forEach(collect);
    if (b.kind === 'side' || b.kind === 'glyph') walk(b.blocks);
  });
  walk(s.opening); s.parts.forEach((p) => { if (p.opener) collect(p.opener); walk(p.blocks); }); walk(s.ending.blocks); if (s.ending.shot) collect(s.ending.shot);

  const identifier = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name);
  const key = (k: string) => (identifier(k) ? k : JSON.stringify(k));
  const ser = (v: unknown, ind: string): string => {
    const shotName = shots.get(v as Shot);
    if (shotName !== undefined) return identifier(shotName) ? `shots.${shotName}` : `shots[${JSON.stringify(shotName)}]`;
    if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => `${ind}  ${ser(x, `${ind}  `)},`).join('\n')}\n${ind}]` : '[]';
    if (v && typeof v === 'object') {
      const fields = Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${key(k)}: ${ser(x, `${ind}  `)}`);
      const one = `{ ${fields.join(', ')} }`;
      if (!one.includes('\n') && one.length + ind.length < 150) return one;
      return `{\n${fields.map((f) => `${ind}  ${f},`).join('\n')}\n${ind}}`;
    }
    return JSON.stringify(v);
  };
  const shotLines = [...shots].map(([shot, name]) => {
    const property = name === '__proto__' ? '["__proto__"]' : key(name);
    const fields = Object.entries(shot).map(([k, x]) => `${k}: ${JSON.stringify(x)}`).join(', ');
    return `  ${property}: { ${fields} },`;
  }).join('\n');
  const hasColours = /"ink"|ink:/.test(JSON.stringify(s));
  const field = (k: keyof Story) => (s[k] === undefined ? '' : `  ${k}: ${ser(s[k], '  ')},\n`);
  return `${hasColours ? '/**\n * @color-literals. An on-photo line carries two colours measured against its one\n * photograph; they do not change with the theme any more than the photograph does.\n */\n' : ''}/**
 * GENERATED by mag-send from the magazine draft "${source}".
 * Do not edit by hand: change the draft in the vault and send it again
 * (see src/pages/read/conversation/magSend.ts). Page facts such as the title,
 * byline and credit live in the hand-written piece file beside this one.
 */
import type { ConversationSpec, Shot } from '../spec';

export const shots = {
${shotLines}
} satisfies Record<string, Shot>;

export const story: Pick<ConversationSpec, 'portrait' | 'intro' | 'hook' | 'opening' | 'parts' | 'ending' | 'closing'> = {
${(['portrait', 'intro', 'hook', 'opening', 'parts', 'ending', 'closing'] as (keyof Story)[]).map(field).join('')}};
`;
}

/** The previous version's keys and photo slots, so a new send keeps them. */
export function memoryOf(
  prev: Pick<ConversationSpec, 'portrait' | 'opening' | 'parts' | 'ending'> | undefined,
  retired?: ReadonlySet<string>,
): Ids {
  const byText = new Map<string, string>();
  const contexts = new Map<string, string>();
  if (prev) walkEditablePassages(prev, (passage, _scope, _letter, context) => {
    byText.set(passage.id, passage.text);
    contexts.set(passage.id, context);
  });
  const slots = new Map<string, string>();
  if (prev) {
    const add = (sh: Shot) => slots.set(sh.file, sh.slot);
    if (prev.portrait) add(prev.portrait);
    const walk = (bs: Block[]) => bs.forEach((b) => {
      if ('shot' in b) add(b.shot);
      if (b.kind === 'photos') b.shots.forEach(add);
      if (b.kind === 'side' || b.kind === 'glyph') walk(b.blocks);
    });
    walk(prev.opening); prev.parts.forEach((p) => { if (p.opener) add(p.opener); walk(p.blocks); }); walk(prev.ending.blocks); if (prev.ending.shot) add(prev.ending.shot);
  }
  return { byText, contexts, slots, retired };
}

/** Every photograph a story places, by file. */
export function placedFiles(s: Story): string[] {
  const out: string[] = [];
  if (s.portrait) out.push(s.portrait.file);
  if (s.ending.shot) out.push(s.ending.shot.file);
  const walk = (bs: Block[]) => bs.forEach((b) => {
    if ('shot' in b) out.push(b.shot.file);
    if (b.kind === 'photos') b.shots.forEach((sh) => out.push(sh.file));
    if (b.kind === 'side' || b.kind === 'glyph') walk(b.blocks);
  });
  walk(s.opening); s.parts.forEach((p) => { if (p.opener) out.push(p.opener.file); walk(p.blocks); }); walk(s.ending.blocks);
  return out;
}
