---
title: "Rules for page layout on phone and desktop"
kg:
  id: teajia:layout-rules
  type: document
  status: active
  audience: public
---

# Layout: bottom nav, InventoryView height chain, desktop/mobile, buttons

> Moved verbatim from CLAUDE.md on 2026-11-03 so it loads only when needed. The short rules stay in [CLAUDE.md](../../CLAUDE.md).

- **Bottom nav clearance — MANDATORY**: The mobile bottom nav (`flex lg:hidden`, `52px + safe-area-inset-bottom`) overlaps page content at every breakpoint below `lg`. Every layout MUST account for it. Use the utility classes from `src/styles/card-utilities.css` — never write the `calc()` inline:
  | Class | When to use |
  |---|---|
  | `pb-nav` | Scrollable page content — flush clearance |
  | `auth-page` | Keep the top clearance stable for account field labels and the Google link while tabbing back on a phone. |
  | `scroll-pb-nav` | Keep keyboard focus above the bottom bar in an independent scroll container. Pair with `pb-nav`. The document already gets this clearance. |
  | `pb-nav-gap` | Scrollable page content — 1rem gap above nav |
  | `pb-nav-gap-lg` | Scrollable page content — 2rem gap above nav |
  | `bottom-nav` | Fixed/absolute elements positioned just above the nav |
  | `bottom-nav-gap` | Fixed/absolute elements positioned 1rem above the nav |
  - On `lg`+, all of these automatically reset to 0/standard values — no extra `lg:` class needed.
  - For sticky footer bars inside `fixed inset-0` panels: use `pb-nav-gap` on the footer div (resets to `pb-4` on desktop).
  - Anything fixed to the phone's foot rests on `--bottom-nav-floor` (tokens.css), never on a bare `env(safe-area-inset-bottom)`: it carries `--vv-lift`, which `useBottomBarLift` (`src/lib/useKeyboardInset.ts`, mounted by BottomTabBar) sets when iOS Safari leaves fixed bars under its toolbar.
- **Full-screen admin overlays use `z-modal` (40)**, not `z-50`. AccountPanel (`z-modal`) and its backdrop (`z-drawer`) are rendered later in App.tsx's DOM, so they correctly appear on top at equal z-index. Using `z-50` blocks AccountPanel from opening.
- All reusable UI styles → `src/styles/card-utilities.css`
- **Typography**: use `TYPOGRAPHY_CLASSES` from `src/designTokens.ts` for new headings/body text (`h1`–`h3`, `body`, `label`, `nav`, etc.) — do not hardcode raw font/size/leading combos
- **UI text scale**: for raw px font sizes, use the `text-ui-N` named scale (`text-ui-8` … `text-ui-28`) defined by `UI_TEXT_SCALE` in `src/designTokens.ts`. **Never** write `text-[Npx]` for any value in {8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 26, 28} — `lint:colors` Rule 7 blocks the commit. Long-tail values (>20px display sizes) are allowed as arbitrary classes.
- **Tap targets**: any interactive icon/button under 44×44 must add the `tap-target` class (defined in `card-utilities.css`). It enforces the WCAG 2.5.5 floor without resizing the visible element — it adds invisible padding around the click area.

## InventoryView height chain — DO NOT BREAK
The inventory page (`src/admin/components/InventoryView.tsx`) scrolls via an internal `flex-1 overflow-auto` container, NOT via the document. That container only works if every ancestor passes a definite height down. The chain is:

1. `App.tsx` outer wrapper (the root `div` with `isAdminRoute ? 'h-dvh overflow-hidden' : ...`): `h-dvh overflow-hidden flex flex-col lg:flex-row` on admin routes
2. `App.tsx` content column (the `div` right after the sidebar, which holds the `<AdminApp>` route): `flex-1 min-w-0 min-h-0 flex flex-col relative`
3. `AdminApp.tsx` AdminContent root (the `div` that holds the header and `<main>`): `flex flex-col flex-1 min-h-0 h-full`
4. `AdminApp.tsx` `<main>`: `flex-1 relative flex flex-col min-w-0 overflow-hidden`
5. `AdminApp.tsx` routes wrapper (the `div` directly inside `<main>`): `flex-1 relative min-h-0`, plus `overflow-hidden` when on inventory, capture or intake
6. `AdminPage` (a component in `AdminApp.tsx`) `div`: `h-full`
7. `InventoryView.tsx` root (the `div` with `stock-view`): `h-full flex flex-col overflow-hidden`
8. Scroll container (`[data-testid="inventory-scroll"]`): `flex-1 overflow-auto`

**If you insert any wrapper into this chain** (a new provider, an `<AnimatePresence>`, a debug div, an auth gate, etc.) it MUST preserve the height contract: a flex item needs `flex-1 min-h-0` (or `h-full`), a non-flex wrapper needs `h-full`. Failing to do so silently collapses the scroll container to 0 — no error, page just stops scrolling on every device.

Guards in place:
- Dev-mode runtime check in `InventoryView` logs a `console.error` if the scroll container's `clientHeight < 100px`.
- `tests/inventory-scroll.spec.ts` runs on Desktop + Mobile Chrome and asserts the container is sized and scrollable. Run with `npm run test:mobile`.

If either fires, fix the ancestor chain — do not paper over with `h-dvh` on the scroll container, since that would conflict with the sticky header bars above it.

## Desktop / mobile layout principles
- **Mobile:** AccountPanel (person icon, top-right) is the primary engagement hub — everything personal lives there.
- **Desktop (redesigned 2026-11-25, "one rail for everyone, a drawer for staff"; the canvas is `outputs/sidebar-directions-2026-11-25/`):** LeftSidebar is a 60px rail of words flush to the left edge. It wears `.nav-rail` in `card-utilities.css`: the page ground lifted a few percent of tone and one keyline on its right edge. No pod, no blur, no shadow. Every visitor sees the rail alone, and it must read as complete without Manage.
- The rail, top to bottom: emblem, then the bar words (today `read / advise / shop`; with `HOME_BAR_OPEN`, `read / tea table / tea house / shop`) as lowercase Cormorant at `text-ui-14` (a two-word label such as `tea table` or `tea spaces` sits on two close lines, `.rail-stacked`, so it fits the 60px rail), a spacer, then the foot: search and the bag with a gold count, then the words people (`/people`) and places (`/tea-houses`; `/spaces` redirects to it). Last, all the way at the bottom left, the person: Your Table. For an account with a Manage room it is Manage too and stands under a hairline (Adrian, 2026-12-19: "the person should be all the way bottom left on the desktop and that essentially is the manage"); there is no separate `manage` word. Words are capitalised in the markup and lowercased by CSS so accessible names stay `Read`, `Your Table`. Never put `tap-target` on rail words; `.nav-rail-word` and `.nav-manage-word` grow the hit area by a pseudo-element instead.
- **The staff drawer** (`.nav-drawer`, 3.5rem, 56px) stands beside the rail while Manage is the room: a full-height porcelain leaf joined to the rail with a gold hairline down its outer edge, then the rooms from `manageNav.ts` as `.nav-room` tiles stacked up from the person (Today is Your Table, which the person itself opens, so it is not a tile), a small glyph over each lowercase word, hairlines between them (Adrian, 2026-11-27). The current room is `aria-current="page"`: gold word on a soft gold wash. The person is gold on Your Table and in every Manage room, with a gold hairline under it while the drawer is out (`.nav-manage-word[data-open]`). Pressing it opens Your Table and brings the drawer out; pressing it on Your Table with the drawer out puts the drawer away; in a room with the drawer away it brings the drawer back without leaving the room. `sidebarCollapsed` in the store means "the drawer is put away" and persists across reloads. The old 11rem column, its icon strip and its carets are gone.
- **A room's own screens are tabs across the top of the page** (`ManageRoomTabs`, on desktop for all rooms and on phones for Publish, rendered once in `AdminApp` under the history bar), never rows in the drawer. `roomTabs()` in `manageNav.ts` decides them: the room itself first under its drawer word, then its children, leaving out a child that is only a `?tab=` of the room's own page (Sales' Wholesale), because that page draws its own tabs. A room with no screens draws no row. Guard: `manageNav.roomTabs.test.ts`.
- The aside width is one CSS variable, `--teajia-sidebar-w`, set by LeftSidebar: `3.75rem` rail alone, `7.25rem` with the drawer out (3.75 + 3.5). `App.tsx` reads it for the main column's left margin and `.sidebar-inset` for full-screen panels.
- The sidebar nav and the mobile bottom tab bar are the same words from `navSections.ts` rendered differently (Craft left on 2026-11-27; its pieces are on Read's Lessons shelf) — keep them in sync. The active word is bronze with the mobile bar's glow filter. No left indicator bars, no hover or active washes on rows, no icons beside words.
- **A page's background runs edge to edge (Adrian, 2026-12-19).** Main keeps a side buffer (`.main-pad`: 16, 24, then 40px, held in `--main-pad-x`; `.main-pad-desk` for routes with none on the phone). A page that paints its own ground (Your Table, Sessions, a person's page, a sit, the MCP page) puts `page-bleed` on its outer box, which pulls it out to both edges by `--main-pad-x`; its words keep their own buffer inside. `PageHeader` bleeds the same way, and a bled part inside a bled page stays put. Never hard-code `-mx-4 md:-mx-6 lg:-mx-10` for this, and never wrap a page's own background inside main's buffer.
- **One bar, one set of words (Adrian, 2027-01-01: "Keep bottom static and then in your table add the brown list").** The bottom bar shows the site's four words on every phone page, Your Table and the Manage rooms included; it replaced the work words the bar swapped to since 2026-12-02. The person glyph opens Your Table and stays gold there and in every Manage room (`standsInBack()` in `src/components/barSide.ts`, read from the address, never a remembered mode). On Your Table the brown row over the bar (`.nav-ledge`) carries five links, consolidated from ten: sales, stock, sessions, people and thought (`workLinks` in `ledger/QuickStarts.tsx`, the rooms under `manageNav.ts`'s own words, only those the person may open). Each room's page holds its own start at its top on a phone: Sale and Invoice on Sales, + on Stock, New on Sessions, Invite on People. The rooms the row leaves out (Publish) stay doors under Manage on Your Table. The centre logo is always the site: one tap goes home.
- **The bottom bar has two doors (2026-09-22).** Its left end is a three-line glyph in the same 1.6 to 1.75 stroke as the person glyph on the right, so the two ends mirror. It raises the site panel (`src/components/SiteMenu.tsx`) the way the right end raises Your Table: search first, then sessions, people, places, tea wisdom, cart, about (2026-09-23: About had no door but the footer). The panel does not list the Manage rooms (Adrian, 2026-12-02): Your Table's brown row carries them, see the point above. Search left the bar to make the slot; it is first in the panel and in every page header. The Manage rooms come from one list, `src/components/manageNav.ts`, read by both the desktop column and the panel, so a room added there appears on both under the same word; Members & Access is in that list because it was reachable only through a Your Table tile before. One word per route (2026-09-23): Business and its Activity child became one room, gated on sell like its route, renamed Sales on 2026-09-29 so "orders" means only what a person bought, in Your Table; Events became Sessions the same day, the word Your Table and the site panel already used; Equipment, Collection and Sources left the column because their routes only redirect. On 2026-09-29 the column became rooms named for the job (Stock, Sales, People, Sessions, Publish, Settings; Curate was a seventh until 2026-12-25, when each of its parts moved into Stock and People, and since 2026-12-27 `/admin/compass` forwards to Stock), each with its screens under it; the site panel shows a room's screens only while you are in that room, the same rule as the laptop column. `manageNav.rooms.test.ts` holds the six and their order. Your Table's brown row reads its words from `manageNav.ts` too, and `src/components/manageNav.oneWord.test.ts` fails if a route gets a second word. The bar keeps its seven slots and its widths at 375px; do not put a word in the left slot, it unbalances the capsule (measured 2026-09-22).
- **A section opens in one wait (Adrian, 2026-11-29: "it starts to load and then it loads again").** Every page-level wait shows the outline of what is coming (`PageOutline`, `TeaOutline`, `ArticleOutline` in `SectionSkeleton`), softly shimmering so the words read as on their way, its title and section word painted at once from `pageTitleFor` (`src/lib/pageTitles.ts`; Adrian, 2026-12-15: "it should start by loading the actual title name"), and the rest held back about 150 ms so a fast open shows only the title (Adrian, 2026-12-15, replacing the breathing `EmblemLoader`: "watching the logo spin makes the site feel slow"). An outline is drawn on its page's own frame, in the page's own classes, so the page lands exactly where the outline stood (a tea: `TeaPageOutline`, Adrian, 2026-12-16: the old one was a square and grey bars that looked nothing like the tea; each section front: `src/components/shared/sectionOutlines.tsx`, Adrian, 2026-12-19: "the loading is completely disconnected from the actual thing that comes out afterwards"). A new section front gets its own outline there, drawn from the page's own parts, and its words kept once beside the page; never the generic `PageOutline`. A tea opened from a link asks for its tea as the site starts (`startStoreProductFetch` in `src/index.tsx`), not after the page's code arrives. The shell's wait, the section's code and its data show the same outline, so they read as one; a page waiting on its data returns `<PageOutline />`, never a bare "Loading…". What was tapped comes with you: a link marked `data-glide` (the home doors and plates, a story's tea links) moves its title and photo onto the new page (`src/lib/pageLinks.ts`), and a plain `<a href="/...">` to a page of the site opens inside the app rather than reloading it. A page, or the wrapper around it, never fades or slides in after its loader (no `animate-[fadeIn…]`, `motion` entrance or `animate-reveal-up` on a page root): a page rising from nothing reads as a second load. Fades stay for things that appear on a page already showing, such as a sheet or a popup.
- **A section opens without waiting on its code, and nothing loads that nobody reaches for (Adrian, 2026-11-29).** Each section and each Manage room is its own download through `lazyPreload`. Ahead of time, only what is always in view loads while idle (`preloadWhenIdle`: the bar's sections, Your table, Manage's shell for a member, the rooms on Manage's rail); every other page loads the moment someone touches, presses, focuses or rests on its link (`routePreload.ts`, the way Next.js and instant.page do it), and nothing loads ahead on data saver or 2G. A new section or room adds its address to the `registerRoutePreloads` list in `App.tsx` / `AdminApp.tsx`; a button that navigates carries `data-preload="/path"`; a heavy library a page needs only on an action (ExcelJS, PDF, HEIC) is imported inside that action.
- **A deploy never breaks a page that is already open (2026-12-06).** Split code means an open page asks for files by the name its build gave them. The production build copies the last three days of builds' scripts and styles back into `dist/assets` from the live site (`scripts/carry-previous-assets.mjs`, history in `/asset-history.json`), so an old page still loads Read, the Tea table or any room. A page older than that reloads into the new build instead of showing an error (`reloadIntoNewerBuild` in `src/lib/versionCheck.ts`); its loop guard counts only a reload made from the same build, so a second deploy minutes later can still reload. The build stamp lives only in index.html's `<meta name="teajia-build">` and `version.json`, never in a script: a stamp in the entry script renamed 396 of 456 files on every build, so each deploy carried almost the whole site again and 31 deploys on 2026-12-15 used up the account's Cloudflare request allowance (error 1027). A build that changes nothing keeps every file name, and a build carries at most 2,000 files. Guards: `scripts/carry-previous-assets.test.mjs`, `src/lib/versionCheck.test.ts`.
- Homepage hero: emblem 76px mobile, 108px desktop. Headline `lg:text-[48px] lg:max-w-[560px]`. The hero overlay centres in the space beside the sidebar (`sidebar-inset`), not the full viewport.
- Source/Discover/Deepen/Create lines are navigation buttons — show underline + arrow on hover.

## Cancel / Back / Close button rules
These must be consistent across the entire app. Violations must be fixed immediately.

| Action | Position | Style |
|---|---|---|
| Back (page nav) | Top-left | Icon + label, `text-tea-text-sec hover:text-tea-text` |
| Cancel (modal/form) | Bottom-left (or left of pair) | Text button, `text-tea-text-sec hover:text-tea-text` |
| Close X (centered overlay modal) | Top-right absolute | Icon only, `text-tea-text-sec hover:text-tea-text` |
| Close X (panel/drawer/sheet header) | Top-left (first in flex) | Icon only, `text-tea-text-sec hover:text-tea-text` |

**Exception — panel with header navigation toolbar:** When the header contains a clustered toolbar (prev/next/QR/save/etc.), keep the close X on the *left* and the toolbar on the *right*. Splitting the toolbar to fit close X next to it reads worse than the rule it follows. `ProductEditPanel` is the canonical example.

**Color floor:** `text-tea-text-sec` is the minimum. Never use `text-tea-text-dim`, `text-tea-text/40`, `text-tea-text/50`, `text-tea-text/60`, or any opacity modifier on cancel/back/close buttons — they become invisible.

**Footer layout:** `flex justify-between` with Cancel on the left, primary action on the right. Never `justify-end` with Cancel buried next to the confirm button.

**Never put Cancel to the right of the confirm action.** Right side is for commitment (Save, Import, Confirm). Left side is for escape (Cancel, Back).

## Back and forward

Adrian, 2026-11-25: "my web browser is not recorded backs and forwards ... once I click on here, I get stuck." The admin's tabs and screens had been switched with component state, or with `replace: true`, so the browser had nothing to go back to, and section pages had no Back of their own. Every new admin screen is held to this.

**Why it happened.** `useState` changes what is drawn without telling the browser anything. `setSearchParams(..., { replace: true })` does tell it, but overwrites the current entry instead of adding one, so back skips the whole page. Both look fine when clicking forward; only back reveals them.

**The rule: steps push, refinements replace.**

| Change | Kind | How |
| --- | --- | --- |
| A tab, a screen (Curate's Source / Library / Buying), a sub-page | Step | `useStepParam('tab')`, or its own route |
| Opening a record or side panel | Step | an address key such as `?panel=<id>`, pushed on open |
| Next / previous record inside an open panel | Same step | replace, keeping the entry's state |
| Closing a panel this page opened | Undo the step | step back off it (`navigate(-1)`) so history holds no copy |
| Typing in search, a filter, a sort, folding a group | Refinement | in the address, `{ replace: true }`, marked `// history: refine` |
| A redirect or a one-time clean-up of the address | Refinement | `{ replace: true }`, marked `// history: refine` |

**The parts.**
- `src/hooks/useStepParam.ts` is the one helper for address keys: `setTab('sources')` pushes; `setQ(text, { refine: true })` replaces; `{ only: true }` writes that key alone. A screen that changes several keys in one move uses `useLiveSearchParams()` from the same file, never `useSearchParams()`: the drawn address lags a moment, and a quick second tap would undo the first.
- `src/admin/hooks/useAdminBack.ts`: `useAdminBack(fallback)` steps back when the visit has an earlier entry and otherwise goes to `fallback`, so a page opened from a link never strands anyone. Never call `navigate(-1)` bare.
- `src/admin/components/AdminHistoryBar.tsx` draws Back (and Forward after a Back) at the top left of every admin page that has somewhere to go back to. Pages that already carry their own top-left Back are listed in `src/admin/components/adminHistory.ts`; add a page there when it gets its own.
- `src/hooks/useModeInAddress.ts` keeps a component's internal screen and the address in step both ways, for a large view (Curate) where the screen is set from many places.

**Guards.** `src/admin/guards/historySteps.test.ts` fails when a file in `src/admin` adds a tab/mode/view/screen held in `useState`, adds an unmarked `replace: true`, or calls `navigate(-1)` outside the allowed files. It counts against a snapshot of what was there on 2026-11-25, so lower a number when you convert an old one. If a state truly is not a place (a form mode, a confirm step in one card), end its line with `// history: not a step`. `tests/admin-history.spec.ts` walks People tabs and a Stock record with the browser's back and forward.

## Page titles (2026-12-23)

- A page of Your Table opens with `PageBack`, then its name in `TYPOGRAPHY_CLASSES.h1`. A Manage room's name is `TYPOGRAPHY_CLASSES.h2` (or `.h2`). Never a hand-set size.
- Titles, buttons and labels are in sentence case (Order history, New article). Only names keep their capitals (Tea Chest, Guest Book, The Tea Table).
- A list never writes a gap as a value ("Not recorded"): leave the value out, and put the group without one last.
