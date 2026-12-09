import type { ArticleTeaReference } from '../../components/article/useArticleTeaReferences';

// Page model. Synthetic pages (cover/masthead/colophon/end) wrap the article;
// block pages map 1:1 to ArticleBlock[] from the parser. Each ArticleBlock
// gets its own page kind here, with shape mirroring the block but using
// `kind` as the discriminator.
export type Page =
  // Synthetic
  | { kind: 'cover'; title: string; subtitle?: string; coverImage?: string; category?: string; mark?: string }
  | { kind: 'masthead'; intro: string; author?: string; authorSlug?: string; date?: string; readingTime?: number }
  | { kind: 'colophon'; title: string; author?: string; authorSlug?: string; date?: string; category?: string }
  | { kind: 'tea_references'; teas: ArticleTeaReference[]; heading?: string; inline?: true; image?: string }
  | { kind: 'end'; title: string }
  // Original 8 (kept for the renderers we already wrote)
  | { kind: 'body'; head: string; paragraphs: string[]; pageNum: number; pageTotal: number }
  | { kind: 'section'; title: string; numeral: string }
  // anchorId is the DOM id a creator profile links to (quote-<contributor id>);
  // highlight is set for a moment when the reader arrived on that anchor.
  | { kind: 'quote'; text: string; attribution?: string; variant?: 'big' | 'minimal'; anchorId?: string; highlight?: boolean; continuation?: true }
  | { kind: 'image'; url: string; caption?: string; alt: string; variant?: string; images?: string[] }
  // New block-derived kinds
  | { kind: 'paragraph_styled'; text: string; variant: 'single' | 'double' | 'justified' | 'center' | 'drop_cap' }
  | { kind: 'block_cover'; title: string; subtitle?: string; image?: string; kicker?: string; variant?: string }
  | { kind: 'block_chapter'; title: string; subtitle?: string; number?: string }
  | { kind: 'qa'; items: Array<{ q: string; a: string }>; pageNum: number; pageTotal: number }
  | { kind: 'pull_sidebar'; side: 'left' | 'right' | 'image'; body: string; sidebar: string; image?: string }
  | { kind: 'epilogue'; text: string; signature?: string }
  | { kind: 'stat'; value: string; label: string; context?: string }
  | { kind: 'definition'; term: string; body: string; etymology?: string }
  | { kind: 'recipe'; title: string; ingredients: string[]; steps: string[]; stepNumbers?: Array<{ number: number; continued: boolean }>;
      pairing?: string; continuation?: true; pairingContinued?: true }
  | { kind: 'tasting_notes'; items: Array<{ label: string; note: string }> }
  | { kind: 'poem'; text: string; variant: string }
  | { kind: 'map'; caption?: string; locations: string[] }
  | { kind: 'list'; variant: 'checklist' | 'timeline'; title?: string; items: string[] }
  | { kind: 'embed'; platform: 'youtube' | 'instagram'; externalId: string; caption?: string; description?: string }
  | { kind: 'back_matter'; variant: 'copyright' | 'dedication'; lines: string[] };

const ARTICLE_TEAS_PER_PAGE = 6;
const CAROUSEL_TEA_PAGE_BUDGET = 36;
// The legacy manuscript parser budgets one 4:5 paragraph card for this length.
const CAROUSEL_PARAGRAPH_BUDGET = 560;
const CAROUSEL_QUOTE_BUDGET = 330;

function carouselTextCards(text: unknown, budget: number, firstBudget = budget): string[] {
  if (typeof text !== 'string') return [''];
  if (text.length <= firstBudget) return [text];
  const characters = Array.from(text);
  const cards: string[] = [];
  for (let start = 0; start < characters.length;) {
    const length = start === 0 ? firstBudget : budget;
    let end = Math.min(start + length, characters.length);
    if (end < characters.length) {
      // Look back for a word boundary near the end without creating
      // nearly-empty cards when a manuscript uses an unbroken word.
      const minimum = start + Math.floor(length / 2);
      let boundary = end;
      while (boundary > minimum && !/\s/.test(characters[boundary])) boundary -= 1;
      if (boundary > minimum) end = boundary;
    }
    cards.push(characters.slice(start, end).join(''));
    start = end;
  }
  return cards;
}


function approximateCharacterWidth(text: string): number {
  return Array.from(text).reduce((total, character) =>
    total + (/^[a-ln-vx-z0-9 .,!?'-]$/i.test(character) ? 0.62 : 1), 0);
}

function renderedRows(text: string, width: number): number {
  return text.split(/\r\n|\r|\n/).reduce((total, line) =>
    total + Math.max(1, Math.ceil(approximateCharacterWidth(line) / width)), 0);
}

function carouselStructuredPieces(text: string, maxLength: number, maxRows: number, width: number): string[] {
  if (text.length <= maxLength && renderedRows(text, width) <= maxRows) return [text];
  const length = Math.min(maxLength, (maxRows - 1) * width);
  const lines = text.match(/[^\r\n]*(?:\r\n|\r|\n|$)/g) ?? [];
  const pieces: string[] = [];
  let current = '';
  for (const line of lines) {
    for (const part of carouselTextCards(line, length)) {
      if (!part) continue;
      const combined = current + part;
      if (current && (combined.length > length || renderedRows(combined, width) > maxRows)) {
        pieces.push(current);
        current = part;
      } else {
        current = combined;
      }
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

export function paginateArticleTeaReferences(teas: ArticleTeaReference[]): ArticleTeaReference[][] {
  const pages: ArticleTeaReference[][] = [];
  let page: ArticleTeaReference[] = [];
  let usedRows = 0;
  for (const tea of teas) {
    // A name line has roughly twice the height of a detail line. Keep room
    // for the card title and imprint when several saved names need wrapping.
    const nameRows = Math.max(1, Math.ceil(approximateCharacterWidth(tea.name) / 23));
    const detailRows = Math.ceil(approximateCharacterWidth(tea.detail) / 39);
    const rows = nameRows * 2 + detailRows + 1.5;
    if (page.length && (page.length === ARTICLE_TEAS_PER_PAGE || rows + usedRows > CAROUSEL_TEA_PAGE_BUDGET)) {
      pages.push(page);
      page = [];
      usedRows = 0;
    }
    page.push(tea);
    usedRows += rows;
  }
  if (page.length) pages.push(page);
  return pages;
}

export function paginateQaItems<T extends { q: string; a: string }>(items: T[]): T[][] {
  return items.map(item => [item]);
}

function interviewCards({ q, a }: { q: string; a: string }) {
  const budget = CAROUSEL_PARAGRAPH_BUDGET;
  const question = typeof q === 'string' ? q : '';
  const answer = typeof a === 'string' ? a : '';
  if (question.length + answer.length <= budget) return [{ q: question, a: answer }];

  const questions = carouselTextCards(question, budget);
  const finalQuestion = questions.pop() ?? '';
  const firstAnswerBudget = budget - finalQuestion.length;
  const combinesQuestionAndAnswer = firstAnswerBudget >= budget / 3;
  const answers = carouselTextCards(answer, budget, combinesQuestionAndAnswer ? firstAnswerBudget : budget);
  return [
    ...questions.map(q => ({ q, a: '' })),
    { q: finalQuestion, a: combinesQuestionAndAnswer ? answers.shift() ?? '' : '' },
    ...answers.map(a => ({ q: '', a })),
  ].filter(item => item.q || item.a);
}

// The fixed canvas gives a long very wide credit fewer words per line. Leave
// room for the heading and imprint even when a credit wraps at word boundaries.
const CREDIT_ROWS_PER_PAGE = 15;
const CREDIT_ROW_WIDTH = 22;

function carouselRowCards(lines: string[], preserveLineBreaks = false): string[][] {
  const savedLines = Array.isArray(lines) ? lines.filter(line => typeof line === 'string') : [];
  const cards: string[][] = [];
  let card: string[] = [];
  let rows = 0;
  const length = CREDIT_ROWS_PER_PAGE * CREDIT_ROW_WIDTH;
  for (const line of savedLines) {
    const parts = preserveLineBreaks
      ? carouselStructuredPieces(line, length, CREDIT_ROWS_PER_PAGE, CREDIT_ROW_WIDTH)
      : carouselTextCards(line, length);
    for (const piece of parts) {
      const pieceRows = preserveLineBreaks ? renderedRows(piece, CREDIT_ROW_WIDTH)
        : Math.max(1, Math.ceil(approximateCharacterWidth(piece) / CREDIT_ROW_WIDTH));
      if (card.length && rows + pieceRows > CREDIT_ROWS_PER_PAGE) {
        cards.push(card);
        card = [];
        rows = 0;
      }
      card.push(piece);
      rows += pieceRows;
    }
  }
  return [...cards, card];
}


type MethodPage = Extract<Page, { kind: 'recipe' }>;

function carouselRecipeCards(recipe: MethodPage): MethodPage[] {
  const pages: MethodPage[] = [];
  const rowBudget = 20;
  const rowWidth = 35;
  let rows = 0;
  let page: MethodPage = { kind: 'recipe', title: recipe.title, ingredients: [], steps: [], stepNumbers: [] };
  const nextPage = () => {
    pages.push(page);
    page = { kind: 'recipe', title: recipe.title, ingredients: [], steps: [], stepNumbers: [], continuation: true };
    rows = 0;
  };
  const layOut = (text: string, place: (line: string, continued: boolean) => void) => {
    carouselStructuredPieces(text, 450, rowBudget - 1, rowWidth).forEach((line, index) => {
      const height = renderedRows(line, rowWidth) + 0.6;
      if (rows && rows + height > rowBudget) nextPage();
      place(line, index > 0);
      rows += height;
    });
  };
  const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients.filter(item => typeof item === 'string') : [];
  const steps = Array.isArray(recipe.steps) ? recipe.steps.filter(item => typeof item === 'string') : [];
  ingredients.forEach(ingredient => layOut(ingredient, line => page.ingredients.push(line)));
  steps.forEach((step, index) => layOut(step, (line, continued) => {
    page.steps.push(line);
    page.stepNumbers!.push({ number: index + 1, continued });
  }));
  if (typeof recipe.pairing === 'string' && recipe.pairing) {
    if (rows) rows += 2;
    layOut(recipe.pairing, (line, continued) => {
      if (page.pairing !== undefined) nextPage();
      page.pairing = line;
      page.pairingContinued = continued ? true : undefined;
    });
  }
  return [...pages, page];
}

type TastingNote = Extract<Page, { kind: 'tasting_notes' }>['items'][number];

function carouselTastingCards(value: TastingNote[]): TastingNote[][] {
  const items = Array.isArray(value) ? value.filter(item => typeof item?.label === 'string' && typeof item.note === 'string') : [];
  const cards: TastingNote[][] = [];
  let card: TastingNote[] = [];
  let rows = 0;
  const place = (label: string, note: string) => {
    const height = Math.max(renderedRows(label, 12), renderedRows(note, 23)) + 0.8;
    if (card.length && rows + height > 20) {
      cards.push(card);
      card = [];
      rows = 0;
    }
    card.push({ label, note });
    rows += height;
  };
  for (const item of items) {
    const labels = carouselStructuredPieces(item.label, 150, 18, 12);
    const lastLabel = labels.pop() ?? '';
    labels.forEach(label => place(label, ''));
    carouselStructuredPieces(item.note, 330, 18, 23).forEach((note, index) => place(index === 0 ? lastLabel : '', note));
  }
  return [...cards, card];
}

// Older reading positions refer to earlier page layouts. Keep their start indices while splitting cards.
export function paginateCarousel(originalPages: Page[]) {
  const pages: Page[] = [];
  const pageStarts: number[] = [];
  const continuationStarts: number[] = [];
  const inlineTeaStarts: number[] = [];
  const longTextStarts: number[] = [];
  const creditStarts: number[] = [];
  const push = (card: Page) => {
    creditStarts.push(pages.length);
    pages.push(card);
  };
  for (const page of originalPages) {
    if (page.kind === 'tea_references' && page.inline) {
      inlineTeaStarts.push(pages.length);
      longTextStarts.push(pages.length);
      push(page);
      continue;
    }
    pageStarts.push(pages.length);
    if (page.kind === 'quote') {
      continuationStarts.push(pages.length);
      inlineTeaStarts.push(pages.length);
      const cards = carouselTextCards(page.text, CAROUSEL_QUOTE_BUDGET);
      for (const [index, text] of cards.entries()) {
        longTextStarts.push(pages.length);
        push({
          ...page, text,
          continuation: index > 0 ? true : undefined,
          anchorId: index === 0 ? page.anchorId : undefined,
          attribution: index === cards.length - 1 ? page.attribution : undefined,
        });
      }
      continue;
    }
    if (page.kind === 'qa') {
      continuationStarts.push(pages.length);
      inlineTeaStarts.push(pages.length);
      for (const item of page.items.flatMap(interviewCards)) {
        longTextStarts.push(pages.length);
        push({ ...page, items: [item] });
      }
      continue;
    }
    if (page.kind === 'recipe' || page.kind === 'list' || page.kind === 'tasting_notes') {
      continuationStarts.push(pages.length);
      inlineTeaStarts.push(pages.length);
      longTextStarts.push(pages.length);
      creditStarts.push(pages.length);
      const cards = page.kind === 'recipe' ? carouselRecipeCards(page)
        : page.kind === 'tasting_notes' ? carouselTastingCards(page.items).map(items => ({ ...page, items }))
          : carouselRowCards(page.items, true).map((items, index) => ({ ...page, items, title: index === 0 ? page.title : undefined }));
      pages.push(...cards);
      continue;
    }
    if (page.kind === 'back_matter') {
      continuationStarts.push(pages.length);
      inlineTeaStarts.push(pages.length);
      longTextStarts.push(pages.length);
      for (const lines of carouselRowCards(page.lines)) push({ ...page, lines });
      continue;
    }
    const cards = page.kind === 'paragraph_styled'
      ? carouselTextCards(page.text, CAROUSEL_PARAGRAPH_BUDGET).map(text => ({ ...page, text }))
      : [page];
    for (const card of cards) {
      continuationStarts.push(pages.length);
      inlineTeaStarts.push(pages.length);
      longTextStarts.push(pages.length);
      push(card);
    }
  }
  return { pages, pageStarts, continuationStarts, inlineTeaStarts, longTextStarts, creditStarts };
}
