---
name: Teajia
description: Tea infrastructure set like a printed object; dark espresso ground, cream serif type, aged bronze used rarely.
colors:
  espresso-ground: "#1d1b18"
  espresso-sunken: "#191714"
  espresso-surface: "#322e29"
  espresso-elevated: "#423d36"
  espresso-band: "#2e2922"
  cream-ink: "#ede4d4"
  cream-secondary: "#ddd2bd"
  cream-dim: "#b3a283"
  antique-bronze: "#a58e63"
  antique-bronze-light: "#baa581"
  leaf-green: "#5a6e5a"
  clay-error: "#c46a5a"
  parchment-ground: "#f4ece0"
  parchment-ink: "#18130e"
  parchment-bronze: "#8e6d2e"
typography:
  page-title:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "clamp(32px, 4.8vw, 48px)"
    lineHeight: 1.12
  section-heading:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "clamp(24px, 3.5vw, 32px)"
    lineHeight: 1.2
  card-title:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "19px"
    lineHeight: 1.3
  body:
    fontFamily: "Lora, Georgia, serif"
    fontSize: "17px"
    fontWeight: 500
    lineHeight: 1.7
  small:
    fontFamily: "Lora, Georgia, serif"
    fontSize: "15px"
    lineHeight: 1.65
  article-body:
    fontFamily: "Lora, Georgia, serif"
    fontSize: "clamp(16px, 2vw, 18px)"
    lineHeight: 1.8
  label:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "11px"
    lineHeight: 1.4
    letterSpacing: "1.2px"
  button:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
  numeral:
    fontFamily: "Lora, Georgia, serif"
    fontFeature: "lnum, tnum"
rounded:
  sm: "2px"
  base: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  round: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
components:
  button-primary:
    backgroundColor: "{colors.antique-bronze}"
    textColor: "{colors.espresso-ground}"
    rounded: "{rounded.base}"
    padding: "0 12px"
    height: "32px"
  button-secondary:
    textColor: "{colors.cream-secondary}"
    rounded: "{rounded.base}"
    padding: "0 12px"
    height: "32px"
  button-quiet:
    textColor: "{colors.cream-secondary}"
    rounded: "{rounded.base}"
    height: "32px"
  button-tab:
    textColor: "{colors.cream-dim}"
    rounded: "0"
    padding: "0 2px"
  button-chip:
    textColor: "{colors.cream-secondary}"
    rounded: "{rounded.base}"
    height: "28px"
---

# Design System: Teajia

The values above are read from `src/styles/tokens.css`, the master style file. That file wins over this one; change a value there and update the frontmatter in the same commit. The why and the feel live in [PRODUCT.md](PRODUCT.md); the shared parts in [docs/COMPONENTS.md](docs/COMPONENTS.md) and [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md).

## Overview

**Creative North Star: "The Hand-Set Tea List"**

Teajia should read like a well-printed object handed across a tea table: a serious cookbook, a museum caption card, a wine list set by hand. Dark espresso paper, cream serif type, a single aged-bronze mark where the eye should land. Nothing shouts. Sentences carry the interface wherever a label would do, and space does the grouping before any box is drawn.

The same voice runs from a Sunday-morning article to a wholesale invoice. Public pages breathe (long serif lines, generous bands, full-bleed photographs colour-matched to the porcelain article). Manage rooms are compact and precise (aligned hairline rows, quiet small buttons, numbers on one baseline). Density changes; voice does not.

Rejected outright: SaaS dashboards, fintech pill navigation, wellness-app softness, Shopify-template tea shops, gradient hero text, KPI tiles, gamified counts.

**Key Characteristics:**
- Dark first. The espresso ground is the brand; light Parchment is a true second face.
- Bronze is rare: one bronze thing per view, usually at low opacity.
- Serif-led: Cormorant Garamond for display, Lora for reading and every numeral.
- Hairlines and tints group; shadows almost never do.
- Words over icons, type over chips. The only cup ever drawn is a small handleless Chinese teacup.

## Colors

Warm espresso neutrals with cream ink and one antique bronze accent; a muted leaf green and a clay red are the only other hues.

### Primary
- **Antique Bronze** (#a58e63): the one accent. Links, focus, the active nav word, the solid primary button, a chosen price. Mostly used at 8 to 28% as borders (`--tea-border` 14%, `--tea-keyline` 28%) and tints (`--tea-accent-sub` 16%).
- **Bronze Light** (#baa581): hover and focus transitions only, never a resting state.

### Neutral
- **Espresso Ground** (#1d1b18): the page.
- **Espresso Sunken** (#191714) / **Surface** (#322e29) / **Elevated** (#423d36) / **Band** (#2e2922): tonal steps for wells, panels, lifted controls and full-width bands.
- **Cream Ink** (#ede4d4), **Cream Secondary** (#ddd2bd), **Cream Dim** (#b3a283): the three text steps. Nothing on the site is set below Cream Secondary for words a person must read.

### Supporting
- **Leaf Green** (#5a6e5a): growth and "in stock" moments, sparingly.
- **Clay Error** (#c46a5a): errors and destructive confirmation only.

### Named Rules
**The Too-Gold Rule.** If a view feels gold, reduce opacity, reduce frequency, or remove the bronze element. Never reach for a different gold hex.
**The No Pure Rule.** No pure white, pure black, white borders, glows or spinners.

## Typography

**Display:** Cormorant Garamond (300 to 500), warm and literary, for titles and card names.
**Body and numerals:** Lora, for reading and for every price, weight and count, always lining figures on one baseline (old-style numerals are banned site-wide).
**UI:** Plus Jakarta Sans, small and sparing: buttons, field text, true metadata labels.
**Chinese:** Noto Serif SC; the brush hand (Yan Brush, Ma Shan Zheng fills; `--font-brush`) for calligraphic accents only.

### Hierarchy
- **Page title** (Cormorant, clamp 32 to 48px, 1.12): one per page.
- **Section heading** (Cormorant, clamp 24 to 32px, 1.2).
- **Card title** (Cormorant, 19px, 1.3).
- **Body** (Lora 500, 17px, 1.7, 65 to 75ch measure).
- **Article body** (Lora, 16 to 18px, 1.8) and lead (18 to 22px).
- **Label** (Jakarta, 11px, 1.2px tracking, uppercase): true metadata only, never decoration.

Headings and body come from `TYPOGRAPHY_CLASSES` in `src/designTokens.ts`; raw sizes from the `text-ui-N` steps. Never invent a size.

## Layout

Spacing steps are 4, 8, 12, 16, 24, 32 and 48px. Public tea-space bands use their own fluid gutter (`--band-gutter`, 24 to 112px) and padding (`--band-pad`, 64 to 136px). Desktop carries a left rail with the four section words (Read, Tea table, Offerings, Shop); below `lg` a floating pill bar sits at the bottom, and content clears it with `pb-nav` / `pb-nav-gap`. No horizontal scroll anywhere: rows wrap.

## Elevation & Depth

Mostly flat with tonal layering. Panels lift by stepping from Ground to Surface to Elevated, edged by a bronze hairline. Shadows are soft and dark, kept for cards that float over content and for overlays:
- `--shadow-card`: `0 1px 4px rgba(0,0,0,.3), 0 2px 8px rgba(0,0,0,.12)` plus a faint bronze inset top line.
- `--shadow-lg`: `0 8px 20px rgba(0,0,0,.4)` for sheets and drawers.

## Shapes

Small corners: 4px on every control (`--radius-control`), 6 to 8px on panels and photographs, 12px on large sheets. Pills (999px) only for chips laid over photographs and for the phone bottom bar, which keeps its floating pill shape by Adrian's choice.

## Components

- **Buttons:** seven variants in `tokens.css` (primary, secondary, quiet, icon, tab, chip, field). 32px tall, 12px Jakarta semibold, 4px corners. Primary is solid bronze with espresso text and appears at most once per view. Focus shows a bronze ring; disabled drops to 40% opacity.
- **Tabs:** text with a bronze underline when chosen, never a filled pill.
- **Tea cards and panels:** the shared shop card, panel summary and tasting parts in `docs/DESIGN_SYSTEM.md`; a page that shows a tea opens the shop's own page (`LinkTeaPage`).
- **Photo editor:** every added photo goes through `usePhotoEditor()`.
- **Navigation:** the desktop rail and phone pill bar read their words from `src/components/navSections.ts`; Manage rooms from `src/components/manageNav.ts`.

## Do's and Don'ts

- **Do** let one bronze element lead a view; **don't** put two.
- **Do** group with space, tints and hairlines; **don't** nest cards or stack boxes.
- **Do** use words for actions; **don't** add an icon where a word works.
- **Don't** use accordions or show/hide disclosures (Adrian, 2026-10-29); simplify the information instead.
- **Don't** add pills, badges with fills, gradient text, glows, KPI tiles, kicker labels above headings, or fine print.
- **Don't** draw a coffee cup; a teacup is small and handleless.
- **Don't** show a tea's seller or a tea space's location on any public page. The one exception is a tea sold from someone's own store here (`/store/:slug` of a `seller` account): the buyer pays that person, so their store, the tea's page and the order all say who sells it and where it ships. Where they bought it is never shown.
