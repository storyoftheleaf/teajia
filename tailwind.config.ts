import type { Config } from 'tailwindcss';
import { DESIGN_TOKENS } from './src/designTokens';

const config: Config = {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      // Tailwind's opacity scale jumps 5, 10, 20. The house style reaches for 6
      // and 8 for the faintest washes (sidebar hover and active, documented in
      // CLAUDE.md), and without these two steps those classes compile to
      // nothing at all: the sidebar had no hover or active background for as
      // long as they have been written.
      opacity: { 6: '0.06', 8: '0.08' },
      // Touch floor: 44px on a touch screen, 28px with a mouse. Defined once in
      // tokens.css (--tap-min); never write min-h-[44px] again.
      minHeight: { tap: 'var(--tap-min)', control: 'var(--control-h)' },
      minWidth: { tap: 'var(--tap-min)' },
      height: { tap: 'var(--tap-min)', control: 'var(--control-h)', 'control-sm': 'var(--control-h-sm)', 'control-lg': 'var(--control-h-lg)' },
      width: { control: 'var(--control-h)', 'control-sm': 'var(--control-h-sm)', 'control-lg': 'var(--control-h-lg)' },
      // Text needs the deeper bronze on parchment. Structural accents keep
      // the original gold, including button outlines and selected indicators.
      textColor: {
        'tea-gold': 'rgb(var(--tea-readgold-rgb) / <alpha-value>)',
        'tea-gold-lt': 'rgb(var(--tea-readgold-lt-rgb, var(--tea-gold-lt-rgb)) / <alpha-value>)',
      },
      colors: {
        // CSS variable-driven tokens (switch with dark/light mode)
        'tea-bg': 'rgb(var(--tea-bg-rgb) / <alpha-value>)',
        'tea-surface': 'rgb(var(--tea-surface-rgb) / <alpha-value>)',
        'tea-elevated': 'rgb(var(--tea-elevated-rgb) / <alpha-value>)',
        // A step BELOW the ground, for panels set into the page rather than
        // lifted off it. Every other surface token is lighter than tea-bg.
        'tea-sunken': 'rgb(var(--tea-sunken-rgb) / <alpha-value>)',
        'tea-text': 'rgb(var(--tea-text-rgb) / <alpha-value>)',
        'tea-text-sec': 'rgb(var(--tea-text-sec-rgb) / <alpha-value>)',
        'tea-text-dim': 'rgb(var(--tea-text-dim-rgb) / <alpha-value>)',
        'tea-gold': 'rgb(var(--tea-gold-rgb) / <alpha-value>)',
        'tea-gold-lt': 'rgb(var(--tea-gold-lt-rgb) / <alpha-value>)',
        // Warm gold pinned for text — type token names, eyebrow markers,
        // inline code, hover links. Use this when `tea-gold` would be too dim
        // or when accent shifts toward aged brass for structural primary.
        'tea-readgold': 'rgb(var(--tea-readgold-rgb) / <alpha-value>)',
        'tea-error': 'rgb(var(--tea-error-rgb) / <alpha-value>)',
        'tea-border': 'var(--tea-border)',
        'tea-accent-sub': 'var(--tea-accent-sub)',
        'tea-green': 'rgb(var(--tea-green-rgb) / <alpha-value>)',
        'tea-moss': 'rgb(var(--tea-moss-rgb) / <alpha-value>)',
        'tea-shadow': 'rgba(0,0,0,0.15)',
        // Modal/overlay scrim. Fixed value, not alpha-aware — use bare
        // `bg-tea-overlay`, never with a /N modifier.
        'tea-overlay': 'var(--overlay-bg)',
        // Admin neutral palette — see card-utilities.css for the full
        // rationale. Intentionally NOT alpha-channel-aware so /N modifiers
        // don't accidentally produce off-system colors.
        'admin-bg':           'var(--admin-bg)',
        'admin-surface':      'var(--admin-surface)',
        'admin-elevated':     'var(--admin-elevated)',
        'admin-input':        'var(--admin-input-bg)',
        'admin-border':       'var(--admin-border)',
        'admin-border-hover': 'var(--admin-border-hover)',
        'admin-text':         'var(--admin-text)',
        'admin-text-sec':     'var(--admin-text-sec)',
        'admin-text-dim':     'var(--admin-text-dim)',
        'admin-text-faint':   'var(--admin-text-faint)',
      },
      // Faces are declared once, in src/styles/tokens.css (--font-*).
      fontFamily: {
        display: ['var(--font-display)'],
        serif: ['var(--font-serif)'],
        body: ['var(--font-body)'],
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
      fontSize: {
        ...(DESIGN_TOKENS.fontSize as Record<string, string>),
        ...(DESIGN_TOKENS.uiTextScale as Record<string, string>),
        ...(DESIGN_TOKENS.roleTextScale as unknown as Record<string, string>),
      },
      fontWeight: DESIGN_TOKENS.fontWeight as Record<string, number>,
      lineHeight: DESIGN_TOKENS.lineHeight as Record<string, string>,
      letterSpacing: DESIGN_TOKENS.letterSpacing as Record<string, string>,
      transitionDuration: DESIGN_TOKENS.transitionDuration as Record<string, string>,
      backdropBlur: DESIGN_TOKENS.backdropBlur as Record<string, string>,
      spacing: DESIGN_TOKENS.spacing as Record<string, string>,
      // p-4, mt-2, gap-3, space-y-6 read the spacing steps in tokens.css.
      padding: DESIGN_TOKENS.spaceSteps as Record<string, string>,
      margin: DESIGN_TOKENS.spaceSteps as Record<string, string>,
      gap: DESIGN_TOKENS.spaceSteps as Record<string, string>,
      space: DESIGN_TOKENS.spaceSteps as Record<string, string>,
      boxShadow: DESIGN_TOKENS.shadows as Record<string, string>,
      borderRadius: DESIGN_TOKENS.borderRadius as Record<string, string>,
      keyframes: DESIGN_TOKENS.keyframes as Record<string, Record<string, Record<string, string>>>,
      animation: DESIGN_TOKENS.animations as Record<string, string>,
      backgroundImage: DESIGN_TOKENS.backgroundImage as Record<string, string>,
      zIndex: {
        base: '0',
        dropdown: '10',
        // The fade behind the phone's bottom bars (.edge-fade): over the page,
        // under every sticky bar, overlay, panel and dialog.
        'edge-fade': '19',
        sticky: '20',
        overlay: '30',
        drawer: '35',
        modal: '40',
        popover: '45',
        toast: '50',
        priority: '60',
        'panel-backdrop': '65',
        'panel-modal': '70',
        nav: '75',
        // Full-screen takeovers: a surface that replaces the whole app for as
        // long as it is open (the tasting session). Above the tea card (70) and
        // above the nav (75), because a takeover that any other layer can cover
        // is worse than no takeover: you see the thing underneath while your
        // taps land on the thing you cannot see.
        takeover: '80',
      },
    },
  },
  plugins: [],
};

export default config;
