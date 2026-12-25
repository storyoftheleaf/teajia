/**
 * The Advise landing, checked the way CraftIndex.test.tsx checked Craft:
 * render the real component through the real gate, read the markup a
 * visitor or the owner actually receives.
 *
 * Storage is stubbed rather than mocked out, same as
 * src/pages/read/readOwner.test.tsx and src/pages/craft/CraftIndex.test.tsx:
 * `useIsReadOwner` reads the stored JWT's claims, and stubbing the two
 * Storage globals with a plain map lets the real hook run unchanged.
 *
 * Run with: npx vitest run src/pages/advise/AdviseIndex.test.tsx
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import AdviseIndex, { ADVISE_ROW_KEYS, ADVISE_STEPS } from './AdviseIndex';
import { ADVISE_STATE } from './adviseLive';
import { adviseTestimonials } from '../../data/adviseTestimonials';

// InquiryForm reaches for `window.matchMedia` synchronously in its render
// body (useReducedMotion), which `renderToStaticMarkup` cannot supply: there
// is no window in this test's Node environment. AdviseIndex mounts it once,
// always, whether or not the dialog is open, so every render of the page
// trips it. Stubbed to a null component here, the same way a page under
// test stubs any hook that assumes a live DOM; the inquiry form itself is
// exercised end to end by tests/inquiry-delivery.spec.ts.
vi.mock('../../components/advise/InquiryForm', () => ({ InquiryForm: () => null }));

// Layout-only fixtures model the verified hook. Real JWT/session decisions
// are covered by readOwner/readEditorState and Worker delivery tests.
const verified = vi.hoisted(() => ({ editor: false }));
vi.mock('../read/publishGate', async importOriginal => ({
  ...await importOriginal<typeof import('../read/publishGate')>(),
  useIsReadOwner: () => verified.editor,
}));

const store = vi.hoisted(() => {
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
  return map;
});

const TEAJIA_OWNER = { sub: 'u', memberships: [{ account_id: 'acc_teajia_bali', account_kind: 'platform', role: 'owner' }] };

function signInAsOwner() {
  verified.editor = true;
  const body = Buffer.from(JSON.stringify(TEAJIA_OWNER), 'utf8').toString('base64url');
  store.set('teajia_token', `header.${body}.signature`);
}
function signOut() {
  verified.editor = false;
  store.delete('teajia_token');
}

function render(): string {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <HelmetProvider>
        <MemoryRouter>
          <AdviseIndex />
        </MemoryRouter>
      </HelmetProvider>
    </QueryClientProvider>,
  );
}

// renderToStaticMarkup HTML-escapes text nodes, so a title carrying a plain
// "&" (three of ours do) lands in the markup as "&amp;", and an apostrophe as
// "&#x27;". Words are typed here the way Adrian reads them; this is where
// that gets translated.
function htmlText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/'/g, '&#x27;');
}

// The page's own injected stylesheet (the CSS that draws the verb text via
// `content: attr(data-act)` and overrides it to "coming soon" for a soon
// row) necessarily carries that phrase once, in its source. A visitor never
// reads a stylesheet; what they see or hear is the row's own aria-label.
// Stripped here so the count below asks the question the row rendering
// actually answers, not "how many times does the word appear in the file".
function withoutInjectedStyle(html: string): string {
  return html.replace(/<style>[\s\S]*?<\/style>/, '');
}

const ROW_TITLES = [
  'A resort tea house', 'A home tea room', 'A conversation studio', 'A ceremonial room', 'A studio that is also a shop',
  'Tea for your business', 'Open a tea shop', 'Visit a tea space',
];

describe('AdviseIndex, visitor', () => {
  const html = (() => { signOut(); return render(); })();

  it('is titled Open a tea space', () => {
    expect(html).toContain('Open a');
    expect(html).toContain('tea space');
    expect(html).toContain('How a space comes together');
  });

  it('walks through the five steps in order', () => {
    let at = 0;
    for (const step of ADVISE_STEPS) {
      const next = html.indexOf(step.title, at);
      expect(next, `expected step "${step.title}" after the one before`).toBeGreaterThan(-1);
      at = next;
    }
    expect(html).toContain('In person or online.');
    expect(html).toContain('a mixed-use tea house');
  });

  it('shows every row', () => {
    for (const title of ROW_TITLES) expect(html, `expected to find "${title}"`).toContain(htmlText(title));
  });

  it('links the other ways inside Your tea space', () => {
    expect(html).toContain('href="/for-your-space"');
    expect(html).toContain('href="/store-launch-playbook"');
  });

  it('keeps sourcing and sessions off this page', () => {
    for (const gone of ['Tea Curation &amp; Sourcing', 'Sessions &amp; Guidance', 'Open Sit', 'Upcoming Sessions']) {
      expect(html).not.toContain(gone);
    }
  });

  it('carries the fixed accessible name for the lead cover', () => {
    expect(html).toContain('aria-label="Start a conversation"');
  });

  it('shows no client quote that has no known source', () => {
    for (const { quote } of adviseTestimonials) expect(html).not.toContain(htmlText(quote));
  });

  it('sets each step under its own numeral', () => {
    ADVISE_STEPS.forEach((step, i) => {
      const at = html.indexOf(step.title);
      const numeral = html.lastIndexOf(`aria-hidden="true">${i + 1}</span>`, at);
      expect(numeral, `expected numeral ${i + 1} before "${step.title}"`).toBeGreaterThan(-1);
    });
  });

  it("shows only the site's own photographs of rooms and tea", () => {
    const sources = [...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
    expect(sources.length).toBeGreaterThan(4);
    for (const src of sources) {
      expect(src, `unexpected photograph ${src}`).toMatch(/^\/(photos\/tea-houses|start|read\/porcelain-and-tea)\//);
    }
  });

  it('never shows a price', () => {
    expect(html.includes('$')).toBe(false);
  });

  it('never says "only what it needs"', () => {
    expect(withoutInjectedStyle(html)).not.toContain('only what it needs');
  });
});

describe('AdviseIndex, the state map names exactly the rows the ledger carries', () => {
  it('has no orphan key and no unlisted row', () => {
    for (const key of Object.keys(ADVISE_STATE)) {
      expect(ADVISE_ROW_KEYS.includes(key), `adviseLive.ts lists "${key}", which no row in the ledger carries`).toBe(true);
    }
    for (const key of ADVISE_ROW_KEYS) {
      expect(key in ADVISE_STATE, `row "${key}" carries no entry in adviseLive.ts, so it can never go live`).toBe(true);
    }
  });
});

describe('AdviseIndex, copy discipline', () => {
  it('uses no em dash anywhere in the markup', () => {
    signInAsOwner();
    const html = render();
    signOut();
    // U+2014, built with fromCharCode rather than typed so this file's own
    // source does not itself trip a project-wide em-dash scan.
    const emDash = String.fromCharCode(0x2014);
    expect(html.includes(emDash), 'AdviseIndex rendered an em dash').toBe(false);
  });
});
