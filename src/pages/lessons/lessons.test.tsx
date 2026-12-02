/**
 * The four lessons on Read's Lessons shelf, checked the way LessonsIndex.test.tsx
 * checks the index: render the real page and read the markup the owner or a
 * visitor actually receives.
 *
 * What is held here:
 *   - every Wisdom passage a lesson quotes is an approved claim, and the page
 *     really renders it, so a lesson never carries its own copy of tea facts;
 *   - Brewing by Tea Type quotes the brewing passage of every tea family;
 *   - the words follow the house rules (no em dash, gongfu only, the small
 *     handleless cup);
 *   - every link lands on a real route;
 *   - a lesson that is not live shows a visitor only "coming soon".
 *
 * Run with: npx vitest run src/pages/lessons/lessons.test.tsx
 */
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { GENERATED_CLAIMS } from '../../wisdom/reference/generatedClaims';
import { GENERATED_TEA_REFERENCE_REGISTRY } from '../../wisdom/reference/generatedPages';
import { TEA_REFERENCE_ROUTE_PATHS } from '../../wisdom/reference/previewMode';
import { LEARN_CURRICULUM } from '../../constants';
import SixFoundations, { FOUNDATIONS, FOUNDATION_CLAIMS } from './SixFoundations';
import BrewingByType, { BREWING_CLAIMS } from './BrewingByType';
import ThreeJourneys, { JOURNEY_CLAIMS } from './ThreeJourneys';
import ReadingAndListening, { READING_GROUPS } from './ReadingAndListening';
import LessonsHub, { LESSON_VIEWS } from './LessonsHub';
import { LESSON_STATE } from './lessonsLive';

const verified = vi.hoisted(() => ({ editor: false }));
vi.mock('../read/publishGate', async importOriginal => ({
  ...await importOriginal<typeof import('../read/publishGate')>(),
  useIsReadOwner: () => verified.editor,
}));
// The teas linked to a foundation come from the API; none are linked here.
vi.mock('../../components/reader/ProductReferences', () => ({ useProductReferences: () => [] }));

vi.hoisted(() => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: () => null,
    length: 0,
  };
  (globalThis as Record<string, unknown>).localStorage = storage;
  (globalThis as Record<string, unknown>).sessionStorage = storage;
});

function render(node: React.ReactNode, at = '/read/lessons'): string {
  return renderToStaticMarkup(
    <HelmetProvider>
      <MemoryRouter initialEntries={[at]}>{node}</MemoryRouter>
    </HelmetProvider>,
  );
}

function asOwner(node: React.ReactNode, at?: string): string {
  verified.editor = true;
  try { return render(node, at); } finally { verified.editor = false; }
}

/** React escapes text; compare a passage the way it lands in the markup. */
function escaped(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
}

const LESSONS = [
  { name: 'Six Foundations', Page: SixFoundations, claims: FOUNDATION_CLAIMS as readonly string[] },
  { name: 'Brewing by Tea Type', Page: BrewingByType, claims: BREWING_CLAIMS as readonly string[] },
  { name: 'Three Journeys', Page: ThreeJourneys, claims: JOURNEY_CLAIMS as readonly string[] },
  { name: 'Reading and Listening', Page: ReadingAndListening, claims: [] as readonly string[] },
];

describe('the lessons quote the Wisdom Base, never a copy of it', () => {
  const approved = new Map(GENERATED_CLAIMS.filter(c => c.reviewState === 'approved').map(c => [c.claimId, c]));

  it.each(LESSONS.filter(l => l.claims.length > 0).map(l => [l.name, l] as const))('%s: every quoted passage is approved and rendered', (_name, lesson) => {
    const html = asOwner(<lesson.Page />);
    for (const id of lesson.claims) {
      const claim = approved.get(id);
      expect(claim, `${id} is not an approved Wisdom passage`).toBeDefined();
      expect(html, `${id} is listed but not rendered`).toContain(`data-claim="${id}"`);
      expect(html, `${id} is rendered with words other than the Wisdom Base's`).toContain(escaped(claim!.text));
    }
    // Nothing quoted that the list does not name, so the list stays the whole truth.
    const rendered = [...html.matchAll(/data-claim="([^"]+)"/g)].map(m => m[1]);
    for (const id of rendered) expect(lesson.claims, `${id} is rendered but not listed`).toContain(id);
  });

  it('Brewing by Tea Type quotes the brewing passage of every tea family', () => {
    for (const id of ['green', 'white', 'oolong', 'red', 'dark', 'sheng', 'shou']) {
      expect(BREWING_CLAIMS as readonly string[], `no brewing passage for ${id}`).toContain(`${id}:brewing`);
    }
  });

  it('Reading and Listening lists only writing the Wisdom Base cites', () => {
    const known = new Set<string>(GENERATED_TEA_REFERENCE_REGISTRY.sources.map(s => s.sourceId));
    const html = asOwner(<ReadingAndListening />);
    for (const group of READING_GROUPS) for (const id of group.sources) {
      expect(known.has(id), `${id} is not a Wisdom source`).toBe(true);
      expect(html).toContain(`data-source="${id}"`);
    }
  });

  it('Six Foundations keeps the curriculum module ids, so linked teas still show', () => {
    expect(FOUNDATIONS.map(f => f.moduleId)).toEqual(LEARN_CURRICULUM.map(m => m.id));
  });
});

describe('the words follow the house rules', () => {
  const emDash = String.fromCharCode(0x2014);
  it.each(LESSONS.map(l => [l.name, l] as const))('%s', (_name, lesson) => {
    const html = asOwner(<lesson.Page />);
    const text = html.replace(/<[^>]+>/g, ' ').toLowerCase();
    expect(html.includes(emDash), 'an em dash').toBe(false);
    for (const word of ['coffee', 'mug', 'tea bag', 'teabag', 'infuser', 'teaspoon', 'western style', 'western-style', 'large pot', 'teapot of']) {
      expect(text.includes(word), `"${word}"`).toBe(false);
    }
  });
});

describe('every link in a lesson lands somewhere real', () => {
  const APP_TSX = fs.readFileSync(path.resolve(__dirname, '../../App.tsx'), 'utf8');
  const HUB = fs.readFileSync(path.resolve(__dirname, './LessonsHub.tsx'), 'utf8');
  const routes = [...APP_TSX.matchAll(/<Route\s+path="([^"]+)"/g)].map(m => m[1]).concat(Object.values(TEA_REFERENCE_ROUTE_PATHS));
  const patterns = routes.map(r => new RegExp(`^${r.replace(/:[a-zA-Z]+/g, '[^/]+').replace(/\*/g, '.*')}$`));
  const views = new Set([...HUB.matchAll(/case '([a-z-]+)':/g)].map(m => m[1]));

  const hrefs = [...new Set(LESSONS.flatMap(l => [...asOwner(<l.Page />).matchAll(/<a\s[^>]*href="(\/[^"#]*)/g)].map(m => m[1].replace(/&amp;/g, '&'))))];

  it('found links to check', () => expect(hrefs.length).toBeGreaterThan(20));

  it.each(hrefs)('%s', (href) => {
    const [pathname, query] = href.split('?');
    expect(patterns.some(p => p.test(pathname)), `${pathname} is not a route in App.tsx`).toBe(true);
    if (query) expect(views.has(new URLSearchParams(query).get('v') ?? ''), `${href} is not a lesson view`).toBe(true);
  });
});

describe('a lesson that is not live stays the owner\'s', () => {
  const notLive = Object.entries(LESSON_VIEWS).filter(([, key]) => LESSON_STATE[key] !== 'live');

  it('none of the four is live yet', () => expect(notLive.length).toBe(4));

  it.each(notLive)('?v=%s shows a visitor only "coming soon"', (view) => {
    const html = render(<LessonsHub />, `/read/lessons?v=${view}`);
    expect(html).toContain('Coming soon');
    expect(html).not.toContain('data-claim=');
  });

  it.each(notLive)('?v=%s opens the lesson for the owner', (view) => {
    const html = asOwner(<LessonsHub />, `/read/lessons?v=${view}`);
    expect(html).not.toContain('Coming soon');
  });
});
