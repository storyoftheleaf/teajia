---
name: teajia
status: active
stack: [Vite 6, React 19, TypeScript, Tailwind v3, Zustand, React Query, Framer Motion, Cloudflare Pages, Cloudflare Workers, D1]
deploy: https://teajia.com
deploy_project: teajiafinal (Cloudflare Pages, auto-deploys from git on push to main; serves teajia.com + www.teajia.com). NOTE: teajia.pages.dev is a stale/abandoned project — do NOT deploy there or link it.
family: tea
supersedes: [tea-dev-inital, teajia-grid]
last_reviewed: 2026-11-03
---

# Teajia — flagship e-commerce + content platform

> **The pillar:** [docs/PILLAR.md](docs/PILLAR.md) is what this site is and how it works in one read; keep it true in the same commit that changes the shape of the site.
> **Planning:** [Direction](docs/CONSOLIDATED_DIRECTION.md) owns the build sequence. The [document guide](docs/INDEX.md) routes new information, and [Where things live](docs/STRUCTURE.md) gives every file one home. [Launch Validation](docs/LAUNCH_VALIDATION.md) owns real-use evidence.

## The Wisdom Base is one place (Adrian, 2026-11-27)
All tea knowledge (types, places, grades, marks, processes, producers, named teas) lives in the one Wisdom Base at /wisdom: the records in `data/tea-wisdom-source/` and the written pages in `data/tea-reference/pages/`, joined by shared id. Never start a second library, store or set of pages for it. Before posting or composing a tea, check what it needs in the Wisdom Base and write that first. It is read on its pages and never handed out as data: no download, free-use license or public tool that returns whole records (Adrian, 2026-12-30). How: [docs/TEA_WISDOM_BASE.md](docs/TEA_WISDOM_BASE.md#one-wisdom-base-two-layers-read-this-before-adding-anything). A new tea's path from Curate to its entry, step by step with each agent's model and never-list: [docs/agents/TEA-WISDOM-AGENTS.md](docs/agents/TEA-WISDOM-AGENTS.md), run with `/tea-wisdom`.
Run `node scripts/tea-wisdom-compose/needs.mjs` (or read the Wisdom Base list on the tea in Curate) before composing.

## A new tea, package to shop
Adrian sends the package, the cost and his words; the one checklist (three names, vendor by face, price, Wisdom, his note, photos, publish) is [docs/agents/NEW-TEA.md](docs/agents/NEW-TEA.md). Add what each new tea teaches.

## The tea system map
How a tea moves from Curate to the shop, the invoice and after the cup, with each step's screen, tools, owner doc and gaps: [docs/agents/TEA-SYSTEM-MAP.md](docs/agents/TEA-SYSTEM-MAP.md). Change its row in the same commit as any change to a step.

## The living playbook: a feature is finished once its journey knows
Adrian walks each journey (what one person comes to do, step by step) and leaves notes on its steps. A change to a screen a journey passes through walks that journey again and renews its pictures in the same piece of work. How, and which journeys exist: [docs/agents/JOURNEY-WALKS.md](docs/agents/JOURNEY-WALKS.md).

## Reuse before building: one shared part, used everywhere (Adrian, 2026-11-27)
The site is one connected system. Before building any screen, part or feature, look it up in [docs/COMPONENTS.md](docs/COMPONENTS.md) (the catalog of shared parts) and search the code for something that already does it. Use it, and if it falls short, extend the shared part so the change lands site-wide; never copy it and edit the copy. A page that shows a tea opens the shop's own page (`LinkTeaPage`) with its add-on on top, never a rebuild of the tea's content. A new shared part goes into the catalog in the same commit, and a shared part nothing uses is deleted. `review-pr` checks every PR for a second copy.

## Tea UI reference

Reuse the shared card, panel summary, and tasting parts documented in [the design system](docs/DESIGN_SYSTEM.md#tea-cards-detail-panels-and-tasting). The interactive reference runs locally at `/preview/tea-ui/`.

## Every photo added goes through the one photo editor
Anywhere a person adds a photo, it opens in the shared editor first (`usePhotoEditor()` in `src/components/shared/usePhotoEditor.tsx`, which wraps `SquareCropModal`): crop, drag to reposition, zoom, straighten. Faces and avatars open centred on the face (`src/lib/faceFrame.ts`, on the device, served from this site); `freeShape` photos (events, posts, teaware, shop photos) open on their own shape. A photo already shown gets the same editor to reframe it, as the vendor Faces grid does. Never write a new cropper or a bare `<input type="file">` that uploads a picture straight. The exceptions are photos the shop's analysis reads whole (package scans, imports, receipts, evidence) and places that already keep the original with a frame (tastings, family photos, contributor pages). Guard: `src/admin/guards/onePhotoEditor.test.ts`. (Adrian, 2026-11-25.)

## Handoffs (standing rule, global)

**Never give Adrian a zip file for a handoff.** A handoff is plain files saved on GitHub, given to him as links he can open. No archive as the handoff, and none as a "second copy" either. (Adrian, 2026-11-16.)

## Ship fast: preflight, draft, review while CI runs, auto-merge (Adrian, 2026-11-27)
"My goal is to be able to ship way faster." Detail: [docs/claude/ship-fast.md](docs/claude/ship-fast.md).
1. `npm run preflight` before every push (about a minute: type check, colors, the repo-wide ceilings and ledgers, tests for what changed). A red CI run costs 5 minutes; preflight costs one.
2. Open the PR as a draft and run `.claude/skills/review-pr/SKILL.md` while CI runs: a fresh reviewer checks the change against [CODING_STANDARDS.md](CODING_STANDARDS.md), commits its own fixes, and the body carries the **Merge danger** section (CI's `merge-danger` check refuses a PR without one).
3. Mark it ready, turn on auto-merge, subscribe to the PR, and start the next piece of work. Never sit waiting on checks.
4. A flaky or slow check is fixed the day it is seen (split a lane, fix or delete the test), never rerun by hand or skipped.
A one-way door (row-rewriting migration, customer messages, a price a customer sees or pays or the payment flow, deleted files; a change a revert fully undoes that moves no customer price today is two-way, Adrian 2026-12-15) waits for Adrian's `owner-approved` label: never add it yourself, never merge it.

## What this is
Professional tea infrastructure — sourcing, inventory, education, events, and multi-store management. This is NOT a wellness app, a traditional social network, or a franchise. Adrian's curation is the engine, and the point is bringing people together over tea, not keeping them active on a screen. WhatsApp checkout is intentional — every order is a personal conversation. The app never asks during a tea session: it sends nothing, prompts nothing and shows nothing to scroll while people are sitting. A photo is one tap. A tasting is the one kind of session where writing is the point, and the host chooses it. (Adrian, 2026-11-26; this replaces "never during".)

## A tea's source is locked to its curator (Adrian, 2026-12-15)
A tea's vendor or supplier is never shown to anyone but the owner or curate manager of the shop that owns it: not on public pages, the Wisdom Base, shared links, invoices, customers, sellers carrying the tea, other stores or the public connector. The hard block is `worker/src/sourceLock.ts` (every worker answer loses vendor*/supplier* keys and a tea's `short_code`, whose first half is the vendor's number, unless that viewer asks); public field lists leave it out too. No file in this repo names a real vendor or what a tea cost: fixtures, comments and docs use invented names or the V number, and `products/*.md` has no `vendor:` or `cost:` line (Adrian, 2026-12-24). Guard: `worker/tests/source-lock.test.ts`.

## No fine print (Adrian, 2026-11-27)
A page never carries a small-print paragraph: no disclaimers, no "this page does not…", no notes explaining how the page works or who keeps it up to date. Nobody reads them and they make the page heavier. If something must be said, say it once in the page's own words where it matters, or leave it out.

## Stack & constraints
- React 19 + Vite 6 + TypeScript + Tailwind v3 (CSS-variable tokens, not Tailwind defaults)
- Zustand (`src/lib/store.ts`) for client state; React Query for server state
- Cloudflare Pages (frontend) + Cloudflare Workers + D1 (API)
- Multi-tenancy: every entity table has `account_id`; API routes scoped by `X-Teajia-Account` header
- Cloudflare Workers size limit — keep worker bundle lean

## Entry points
- `src/index.tsx` — app bootstrap
- `src/App.tsx` — public routes + root layout
- `src/admin/AdminApp.tsx` — admin routes (20+ views, behind JWT auth at `/admin/*`)
- `worker/src/index.ts` — Cloudflare Worker (D1 queries, auth)

## Where to look for…
- **Products / inventory** → `src/pages/` + `src/admin/` (inventory views)
- **Cart / currency / auth state** → `src/lib/store.ts` (Zustand)
- **API calls** → `src/lib/api.ts`
- **Worker API routes** → `worker/src/index.ts`
- **Every style value** (colours, font sizes by role, spacing, corners, control heights, shadows, motion, the seven button variants) → `src/styles/tokens.css`, the master style file. Change it there; `tailwind.config.ts` and `designTokens.ts` only point at it. Guard: `src/styles/masterStyleFile.test.ts`.
- **Types** → `src/types.ts` (global), `src/admin/types.ts` (admin)
- **Multi-store plan** → `docs/MULTI_STORE_PLAN.md`
- **Product strategy** → `docs/PILLAR.md`, `docs/CONSOLIDATED_DIRECTION.md`
- **What a first visit downloads, and how to keep it instant** → `docs/claude/speed.md`
- **Being found on Google and by AI (built, switched off until Adrian says)** → `docs/claude/search.md`
- **Detail behind every rule below** → `docs/claude/` (one file per area, linked from each section). Open the file when the task touches that area.

## Voice transcription uses AR Create's shared word library

Recordings sent to `/api/transcribe` (and the retry route) are primed and corrected from AR Create's shared word library, so a spelling Adrian confirms once improves every project. The committed copy is `shared/words.snapshot.json` (versioned; refreshed one way by `words-sync` on Adrian's Mac; never read AR Create's data folder). `shared/words.ts` builds the Whisper prompt (people, places and tea terms, inside the token budget) and fixes known mishearings; `shared/teaWords.ts` is Teajia's choice of categories. The raw words stay on the recording row (`private_recordings.transcript`, kept as long as the recording is); the response `text` is the fixed text that goes into the note, with `raw_text` and `word_fixes` added only when something changed. The note itself holds the fixed text only.

## MANDATORY styling rules
Read `docs/COLOR_RULES.md` before writing any component styles. Full detail: [docs/claude/layout.md](docs/claude/layout.md).
- Safe tokens: `tea-text`, `tea-surface`, `tea-bg`, `tea-elevated`, `tea-gold`, `tea-gold-lt`, `tea-border`, `tea-accent-sub`, `tea-text-sec`, `tea-text-dim`. Banned: `tea-ink`, `tea-paper`, `tea-seal`, `tea-charcoal`.
- `border-tea-border` never takes an opacity modifier. `border-tea-gold` only for focus/hover/active.
- No horizontal scroll anywhere — use `flex-wrap`.
- Mobile bottom nav overlaps content below `lg`: use `pb-nav` / `pb-nav-gap` / `bottom-nav` classes from `card-utilities.css`, never an inline `calc()`.
- Full-screen admin overlays use `z-modal`, not `z-50` (z-50 blocks AccountPanel).
- Headings/body via `TYPOGRAPHY_CLASSES`; raw sizes via `text-ui-N`. `text-[Npx]` for common sizes fails `lint:colors`.
- Icon/button under 44×44 gets `tap-target`.
- Run `npm run lint:colors` before every commit. No exceptions.

## Money — detail in [docs/claude/money.md](docs/claude/money.md)
Read that file before touching pricing, cost, currency, freight or any product INSERT. The gotchas:
- **Freight:** 85 Yuan/kg is the shop rate, a setting on the account (`accounts.default_shipping_rate_per_kg`), passed on at cost: price = leaf cost ×3 + freight (Adrian, 2026-11-27). Arithmetic lives only in `worker/src/shippingRate.ts`. NULL = follow the level above; a number (zero included) is obeyed. Teaware is the one true zero.
- **Exchange rates:** `exchange_rates` in D1 is the only table, refreshed daily, retried hourly, never emptied. A missing rate is never 1 — decline and show a dash. Currency aliases (CNY = `Yuan`, TWD = `NT`) live once in `src/lib/currency.ts`; canonicalise, never uppercase.
- **Markup:** `SHOP_MARKUP_MULTIPLIER` in `worker/src/markup.ts` = 3. A default is read at use time, never copied into rows. No bare `2.5` in `worker/src` outside `markup.ts`.
- Every product INSERT names the money columns (or goes through `nameProductColumns`) — the table defaults are wrong.

## Correct an invoice in place (Adrian, 2026-12-18)
"If I shift something about the invoice, don't recreate an invoice, just modify it." The customer may already hold its link. Change lines with `change_invoice_line` (amount, price or whole-line price; stock follows), `split_invoice_line` or `set_invoice_discount`; never void it and make a new one.

## Nothing entered is NULL. Anything entered is the number, zero included.
Admin edits pass through `enteredNumber()`; imported cells through `enteredCostCell()` (both in `src/admin/productUpdatePayload.ts`). Never `Number(x) || 0`, `x ? Number(x) : null` or `?? 0` on money. A stored 0 must render as 0.

## A tea is not added without saying what it cost
Absence is refused, a typed 0 is kept (`createMissingCost()` / `productCreateCostRefusal` in `worker/src/costCurrency.ts`). No door converts a blank before the guard. Bulk refuses the row, single create refuses the request. Doors that truly cannot know the cost write NULL explicitly.

## A number without its unit is not a number
Every write of `cost_amount` states its currency; `UNK` is not an answer. `cost_currency_source` is stamped server-side. Unstated rows default to yuan (Adrian, 2026-09-07) but only via `list_unstated_costs` → `set_cost_currency` per vendor, with the preview read to him first. `tea_compass_entries.price_currency` is not evidence.

## Site problems go to the builder, not onto the page — [docs/claude/site-problems.md](docs/claude/site-problems.md)
Errors and stale rates go to `incident_ledger`, shown on `/account/fixes`, never as a banner. New health checks use `recordHealthProblem` / `clearHealthProblem`. Fix first, then mark resolved with `resolution_ref`. The worker never messages the owner; serious problems hand off to i64os.

## Curate import and arrivals — [docs/claude/curate-intake.md](docs/claude/curate-intake.md)
The analysis request is built per model in `worker/src/curateAnalysisProvider.ts` (Claude 5 rejects `temperature`). A cake/can/piece needs `pack_size_grams`. Samples are never defaulted to a weight. A pending arrival is rejected, never deleted; an accepted one needs `remove_stock`.

## InventoryView height chain — DO NOT BREAK
The inventory page scrolls inside its own container, so every ancestor from `App.tsx` to `InventoryView` must pass a definite height (`flex-1 min-h-0` or `h-full`). Any wrapper you insert must keep that, or scrolling silently dies. The full chain: [docs/claude/layout.md](docs/claude/layout.md). Guard: `tests/inventory-scroll.spec.ts`.

## Deploy, migrations, secrets — [docs/claude/deploy-and-secrets.md](docs/claude/deploy-and-secrets.md)
```bash
npm run dev          # port 7777 — points at the LIVE API
npm run build
npm run lint         # tsc, src only
npm run lint:worker-types  # worker type errors, ratcheted in CI
npm run lint:colors  # before every commit
npm run preflight    # before every push: what CI fails on, about a minute
# deploy: Cloudflare Pages CI on push to main
```
- `npm run dev` silently does nothing if port 7777 is already taken (the script exits when `lsof` finds a listener), and `npm run sandbox` also uses 7777, so check what holds the port first.
- `worker/src/index.ts` exports functions/classes only — an exported `const` passes CI and breaks `wrangler dev`.
- A migration with `UPDATE`/`DELETE`/`INSERT` gets a page shown to Adrian first, as a link, with seeded before/after rows.
- `wrangler deploy --dry-run` stays above the migration step in `deploy-worker.yml`.
- Secrets live in Infisical (Teajia, dev). Never paste values into chat or files.

### "Ship" command — mandatory
When Adrian says **"ship"**, follow [the Teajia release handoff](docs/claude/deploy-and-secrets.md#ship-command--mandatory). A push to `origin/main` starts publication. Report **publishing in background** once the exact revision and running deployment are verified. Report **shipped** after independent live verification.

## Local sandbox and testing — [docs/claude/testing.md](docs/claude/testing.md)
- Verify admin changes with `npm run sandbox` (API 8787 + site 7777, sign in `sandbox`/`sandbox`), never `npm run dev`, which edits the real shop. Don't hand admin checks back to Adrian.
- Stop `npm run dev` before the browser suite, or it silently runs against the live API.
- Several sessions share this repo: confirm the server on your port is serving YOUR checkout before trusting a result.
- Playwright needs `npx playwright install chromium` once and runs outside the sandbox.
- Run `npm run test:mobile` before pushing changes to `src/components/AccountPanel/`, `src/pages/` or routing in `src/App.tsx`.

## Pay and sign-in — [docs/claude/pay-and-sign-in.md](docs/claude/pay-and-sign-in.md)
- Bank details open only to the contributor, an approved account or a share link (`decidePayAccess`). Approval is permanent. No "I have a link" step.
- "Continue with Google" stays on the surfaces that carry it (`SignInPage.tsx`, `SignUpPage.tsx`; grep `auth/google` in `src`), linking to `${API_URL}/api/auth/google?return=<path>`, never a relative path.

## Voice & agent control (MCP) — [docs/claude/mcp.md](docs/claude/mcp.md)
`/mcp` (scoped tokens, preview/confirm on every write) and `/mcp/public` (read-only). New tools go in `worker/src/mcpTools/` as a module, not into `mcp.ts`. Confirmation tickets come only from `mcpTools/tickets.ts`. Local sessions get the token via `npm run claude`.

## Open work
Use [Direction](docs/CONSOLIDATED_DIRECTION.md) to select work and [intake](TODO.md) for new observations. When work is built, superseded or abandoned, close its planning entry in the same change. Follow [Keep the plan current](docs/INDEX.md#keep-the-plan-current-as-part-of-the-work) for remaining release or human checks, historical evidence and safe removal of old briefs.

## Layout and buttons — [docs/claude/layout.md](docs/claude/layout.md)
- The laptop header (`DesktopHeader`; it replaced the left rail, Adrian, 2027-01-02) and the mobile bottom bar carry the same words from `src/components/navSections.ts` (Read, Tea table, Offerings, Shop; Adrian, 2026-12-07: Offerings took the place of Tea spaces, whose page `/tea-houses` now sits under Tea table. Offerings at `/offerings` is what Teajia offers and every way to take part; no label says "Work with". He chose "tea spaces" over "tea house": a tea house holds one or more tea spaces, and anyone can own a space) — keep them in sync. Craft is no longer a section (Adrian, 2026-11-27): Read holds three shelves, Stories (`/read`), Lessons (`/read/lessons`, what Craft became) and Wisdom (`/wisdom`, glossary at `/wisdom/glossary`). Manage rooms come from `src/components/manageNav.ts` only. Each section's pages, and the rooms in Manage, are the header's second row.
- Back top-left; Cancel bottom-left; primary action on the right; close X top-right on centred modals, top-left on panels. Never below `text-tea-text-sec`.

## Back and forward: every admin place is in the address (Adrian, 2026-11-25)
Browser back and forward must work everywhere, and nobody gets stuck. Detail: [docs/claude/layout.md](docs/claude/layout.md#back-and-forward).
- A **step** (a tab, a screen, an open record or panel) lives in the address and pushes a history entry: `useStepParam` (`src/hooks/useStepParam.ts`) or a route. Never `useState` alone, never `replace: true`.
- A **refinement** (typing, filters, sort, folds) lives in the address too but replaces the entry; mark the line `// history: refine`.
- Back buttons use `useAdminBack(fallback)` (`src/admin/hooks/useAdminBack.ts`), never bare `navigate(-1)`. Section pages get the shared Back/Forward row (`AdminHistoryBar`); a page with its own top-left Back is listed in `src/admin/components/adminHistory.ts`.
- Guard: `src/admin/guards/historySteps.test.ts`. Browser check: `tests/admin-history.spec.ts`.

## DO NOT build
Streak trackers, gamification, engagement notifications, algorithmic recommendations, a Facebook-style social network (see "The Tea Table" below for what is allowed), auto-replenish subscriptions. Also not built (Adrian, November 2026): a franchise kit, tiers, badges or ratings of tea houses, self-serve house sign-up, a price calculator or a map with pins; ranks or levels for hosts, public attendee lists, following a host, credit for anything but tea a guest bought, public sales figures, or an application form to become a host.

**One exception, order only (Adrian, 2026-11-21).** The people list may place the people who use the site most nearer the top of "The family". Position is the whole of it: no badges, counts, streaks, nudges or notifications, and no wording that says why anyone sits where they do. The method lives in `worker/src/peopleList.ts`.

**The Tea Table: a curated, classy social page (Adrian, 2026-11-26; in force, and this replaces the old "no social feeds" line).** Adrian: "It can have a little bit of a social feed... a classy social feed, like curated, not like Facebook... We don't want to make this a traditional social network but some of the aspects that work can be integrated... it doesn't seem like a cheesy social network. That's not the main feature. The main feature is more bringing people together over tea." So: one public page shows, newest first, what people have chosen to put on the tea table: shared tastings with their words and photographs, and published session recaps. It shows what has happened, not what is coming. A host, or Adrian for the whole table, may hold a piece at the top for a while by hand, and anyone may keep a piece to their own favourites, with the number of keeps shown to nobody but Adrian in Manage. Nothing rises by itself: no ranking, scores, streaks, algorithmic recommendations or engagement notifications. A person can take their own item off and the owner can hide any item. The test for anything added here is his: does it bring people to a table, and would it look cheesy. **Which social parts beyond these are wanted (a way to show appreciation, replies, following a host) is his to name one by one; build none of them until he has named it.** The public section map is in [SECTIONS.md](docs/SECTIONS.md).

**Third exception, quiet acknowledgement (Adrian, 2026-11-26).** Active people may be acknowledged only through things one person gives another: a host's thank-you, being quoted by name, "photograph by", "poured with", and the word on a page that Adrian grants by hand. No numbers, no levels, no titles for volume, and nothing that nudges. Plain lines worked out by the site, such as "Pours at tables" for someone who has hosted, are welcome: Adrian, 2026-11-27, "The more automated the better." A host's standing may decide how widely their sessions are shown, by Adrian's hand, and that standing is never displayed. See the [Pillar](docs/PILLAR.md) for the member and host journeys.

## NEVER change without explicit confirmation
- Navigation links, tab labels, or routing in `src/components/BottomTabBar.tsx` or any nav component — ask first, do not assume.

## TODO format
`TODO.md` follows the workspace TODO convention (one plain sentence with `_(band: …)_ _(effort: …)_`, big items linked to `todo/plans/<slug>.md`): see the workspace's `docs/workspace/todos.md`. The old **Bold lead.** format is retired.
