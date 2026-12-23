/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║  TEAJIA DESIGN SYSTEM, "Espresso + Gold"                      ║
 * ║  Single source of truth for all visual decisions.               ║
 * ║                                                                 ║
 * ║  Typography:  Cormorant Garamond · Lora · Plus Jakarta Sans      ║
 * ║  Palette:     Warm espresso-and-gold, dark/light via CSS vars   ║
 * ║  Textures:    SVG grain, paper weave, fabric overlay            ║
 * ║  Philosophy:  Editorial calm. Nothing shouts. Everything hums.  ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

import { normalizeTeaType, NON_TEA_TYPES, type TeaType as WisdomTeaType } from './wisdom/vocabulary';

// ─────────────────────────────────────────────────────────────
// 1. TYPOGRAPHY
// ─────────────────────────────────────────────────────────────

/**
 * Font Roles:
 *
 *   DISPLAY   : Cormorant Garamond 400
 *                Article titles, page headings, hero text, card titles.
 *                Old Style serif with warmth and gravitas.
 *
 *   BODY      : Lora 400 (reading), 400 italic (subtitles)
 *                Long-form articles, descriptions, editorial prose.
 *                Calligraphic serif optimized for screen reading.
 *
 *   UI / SANS : Plus Jakarta Sans 300–600
 *                Labels, navigation, tags, buttons, metadata.
 *                Geometric but soft, warmer than Inter, better at small sizes.
 *
 *   NUMERAL   : Lora 400/500
 *                Prices, weights, quantities, technical metadata.
 *                The body face, so a price reads as part of its line. Its
 *                figures sit flat on the baseline, which is the rule.
 *                Still keyed as `mono` throughout for history; nothing on
 *                this site is set in an actual monospace.
 *
 *   CHINESE   : Noto Serif SC (body), Yan Brush + Ma Shan Zheng (calligraphy, --font-brush)
 *                Chinese product names and tea card watermarks.
 */

export const FONT_STACKS = {
  display: ['Cormorant Garamond', 'Noto Serif SC', 'Georgia', 'serif'],
  body:    ['Lora', 'Noto Serif SC', 'Georgia', 'serif'],
  caption: ['Plus Jakarta Sans', 'system-ui', 'sans-serif'],
  sans:    ['Plus Jakarta Sans', 'system-ui', 'sans-serif'],
  // The numeral face. Named `mono` for history only: nothing here is
  // monospaced, and no price on this site has been set in a monospace since
  // the stack was first rebound.
  //
  // The same face as `body`, deliberately, so a price reads as part of the
  // line it sits in rather than as a foreign object. The previous stack was
  // Plus Jakarta Sans at weight 500, and a medium-weight geometric sans made
  // the price the heaviest thing on a card whose name is set in Cormorant.
  //
  // Lora's figures sit flat on the baseline, which is the rule: measured on
  // the running site, its lowest figure falls 1.7% below the line, the same
  // as its letter O, so that is the roundness of a curve and not a descender.
  // Cormorant is the face that fails here and the reason the rule exists: it
  // ships an old-style set it reaches for unasked, where 3, 5, 7 and 9 hang
  // as far below the line as a lowercase y. Never set a price in it without
  // forcing lining figures.
  //
  // Kept as its own entry rather than pointed at `body` so the numeral face
  // can be changed without touching reading text.
  //
  // The `.num` helper and the `font-mono` utility both resolve here.
  mono:    ['Lora', 'Georgia', 'serif'],
  chinese: ['Noto Serif SC', 'serif'],
  chineseCalligraphy: ['Yan Brush', 'Ma Shan Zheng Fill', 'Ma Shan Zheng', 'Noto Serif SC', 'cursive'],
} as const;

export const TYPE_SCALE = {
  /** Page titles, hero headings: Cormorant Garamond 400 (300 hairline strokes broke up in sunlight) */
  display: {
    fontFamily: 'display',
    fontWeight: 400,
    fontSize: 'clamp(32px, 4.8vw, 48px)',
    lineHeight: 1.12,
    letterSpacing: '0.01em',
  },

  /** Section headings: Cormorant Garamond 500 (weight contrast against h1 creates hierarchy) */
  h2: {
    fontFamily: 'display',
    fontWeight: 500,
    fontSize: 'clamp(24px, 3.5vw, 32px)',
    lineHeight: 1.2,
    letterSpacing: '0.01em',
  },

  /** Card titles, drawer headings: Cormorant Garamond 400 (bridges h2→body gap) */
  h3: {
    fontFamily: 'display',
    fontWeight: 400,
    fontSize: '19px',
    lineHeight: 1.3,
    letterSpacing: '0.01em',
  },

  /** Descriptive subtitles, poetic text: Lora 400 italic (300 was too thin on non-retina) */
  subtitle: {
    fontFamily: 'body',
    fontWeight: 400,
    fontStyle: 'italic' as const,
    fontSize: '17px',
    lineHeight: 1.4,
  },

  /** Article text, long-form reading: Lora 400 (tighter leading: 1.7 reduces float) */
  body: {
    fontFamily: 'body',
    fontWeight: 400,
    fontSize: '17px',
    lineHeight: 1.7,
  },

  /** Captions, secondary text: Lora 400 (300 was too thin on non-retina / outdoors) */
  bodyLight: {
    fontFamily: 'body',
    fontWeight: 400,
    fontSize: '15px',
    lineHeight: 1.65,
  },

  /** Tags, categories, metadata: Plus Jakarta Sans 400 uppercase (11px, tighter tracking) */
  label: {
    fontFamily: 'sans',
    fontWeight: 400,
    fontSize: '11px',
    lineHeight: 1.4,
    letterSpacing: '1.2px',
    textTransform: 'uppercase' as const,
  },

  /** Nav items, section headers: Plus Jakarta Sans 400 uppercase */
  nav: {
    fontFamily: 'sans',
    fontWeight: 400,
    fontSize: '12px',
    lineHeight: 1.4,
    letterSpacing: '1px',
    textTransform: 'uppercase' as const,
  },

  /** Interactive text, buttons: Plus Jakarta Sans 400 */
  link: {
    fontFamily: 'sans',
    fontWeight: 400,
    fontSize: '14px',
    letterSpacing: '0.2px',
  },

  /** Prices, hex codes, specs: Lora 400 at 11px. Flat figures, no dips. */
  mono: {
    fontFamily: 'mono',
    fontWeight: 400,
    fontSize: '11px',
  },
} as const;

/** Tailwind class presets for common typography patterns */
/**
 * Role classes for common typography. Each is one class in
 * src/styles/tokens.css (the master style file), which owns the face, size,
 * weight, leading, tracking and, for headings, the colour. Change the role
 * there (--fs-page-title, --text-page-title, ...) and every use changes.
 */
export const TYPOGRAPHY_CLASSES = {
  h1:        'type-page-title',
  h2:        'type-section-heading',
  h3:        'type-card-title',
  subtitle:  'type-subtitle',
  body:      'type-body',
  bodyLight: 'type-small',
  label:     'type-label',
  nav:       'type-nav',
  link:      'type-link',
  mono:      'type-price',
  // Sidebar nav: Adrian feedback: 15/13 was too small, lifted to 17/15.
  // Group labels (BROWSE / MANAGE / CURATE micro-caps) are sans 10 semibold.
  navSidebar:      'type-sidebar',
  navSidebarChild: 'type-sidebar-child',
  navSidebarGroup: 'type-sidebar-group',
  accountMeta:     'type-meta',
} as const;

/** Tailwind's text-xs ... text-5xl, read from tokens.css (--fs-xs ...). */
export const FONT_SIZES = {
  xs:   'var(--fs-xs)',    // 12px
  sm:   'var(--fs-sm)',    // 14px
  base: 'var(--fs-base)',  // 16px
  lg:   'var(--fs-lg)',    // 18px
  xl:   'var(--fs-xl)',    // 20px
  '2xl': 'var(--fs-2xl)',  // 24px
  '3xl': 'var(--fs-3xl)',  // 30px
  '4xl': 'var(--fs-4xl)',  // 36px
  '5xl': 'var(--fs-5xl)',  // 48px
} as const;

/**
 * UI text scale, named pixel stops for high-frequency UI sizes.
 * Each stop maps directly to its pixel value, producing utility classes
 * like `text-ui-10` → font-size: 10px. Use these instead of arbitrary
 * `text-[Npx]` for any value that has a defined stop.
 */
export const UI_TEXT_SCALE = {
  'ui-8': 'var(--fs-ui-8)',
  'ui-9': 'var(--fs-ui-9)',
  'ui-10': 'var(--fs-ui-10)',
  'ui-11': 'var(--fs-ui-11)',
  'ui-12': 'var(--fs-ui-12)',
  'ui-13': 'var(--fs-ui-13)',
  'ui-14': 'var(--fs-ui-14)',
  'ui-15': 'var(--fs-ui-15)',
  'ui-16': 'var(--fs-ui-16)',
  'ui-17': 'var(--fs-ui-17)',
  'ui-18': 'var(--fs-ui-18)',
  'ui-19': 'var(--fs-ui-19)',
  'ui-20': 'var(--fs-ui-20)',
  'ui-22': 'var(--fs-ui-22)',
  'ui-24': 'var(--fs-ui-24)',
  'ui-26': 'var(--fs-ui-26)',
  'ui-28': 'var(--fs-ui-28)',
  'ui-30': 'var(--fs-ui-30)',
  'ui-32': 'var(--fs-ui-32)',
  'ui-34': 'var(--fs-ui-34)',
  'ui-36': 'var(--fs-ui-36)',
  'ui-40': 'var(--fs-ui-40)',
  'ui-48': 'var(--fs-ui-48)',
} as const;

/**
 * Font size by role, as Tailwind utilities (text-page-title, text-body, ...).
 * Same knobs as the type-* classes in tokens.css; use these when only the
 * size and leading are wanted.
 */
export const ROLE_TEXT_SCALE = {
  'page-title':      ['var(--fs-page-title)', { lineHeight: 'var(--lh-page-title)' }],
  'section-heading': ['var(--fs-section-heading)', { lineHeight: 'var(--lh-section-heading)' }],
  'card-title':      ['var(--fs-card-title)', { lineHeight: 'var(--lh-card-title)' }],
  body:              ['var(--fs-body)', { lineHeight: 'var(--lh-body)' }],
  small:             ['var(--fs-small)', { lineHeight: 'var(--lh-small)' }],
  label:             'var(--fs-label)',
  nav:               'var(--fs-nav)',
  link:              'var(--fs-link)',
  meta:              'var(--fs-meta)',
  price:             'var(--fs-price)',
  button:            'var(--fs-button)',
  field:             'var(--fs-field)',
  'admin-table':     'var(--fs-admin-table)',
  'article-body':    ['var(--fs-article-body)', { lineHeight: 'var(--lh-article-body)' }],
  'article-lead':    ['var(--fs-article-lead)', { lineHeight: 'var(--lh-article-lead)' }],
} as const;

export const FONT_WEIGHTS = {
  light:    400,   // no weight 300 anywhere (Adrian, 2026-12-20); = --fw-light
  normal:   400,
  medium:   500,
  semibold: 600,
  bold:     700,
} as const;

export const LINE_HEIGHTS = {
  tight:   'var(--lh-tight)',    // Display headings
  snug:    'var(--lh-snug)',     // H2 headings
  normal:  'var(--lh-normal)',   // Subtitles, labels
  relaxed: 'var(--lh-relaxed)',  // UI text
  loose:   'var(--lh-loose)',    // Body light (captions)
  reading: 'var(--lh-reading)',  // Body / article text
} as const;

/**
 * Letter-spacing scale. Editorial typography lives in the 0.01em–0.04em range
 * for headings; uppercase labels and nav use wider tracking (0.1em–0.2em).
 * Phase C will migrate the ~30 arbitrary `tracking-[Xem]` sites onto this scale.
 */
export const LETTER_SPACING = {
  tighter: '-0.02em',  // Display headlines that need optical tightening
  tight:   '-0.01em',  // Large display, slightly tightened
  normal:  '0',        // Body default
  wide:    '0.01em',   // Headings (h1, h2, h3)
  wider:   '0.04em',   // Sidebar nav, account meta
  widest:  '0.1em',    // Uppercase labels (loose)
  caps:    '0.15em',   // Uppercase eyebrow labels
  display: '0.2em',    // Spaced caps for editorial display
} as const;

/**
 * Backdrop-blur scale. Tailwind's defaults cover most cases; this is here so
 * future audits don't re-introduce the missing-scale finding when components
 * reach for arbitrary `backdrop-blur-[Xpx]` values.
 */
export const BACKDROP_BLUR = {
  none: '0',
  sm:   '4px',
  base: '8px',
  md:   '12px',
  lg:   '16px',
  xl:   '24px',
} as const;


// ─────────────────────────────────────────────────────────────
// 1b. Z-INDEX SCALE
// ─────────────────────────────────────────────────────────────

/**
 * Semantic z-index scale. Every layered element must use one of these
 * values (via Tailwind `z-base` … `z-priority` utilities or the JS constant).
 *
 * The scale is intentionally compact (0–60) so that stacking conflicts
 * are obvious. NEVER use arbitrary `z-[NNN]` values.
 */
export const Z_INDEX = {
  base: 0,        // Normal content flow
  dropdown: 10,   // Dropdowns, tooltips, popovers
  sticky: 20,     // Sticky headers, bottom tab bar, floating action buttons
  overlay: 30,    // Backdrop overlays (dim background)
  drawer: 35,     // Side drawers, cart panel
  modal: 40,      // Modal dialogs
  toast: 50,      // Toast notifications (above modals)
  priority: 60,   // Skip links, critical accessibility UI
} as const;


// ─────────────────────────────────────────────────────────────
// 2. COLOR PALETTE, "Espresso + Gold"
// ─────────────────────────────────────────────────────────────

/**
 * At runtime, colors switch via CSS custom properties (--tea-*).
 * These are the canonical hex/rgba values for each mode.
 *
 * CSS Variables (set on :root):
 *   --tea-bg, --tea-surface, --tea-elevated,
 *   --tea-text, --tea-text-sec, --tea-text-dim,
 *   --tea-gold, --tea-gold-lt,
 *   --tea-border, --tea-accent-sub
 */

export const COLORS = {
  dark: {
    bg:        '#1a1714',                  // Cooler espresso, reduced yellow undertone
    surface:   '#2a2622',                  // Primary surface, cards, panels
    elevated:  '#3a3530',                  // Elevated surfaces, modals, popovers
    text:      '#ede4d4',                  // Primary text, cream white
    textSec:   '#cdc0a8',                  // Secondary text: RAISED floor for outdoor legibility (was #b5a892)
    textDim:   '#80735f',                  // Dimmed text, labels, captions
    gold:      '#a58e63',                  // Structural accent, primary buttons, active borders, focus rings
    goldLt:    '#baa581',                  // Light gold, hover states, highlights
    readGold:  '#a58e63',                  // Reading gold, pinned for text (type token names, eyebrow markers, inline code, hover links)
    border:    'rgba(165,142,99,0.08)',    // Subtle gold borders, derived from tea-gold-rgb @ 8%
    accentSub: 'rgba(165,142,99,0.10)',    // Subtle gold backgrounds, derived from tea-gold-rgb @ 10%
    error:     '#c46a5a',                  // Warm terracotta, reds that read on espresso (was #8a3a32 oxblood)
    leaf:      '#5a6e5a',                  // Success only, never decorative
  },
  light: {
    bg:        '#f4ece0',                  // Warm parchment, page background
    surface:   '#e6dbcc',                  // Tinted surface, cards, panels
    elevated:  '#d5c8b4',                  // Elevated surfaces
    text:      '#18130e',                  // Dark espresso text
    textSec:   '#443a2c',                  // Secondary text: RAISED floor (was #5e5342)
    textDim:   '#9a8c78',                  // Dimmed text
    gold:      '#8e6d2e',                  // Darker gold for light backgrounds
    goldLt:    '#a88340',                  // Light gold variant
    readGold:  '#8e6d2e',                  // Reading gold, pinned for text
    border:    'rgba(142,109,46,0.1)',     // Warm borders
    accentSub: 'rgba(142,109,46,0.07)',    // Subtle accent backgrounds
    error:     '#732a23',                  // Muted oxblood (works on parchment)
    leaf:      '#4a5e4a',                  // Success only
  },
} as const;

/** Utility color aliases, not for component className use */
export const UTIL_COLORS = {
  'tea-green':    '#5A6E5A',
  'tea-moss':     '#2A3430',
  'tea-shadow':   'rgba(0,0,0,0.15)',
} as const;


// ─────────────────────────────────────────────────────────────
// 3. TEA TYPE COLORS
// ─────────────────────────────────────────────────────────────

/**
 * Every tea type has two color sets:
 *   - card:  Muted, sophisticated tones for card badges/accents on dark backgrounds
 *   - vivid: Brighter values for SVG illustrations and light-background contexts
 */

type ColorSet = { card: string; vivid: string };

// Typed against the wisdom base's TeaType so a missing or extra key is a compile
// error. 'Teaware' and 'Misc' are the wisdom base's NON_TEA_TYPES, not teas,
// but the same product records carry them.
export const TEA_TYPE_COLORS: Record<WisdomTeaType | typeof NON_TEA_TYPES[number], ColorSet> = {
  Green:   { card: '#859F85', vivid: '#a3ad7a' },
  Yellow:  { card: '#D4C586', vivid: '#cdb769' },
  White:   { card: '#D6D3CD', vivid: '#d3cab4' },
  Oolong:  { card: '#C4A484', vivid: '#c2854a' },
  Red:     { card: '#A67B70', vivid: '#c07257' },
  Dark:    { card: '#8B8C89', vivid: '#a3806a' },
  Shou:    { card: '#5C544E', vivid: '#a06a63' },
  Sheng:   { card: '#98A67B', vivid: '#b3a561' },
  Herbal:  { card: '#BFA09E', vivid: '#b88d8c' },
  Teaware: { card: '#C4A484', vivid: '#a87f68' },
  Misc:    { card: '#737373', vivid: '#958d80' },
};

export type TeaType = keyof typeof TEA_TYPE_COLORS;

// Kept for reference/back-compat call sites that pass a raw stored value:
// dialects (e.g. 'Black') resolve to their canonical wisdom type before lookup.
const resolveColorKey = (type: string): TeaType => (normalizeTeaType(type) ?? type) as TeaType;

/** Get the card-appropriate color for a tea type. Accepts any historical dialect. */
export const getTeaColor = (type: string): string =>
  TEA_TYPE_COLORS[resolveColorKey(type)]?.card ?? '#737373';

/** The type's mark colour: muted, from what each tea brews or looks like (Adrian,
 *  2026-12-15: the stock mint "is not tea colors"). Accepts any historical dialect. */
export const getTeaVividColor = (type: string): string =>
  TEA_TYPE_COLORS[resolveColorKey(type)]?.vivid ?? '#a3a3a3';


/**
 * Shop ledger tones: the liquor ground behind a product row.
 *
 * The shop has no photography, and one repeated glyph in every row is
 * decoration rather than information. Instead each row carries the colour its
 * tea actually brews: the type's `card` colour, resolved into three roles.
 * Derived, never hand-listed, so a new tea type inherits the treatment without
 * anyone adding a token.
 *
 * These are flat rgb() strings rather than CSS variables because the mix has to
 * happen against the resolved background, and `color-mix()` is not safe on
 * the older Safari versions this shop still sees. Pass the live theme.
 */
type Rgb = readonly [number, number, number];

const THEME_GROUND: Record<'dark' | 'light', { bg: Rgb; text: Rgb; wash: number }> = {
  // Mirrors --tea-bg-rgb / --tea-text-rgb in src/styles/tailwind.css.
  dark:  { bg: [34, 32, 28],    text: [237, 228, 212], wash: 0.13 },
  light: { bg: [244, 236, 224], text: [24, 19, 14],    wash: 0.10 },
};

const hexToRgb = (hex: string): Rgb => {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ] as const;
};

const mix = (a: Rgb, b: Rgb, amountOfB: number): string => {
  const c = (i: 0 | 1 | 2) => Math.round(a[i] * (1 - amountOfB) + b[i] * amountOfB);
  return `rgb(${c(0)}, ${c(1)}, ${c(2)})`;
};

export interface TeaLedgerTones {
  /** Fades left to right across the row so the colour is ground, not a chip. */
  wash: string;
  /** Ground of the vintage block. */
  markBg: string;
  /** Vintage numerals, mixed to hold contrast on `markBg` in both themes. */
  markFg: string;
  /** Filled save state, paired with tea-bg ink for small-label contrast. */
  savedBg: string;
}

/**
 * A row's ground where the type's own card colour turns cold on the shop's
 * brown: white and dark tea went blue grey, sheng went green (Adrian,
 * 2026-12-23, from before and after pictures: straw, brown and old gold).
 */
const LEDGER_GROUND: Partial<Record<TeaType, Rgb>> = {
  White: [221, 192, 141],
  Dark: [141, 105, 81],
  Sheng: [161, 142, 81],
  Shou: [87, 62, 51],
};

/**
 * `washStrength` multiplies the wash alpha for surfaces that are not the
 * shop's own ground.
 *
 * The shop row washes onto `tea-bg`; the order panel washes onto `tea-surface`,
 * which is sixteen points lighter, so the same alpha lands with markedly less
 * contrast and the colour stops being readable at a glance, which is its only
 * job. Same tones, more of them, rather than a second set of colours to keep
 * in step.
 */
export const getTeaLedgerTones = (
  type: string,
  theme: 'light' | 'dark',
  washStrength = 1,
): TeaLedgerTones => {
  const base = LEDGER_GROUND[resolveColorKey(type)] ?? hexToRgb(getTeaColor(type));
  const ground = THEME_GROUND[theme];
  const alpha = Math.min(1, ground.wash * washStrength);
  return {
    wash: `rgba(${base[0]}, ${base[1]}, ${base[2]}, ${alpha})`,
    markBg: mix(base, ground.bg, 0.7),
    markFg: mix(base, ground.text, 0.5),
    savedBg: mix(base, ground.text, 0.6),
  };
};


// ─────────────────────────────────────────────────────────────
// 4. ALCOVE CARD PALETTE
// ─────────────────────────────────────────────────────────────

/**
 * The Alcove card is the premium product display component.
 * It uses the main Espresso+Gold palette: NOT its own color system.
 * The textures, gradients, and processing are Alcove-specific,
 * but the base colors come from the shared palette.
 *
 * These map to --alcove-* CSS variables with main palette fallbacks.
 */

export const ALCOVE_COLORS = {
  bg:            '#18130e',   // --tea-bg
  title:         '#ede4d4',   // --tea-text
  subtitle:      '#80735f',   // --tea-text-dim
  body:          '#b5a892',   // --tea-text-sec
  bodyHighlight: '#ede4d4',   // --tea-text
  note:          '#b5a892',   // --tea-text-sec
  accent:        '#a58e63',   // --tea-gold
  muted:         '#80735f',   // --tea-text-dim
  mutedDark:     '#80735f',   // --tea-text-dim
  success:       '#5A6E5A',   // --tea-green
} as const;


// ─────────────────────────────────────────────────────────────
// 5. GRADIENTS
// ─────────────────────────────────────────────────────────────

export const GRADIENTS = {
  /** Subtle top warmth for card surfaces */
  cardWarmth: 'radial-gradient(ellipse 100% 80% at 50% 0%, rgba(184, 146, 78, 0.03) 0%, transparent 60%)',

  /** Inset panel highlight, recessed alcove feel */
  insetHighlight: 'radial-gradient(ellipse 80% 40% at 70% 0%, rgba(200, 170, 120, 0.04), transparent)',

  /** Light mode inset variant */
  insetHighlightLight: 'radial-gradient(ellipse 80% 40% at 70% 0%, rgba(142, 109, 46, 0.03), transparent)',

  /** Warm section divider, replaces flat border-top */
  divider: 'linear-gradient(90deg, transparent, rgba(184, 146, 78, 0.2) 20%, rgba(184, 146, 78, 0.3) 50%, rgba(184, 146, 78, 0.2) 80%, transparent)',

  /** Sidebar background */
  sidebar: 'linear-gradient(180deg, var(--tea-surface) 0%, rgba(24,19,14,0.95) 100%)',

  /** Pull quote left accent */
  pullQuote: 'linear-gradient(90deg, rgba(184, 146, 78, 0.04) 0%, transparent 80%)',

  /** Image overlays for photo essays and cards */
  imageSheen: 'linear-gradient(90deg, transparent, rgba(200,170,120,0.08), transparent)',

  /** Alcove card top warmth, the signature glow */
  alcoveWarmth: 'radial-gradient(ellipse 70% 50% at 85% 8%, rgba(180,120,40,0.09), transparent)',
  alcoveWarmthSecondary: 'radial-gradient(ellipse 50% 40% at 90% 0%, rgba(200,140,50,0.05), transparent)',

  /** Alcove photo mask, horizontal and vertical fades */
  alcovePhotoMaskH: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.02) 15%, rgba(0,0,0,0.08) 30%, rgba(0,0,0,0.25) 50%, rgba(0,0,0,0.5) 70%, black 90%)',
  alcovePhotoMaskV: 'linear-gradient(to bottom, black 85%, transparent 100%)',

  /** Alcove slider fill */
  alcoveSlider: 'linear-gradient(90deg, rgba(184,146,78,0.45), rgba(184,146,78,0.75))',
} as const;


// ─────────────────────────────────────────────────────────────
// 6. TEXTURES
// ─────────────────────────────────────────────────────────────

/**
 * SVG-based noise and weave patterns applied as background-image.
 * These create the tactile, paper-like feel of the interface.
 *
 * CSS classes:
 *   .texture-overlay  → Full-page grain at opacity 0.06 (fixed position)
 *   .grain-texture    → Multiply-blend grain for surfaces
 *   .fabric-texture   → Subtle linen weave pattern
 *   bg-paper-texture  → Tailwind utility for paper feel
 */

export const TEXTURES = {
  /** Full-page noise overlay, fractalNoise 0.65, 4 octaves, opacity 0.06 */
  grainOverlay: `url("data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,

  /** Denser grain for surfaces, fractalNoise 0.55, 5 octaves, multiply blend */
  surfaceGrain: `url("data:image/svg+xml,%3Csvg viewBox='0 0 512 512' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.55' numOctaves='5' stitchTiles='stitch' seed='2'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23grain)'/%3E%3C/svg%3E")`,

  /** Fine grain for Alcove card inset panels, 0.85 base, 4 octaves, 120px tile */
  alcoveGrain: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,

  /** Paper weave, crossing horizontal and vertical fine lines */
  paperTexture: `repeating-linear-gradient(0deg, transparent, transparent 1px, rgba(180, 165, 140, 0.03) 1px, rgba(180, 165, 140, 0.03) 2px), repeating-linear-gradient(90deg, transparent, transparent 2px, rgba(180, 165, 140, 0.02) 2px, rgba(180, 165, 140, 0.02) 3px)`,

  /** Fabric / linen weave, warm thread pattern */
  fabricTexture: `repeating-linear-gradient(90deg, rgba(200,170,120,0.03) 0px, rgba(200,170,120,0.03) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(0deg, rgba(200,170,120,0.03) 0px, rgba(200,170,120,0.03) 1px, transparent 1px, transparent 4px)`,
} as const;

/** How textures are applied in CSS */
export const TEXTURE_USAGE = {
  grainOverlay: { opacity: 0.06, position: 'fixed', zIndex: 1, pointerEvents: 'none' },
  surfaceGrain: { blendMode: 'multiply' },
  alcoveGrain:  { opacity: 0.05, backgroundSize: '120px' },
  insetGrain:   { opacity: 0.08, backgroundSize: '120px' },
} as const;


// ─────────────────────────────────────────────────────────────
// 7. SHADOWS
// ─────────────────────────────────────────────────────────────

export const SHADOWS = {
  sm:   'var(--shadow-sm)',
  base: 'var(--shadow-base)',
  md:   'var(--shadow-md)',
  lg:   'var(--shadow-lg)',
  xl:   'var(--shadow-xl)',
  /** Card grid item resting state */
  card: 'var(--shadow-card)',
  /** Card grid item hover */
  cardHover: 'var(--shadow-card-hover)',
  /** Inset panel, alcove-inspired recessed surface */
  insetPanel: 'var(--shadow-inset-panel)',
  /** Light mode inset panel */
  insetPanelLight: 'var(--shadow-inset-panel-light)',
  /** Sidebar edge lighting */
  sidebar: 'var(--shadow-sidebar)',
  /** Focus ring (keyboard navigation) */
  focusRing: 'var(--shadow-focus-ring)',
} as const;


// ─────────────────────────────────────────────────────────────
// 8. SPACING
// ─────────────────────────────────────────────────────────────

export const SPACING = {
  xs:   'var(--space-1)',   // 4px
  sm:   'var(--space-2)',   // 8px
  md:   'var(--space-4)',   // 16px
  lg:   'var(--space-6)',   // 24px
  xl:   'var(--space-8)',   // 32px
  '2xl': 'var(--space-12)', // 48px
  '3xl': '4rem',            // 64px
} as const;

/**
 * The house spacing steps (4 / 8 / 12 / 16 / 24 / 32 / 48) under Tailwind's
 * own numeric names, so p-4, mt-2, gap-3 and space-y-6 read tokens.css.
 * Wired into padding, margin, gap and space only; widths and heights keep
 * Tailwind's fixed values so an icon's w-4 h-4 never moves with spacing.
 */
export const SPACE_STEPS = {
  '1':  'var(--space-1)',
  '2':  'var(--space-2)',
  '3':  'var(--space-3)',
  '4':  'var(--space-4)',
  '6':  'var(--space-6)',
  '8':  'var(--space-8)',
  '12': 'var(--space-12)',
} as const;


// ─────────────────────────────────────────────────────────────
// 9. BORDER RADIUS
// ─────────────────────────────────────────────────────────────

export const BORDER_RADIUS = {
  none: '0px',
  DEFAULT: 'var(--radius-base)', // 4px, bare `rounded`
  sm:   'var(--radius-sm)',      // 2px , subtle rounding
  base: 'var(--radius-base)',    // 4px
  md:   'var(--radius-md)',      // 6px , inset panels
  lg:   'var(--radius-lg)',      // 8px
  xl:   'var(--radius-xl)',      // 12px
  '2xl': 'var(--radius-2xl)',    // 14px, cards
  '3xl': 'var(--radius-3xl)',    // 18px, large panels, modals
  full: '9999px',                // pills, tags, avatars
  control: 'var(--radius-control)', // buttons, inputs, tabs (square)
} as const;


// ─────────────────────────────────────────────────────────────
// 10. ANIMATION
// ─────────────────────────────────────────────────────────────

export const TIMING = {
  micro:    'var(--dur-micro)',     // 150ms: hover states, badges, small feedback
  standard: 'var(--dur-standard)',  // 300ms: transitions, modals, buttons
  emphasis: 'var(--dur-emphasis)',  // 500ms: page transitions, image reveals, color mode
} as const;

export const EASING = {
  default:  'cubic-bezier(0.4, 0, 0.2, 1)',   // Tailwind default
  easeOut:  'ease-out',                         // Most animations
  spring:   'cubic-bezier(0.34, 1.56, 0.64, 1)', // Playful bounce (use sparingly)
} as const;

export const KEYFRAMES = {
  fadeIn: {
    '0%':   { opacity: '0' },
    '100%': { opacity: '1' },
  },
  slideIn: {
    '0%':   { transform: 'scaleX(0)', transformOrigin: 'left' },
    '100%': { transform: 'scaleX(1)', transformOrigin: 'left' },
  },
  slideInWidth: {
    '0%':   { width: '0' },
    '100%': { width: '100%' },
  },
  slideUp: {
    '0%':   { transform: 'translateY(100%)', opacity: '0' },
    '100%': { transform: 'translateY(0)', opacity: '1' },
  },
  scaleIn: {
    '0%':   { opacity: '0', transform: 'scale(0.95)' },
    '100%': { opacity: '1', transform: 'scale(1)' },
  },
  revealUp: {
    '0%':   { opacity: '0', transform: 'translateY(16px)' },
    '100%': { opacity: '1', transform: 'translateY(0)' },
  },
  shimmer: {
    '0%':   { transform: 'translateX(-100%)' },
    '100%': { transform: 'translateX(200%)' },
  },
  panelReveal: {
    '0%':   { opacity: '0', transform: 'translateY(4px)' },
    '100%': { opacity: '1', transform: 'translateY(0)' },
  },
} as const;

export const ANIMATIONS = {
  fadeIn:       'fadeIn 0.5s ease-out',
  slideIn:      'slideIn 0.3s ease-out',
  slideInWidth: 'slideInWidth 0.3s ease-out',
  slideUp:      'slideUp 0.4s ease-out',
  scaleIn:      'scaleIn 0.2s ease-out',
  revealUp:     'revealUp 0.5s ease-out forwards',
  shimmer:      'shimmer 1.5s infinite',
  panelReveal:  'panelReveal 0.3s ease-out',
} as const;


// ─────────────────────────────────────────────────────────────
// 11. ICON GUIDANCE
// ─────────────────────────────────────────────────────────────

/**
 * Icon library: lucide-react (both public and admin)
 *
 * Style rules:
 *   - Stroke weight:  1.5 (default lucide), clean but not hairline
 *   - Navigation:     18–22px
 *   - Inline w/ text: 14–16px
 *   - Aesthetic:      Geometric and minimal. No rounded/playful/heavy styles.
 *   - Color:          Inherit from text color. Active state uses --tea-gold.
 *   - The icons should feel like they were drawn with a fine pen,
 *     matching the delicacy of Lora at light weights.
 */

export const ICON_SIZES = {
  inline: { width: 14, height: 14 },
  small:  { width: 16, height: 16 },
  nav:    { width: 18, height: 18 },
  navLg:  { width: 22, height: 22 },
} as const;


// ─────────────────────────────────────────────────────────────
// 12. SURFACE TREATMENTS, "The Alcove System"
// ─────────────────────────────────────────────────────────────

/**
 * The Alcove texture system is the STANDARD surface treatment for
 * panels, drawers, modals, and any container that needs atmospheric depth.
 *
 * It consists of layered effects applied via CSS classes (see card-utilities.css):
 *
 *   .surface-warm       : Primary panel surface
 *                           Layers: radial warmth gradient + grain noise overlay
 *                           Use on: drawers, sidebars, full-panel backgrounds
 *
 *   .surface-warm-inset : Recessed content area within a .surface-warm panel
 *                           Layers: darkened bg + edge-lit inset shadows +
 *                                   denser grain + ambient top-glow
 *                           Use on: content areas, scrollable regions, form sections
 *
 * The system creates tactile, editorial depth without relying on borders or
 * heavy shadows. Everything is warm-toned, never white, never cold.
 *
 * Example structure:
 *   <div class="surface-warm">           ← Drawer/panel shell
 *     <header>...</header>
 *     <div class="surface-warm-inset">   ← Recessed content area
 *       ...scrollable content...
 *     </div>
 *     <footer>...</footer>
 *   </div>
 */

/* =====================================================
   §12: SURFACE_TREATMENTS
   The full Alcove texture system.
   Canonical values for both dark and light modes.
   Source of truth: src/components/shop/AlcoveCard.tsx
   ===================================================== */

export const SURFACE_TREATMENTS = {
  /** Alcove card-level colors (CSS custom-prop with fallback) */
  alcoveColors: {
    bg:            'var(--alcove-bg, #1c1b19)',
    title:         'var(--alcove-title, #ede6d8)',
    subtitle:      'var(--alcove-subtitle, #8a7e6a)',
    body:          'var(--alcove-body, #c0b49a)',
    bodyHighlight: 'var(--alcove-body-highlight, #d0c4aa)',
    note:          'var(--alcove-note, #c4b89a)',
    accent:        'var(--alcove-accent, #b5651d)',
    muted:         'var(--alcove-muted, #9a9080)',
    mutedDark:     'var(--alcove-muted-dark, #6a6050)',
    success:       'var(--alcove-success, #7a9a72)',
  },

  /** Warm bronze palette used for all transparency-based treatments.
   *  Base RGB: 200,170,120, the single source for dividers, glows, borders. */
  warmBronze: {
    rgb: '200,170,120',
    divider:    'rgba(200,170,120,0.08)',
    border:     'rgba(200,170,120,0.06)',
    borderHover:'rgba(200,170,120,0.20)',
    glow:       'rgba(200,170,120,0.04)',
    scrollbar:  'rgba(200,170,120,0.15)',
    tagBg:      'rgba(200,170,120,0.03)',
  },

  /** Card frame, outermost wrapper */
  cardFrame: {
    background: 'var(--tea-surface)',
    border: '1px solid var(--tea-border)',
    borderRadius: 8,
    boxShadow: '0 2px 8px rgba(0,0,0,0.15), 0 0 0 1px rgba(200,170,120,0.06)',
  } as React.CSSProperties,

  /** Recessed panel, darkened inset used for content sections
   *  (The Process, Offerings table, story text area) */
  recessedPanel: {
    background: 'rgba(0,0,0,0.25)',
    boxShadow: 'inset 0 1px 0 rgba(200,170,120,0.06), inset 0 -1px 0 rgba(200,170,120,0.04), 0 -1px 0 rgba(200,170,120,0.06)',
    borderRadius: 6,
  } as React.CSSProperties,

  /** Image inset, recessed treatment for hero/product photos */
  imageInset: {
    boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.3), inset 0 -1px 0 rgba(200,170,120,0.06)',
  } as React.CSSProperties,

  /** Radial warmth, ambient light overlay placed behind content.
   *  Two radial ellipses at top-right create a soft glow. */
  radialWarmth: {
    position: 'absolute' as const,
    inset: 0,
    pointerEvents: 'none' as const,
    background: `
      radial-gradient(ellipse 70% 50% at 85% 8%, rgba(180,120,40,0.09) 0%, transparent 60%),
      radial-gradient(ellipse 50% 40% at 90% 0%, rgba(200,140,50,0.05) 0%, transparent 50%)
    `,
  } as React.CSSProperties,

  /** Fine grain texture: SVG fractal noise overlay.
   *  Applied at card-level and panel-level with different opacities. */
  grainTexture: {
    card: {
      position: 'absolute' as const,
      inset: 0,
      pointerEvents: 'none' as const,
      opacity: 0.06,
      backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
      backgroundSize: '120px',
    } as React.CSSProperties,
    panel: {
      position: 'absolute' as const,
      inset: 0,
      pointerEvents: 'none' as const,
      opacity: 0.08,
      backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
      backgroundSize: '120px',
    } as React.CSSProperties,
  },

  /** Ambient top glow, radial gradient at top of recessed panels */
  ambientGlow: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    height: '60%',
    pointerEvents: 'none' as const,
    background: 'radial-gradient(ellipse 80% 30% at 70% 0%, rgba(200,170,120,0.04), transparent)',
  } as React.CSSProperties,

  /** Scroll fade gradients, mask content overflow at edges */
  scrollFade: {
    top: {
      position: 'absolute' as const,
      top: 0, left: 0, right: 0,
      height: 20,
      background: 'linear-gradient(to bottom, rgba(0,0,0,0.25), transparent)',
      pointerEvents: 'none' as const,
      zIndex: 1,
      borderRadius: '6px 6px 0 0',
    } as React.CSSProperties,
    bottom: {
      position: 'absolute' as const,
      bottom: 0, left: 0, right: 0,
      height: 20,
      background: 'linear-gradient(to top, rgba(0,0,0,0.25), transparent)',
      pointerEvents: 'none' as const,
      zIndex: 1,
    } as React.CSSProperties,
  },

  /** Commerce section, pinned bottom area */
  commerceBar: {
    borderTop: '1px solid rgba(200,170,120,0.06)',
    background: 'var(--alcove-bg, #1c1b19)',
  },

  /** Price tag recessed background */
  priceTag: {
    background: 'rgba(200,170,120,0.03)',
    borderRadius: 3,
  } as React.CSSProperties,

  /** Button outline (Save / Share) */
  buttonOutline: {
    border: '1px solid rgba(200,170,120,0.2)',
    borderRadius: 3,
  } as React.CSSProperties,

  /** Image mask, dual-layer gradient for hero photo fade-in */
  imageMask: {
    WebkitMaskImage: "linear-gradient(to right, rgba(0,0,0,0.03) 0%, rgba(0,0,0,0.12) 25%, rgba(0,0,0,0.3) 45%, rgba(0,0,0,0.55) 60%, black 85%, black 100%), linear-gradient(to bottom, black 85%, transparent 100%)",
    WebkitMaskComposite: 'destination-in' as const,
    maskImage: "linear-gradient(to right, rgba(0,0,0,0.03) 0%, rgba(0,0,0,0.12) 25%, rgba(0,0,0,0.3) 45%, rgba(0,0,0,0.55) 60%, black 85%, black 100%), linear-gradient(to bottom, black 85%, transparent 100%)",
    maskComposite: 'intersect',
  } as React.CSSProperties,
} as const;


// ─────────────────────────────────────────────────────────────
// 13. COMPONENT PATTERNS
// ─────────────────────────────────────────────────────────────

/**
 * Common component styling patterns for reference.
 * Not used programmatically, documentation for consistency.
 *
 * IMPORTANT: Never use white (#fff, rgba(255,255,255,*)) for borders,
 * rings, glows, or backgrounds. Use warm palette tones instead:
 *   - Borders/rings: --tea-border or --tea-text-dim at low opacity
 *   - Backgrounds: --tea-surface or --tea-elevated
 *   - Glows: rgba(200,170,120,0.1), the warm accent glow
 *   - Spinners: border-t color should be --tea-text-sec, not white
 *
 * CARDS (card-grid-item):
 *   - Background: cardWarmth gradient + var(--tea-surface)
 *   - Shadow: SHADOWS.card → SHADOWS.cardHover on hover
 *   - Border radius: 1px (intentionally minimal)
 *   - Transform: translateY(-3px) scale(1.01) on hover
 *   - Image: aspect-ratio 1/1, opacity 0.9 → 1 on hover, scale(1.06)
 *   - Title: font-display (Cormorant Garamond), color transitions to --tea-gold on hover
 *   - Price: .num class (Lora, tabular figures, flat on the baseline)
 *
 * SURFACE TREATMENTS (see §12):
 *   - .surface-warm: Radial warmth gradient + grain noise, use on all panels/drawers
 *   - .surface-warm-inset: Recessed content area with edge lighting + denser grain
 *   - These classes replace ad-hoc texture layering throughout the site
 *
 * INSET PANELS (.inset-panel):
 *   - Background: insetHighlight gradient + rgba(0,0,0,0.15)
 *   - Shadow: SHADOWS.insetPanel
 *   - Border radius: 6px
 *   - Grain overlay: alcoveGrain at 0.05 opacity
 *
 * TAGS / PILLS:
 *   - Font: Inter 400, 10px, uppercase, 2px tracking
 *   - Border: 1px solid --tea-border (inactive) or gold+50% alpha (active)
 *   - Border radius: full (pill)
 *   - Padding: 5px 14px
 *
 * LINKS / CTAs:
 *   - Font: Inter 400, 13px, 0.3px tracking
 *   - Color: --tea-gold
 *   - Border-bottom: 1px solid --tea-gold
 *
 * PULL QUOTES:
 *   - Border-left: 3px solid --tea-gold
 *   - Background: pullQuote gradient
 *   - Font: body italic
 *   - Color: --tea-text-sec
 *
 * DROP CAPS: none. The site carries no drop caps (2026-09-28).
 *
 * ARTICLE BODY (.article-body):
 *   - Line-height: 1.85
 *   - Letter-spacing: 0.2px
 *   - Paragraph margin-bottom: 1.5rem
 *   - Section break: 1px height, --tea-border color, 3rem vertical margin
 *
 * SCROLLBARS:
 *   - Thumb: rgba(200,170,120,0.15)
 *   - Width: 3px (tea card), 6px (desktop hover)
 *   - Border-radius: 2–3px
 *   - Track: transparent
 *
 * FOCUS STATES:
 *   - Outline: 2px solid --tea-gold, offset 2px
 *   - Box-shadow: SHADOWS.focusRing
 */


// ─────────────────────────────────────────────────────────────
// 13. ACCESSIBILITY
// ─────────────────────────────────────────────────────────────

/**
 * Reduced motion: All animations collapse to 0.01ms.
 * Applied via @media (prefers-reduced-motion: reduce) in index.html.
 *
 * Focus visible: 2px gold outline + 2px offset on all focusable elements.
 *
 * Skip link: .sr-only → visible on focus, positioned top-left,
 * styled with --tea-gold background.
 *
 * Color contrast targets:
 *   Dark mode:  #ede4d4 on #18130e = 13.3:1 (AAA)
 *               #b5a892 on #18130e = 6.7:1  (AA)
 *               #a58e63 on #18130e = 5.8:1  (AA)
 *   Light mode: #18130e on #f4ece0 = 13.3:1 (AAA)
 *               #5e5342 on #f4ece0 = 6.1:1  (AA)
 *               #8e6d2e on #f4ece0 = 4.7:1  (AA for large text)
 */


// ─────────────────────────────────────────────────────────────
// COMBINED EXPORT (for backward compatibility)
// ─────────────────────────────────────────────────────────────

export const DESIGN_TOKENS = {
  fontFamily: {
    display: FONT_STACKS.display,
    serif:   FONT_STACKS.body,
    body:    FONT_STACKS.body,
    caption: FONT_STACKS.caption,
    sans:    FONT_STACKS.sans,
    mono:    FONT_STACKS.mono,
  },
  typeScale:       TYPE_SCALE,
  typography:      TYPOGRAPHY_CLASSES,
  fontSize:        FONT_SIZES,
  uiTextScale:     UI_TEXT_SCALE,
  roleTextScale:   ROLE_TEXT_SCALE,
  spaceSteps:      SPACE_STEPS,
  fontWeight:      FONT_WEIGHTS,
  lineHeight:      LINE_HEIGHTS,
  letterSpacing:   LETTER_SPACING,
  backdropBlur:    BACKDROP_BLUR,
  transitionDuration: TIMING,
  colors:          COLORS,
  teaTypeColors:   TEA_TYPE_COLORS,
  alcoveColors:    ALCOVE_COLORS,
  gradients:       GRADIENTS,
  textures:        TEXTURES,
  shadows:         SHADOWS,
  surfaceTreatments: SURFACE_TREATMENTS,
  spacing:         SPACING,
  borderRadius:    BORDER_RADIUS,
  timing:          TIMING,
  easing:          EASING,
  keyframes:       KEYFRAMES,
  animations:      ANIMATIONS,
  iconSizes:       ICON_SIZES,
  zIndex:          Z_INDEX,
  backgroundImage: { 'paper-texture': TEXTURES.paperTexture },
} as const;

// Font Theme Presets for testing and customization
export const FONT_THEMES = {
  default: {
    name: 'Default (Cormorant Garamond + Lora)',
    display: FONT_STACKS.display,
    serif: FONT_STACKS.body,
    sans: FONT_STACKS.sans,
    mono: FONT_STACKS.mono,
  },
  georgia: {
    name: 'Georgia Classic',
    display: ['Georgia', 'serif'],
    serif: ['Georgia', 'serif'],
    sans: ['Arial', 'sans-serif'],
    mono: ['Courier New', 'monospace'],
  },
  modern: {
    name: 'Modern (System)',
    display: ['Georgia', 'serif'],
    serif: ['Georgia', 'serif'],
    sans: ['system-ui', 'sans-serif'],
    mono: ['monospace'],
  },
} as const;

// Font Size Scales for proportional sizing
export const FONT_SIZE_SCALES = {
  compact:     { name: 'Compact (90%)',      multiplier: 0.9 },
  default:     { name: 'Default (100%)',      multiplier: 1.0 },
  comfortable: { name: 'Comfortable (110%)', multiplier: 1.1 },
  large:       { name: 'Large (120%)',        multiplier: 1.2 },
  xlarge:      { name: 'Extra Large (130%)',  multiplier: 1.3 },
} as const;

export type DesignTokens = typeof DESIGN_TOKENS;
