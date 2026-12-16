# Speed: the front page is there the moment you type teajia.com

Adrian, 2026-12-15: "The goal is you type it in and it's there instantly. It's fast and responsive." This file holds the measured state of a first visit, the rules that keep it fast, and the remaining work ranked by what it saves. Change it in the same commit as any change to what a first visit downloads.

## How to measure

A first visit to `/` on an iPhone-sized page with a slow 4G link (1.6 Mbit/s, 150 ms), cache empty. Chromium through Playwright, with `Network.emulateNetworkConditions`; WebKit (Safari's engine) through `apt install webkit2gtk-driver xvfb` and `WebKitWebDriver`, because the Playwright WebKit download is blocked in the cloud. Record the largest picture's paint time (LCP), bytes by kind and request count. Test a build with `npx vite build && npx vite preview` and route `/api/**` to the live site.

| Date | LCP (slow 4G) | Fonts | Images | Scripts | Styles |
|---|---|---|---|---|---|
| 2026-12-15, before | 7.4 s | 18 files, 540 KB | 630 KB | 350 KB | 86 KB |
| 2026-12-15, after fonts and photos | 3.3 s | 8 files, 250 KB | 245 KB | 350 KB | 86 KB |
| 2026-12-15, after the first script cut | 3.1 s | 8 files, 250 KB | 245 KB | 300 KB (entry 183 to 136 KB) | 83 KB |
| 2026-12-15, after Manage's styles left | 3.0 s (first paint 2.0 s) | 8 files, 250 KB | 245 KB | 300 KB | 62 KB |

A shop tea page's cold scripts (`scripts/check-loading-budget.mjs`, gzip): 704 KiB before, 519 KiB after the Wisdom Base's generated pages and claims moved behind `loadWisdomData()` (2026-12-16, `src/wisdom/reference/wisdomData.ts`).

Public reads, live from a US edge (2026-12-15): rates, tea spaces, stores and a store's page 0.6 to 1.7 s before, about 0.15 s from the edge copy (PR 948); the Tea Table 1.8 s before, 0.8 s as one batch (PRs 952, 956).

## Rules

- **Fonts are downloaded once per family, style and subset.** Google serves one variable file for every weight; `scripts/dedupe-fonts.mjs` (run after `build-fonts.mjs`) folds the faces into one with a weight range. `fonts.css` is cached for a year under a fixed name, so a change to it bumps the `?v=` on its link in `index.html`, and the font files it names are never renamed in place.
- **A photo is sent at the size it is shown.** The home opener has 640, 960 and 1200 px copies in a `srcset`, and `index.html` preloads the same choice on `/` before any script runs. Small pictures (the home doors show at 84 to 120 px) are stored at about twice that size.
- **A room's styles arrive with the room.** A new class family for one area goes in that area's stylesheet, imported where the classes are used, never in `card-utilities.css`.
- **The first download holds only what the first page draws.** Search, editors and owner tools load in their own files (`lazyPreload` / `lazyWithRetry`), and an owner-only part renders only for the owner. See "A section opens without waiting on its code" in [layout.md](layout.md).
- **A public read answers from the nearest edge.** A read that is the same for every visitor goes in `PUBLIC_EDGE_RULES` (`worker/src/publicEdgeCache.ts`) with a fresh and a stale window: the copy answers at once, and past fresh a new one is read behind it. The stale window is never longer than the handler's own public max-age. A signed-in write starts a new generation at that edge location. Anything marked `no-store` or `private` (the Tea Table, tastings, Teajia's work: a person can take those back), a draft and a signed-in story read are never kept. On the device, `src/lib/queryPersistence.ts` keeps the products, events, rates and stores so a return visit paints them before asking; nothing a person can take back is kept there.
- **Wisdom Base data is not on a tea page's first load.** Shop code reads `GENERATED_CLAIMS` and the generated pages from `src/wisdom/reference/wisdomData.ts` (empty until `loadWisdomData()` fills it), builds lookups with `wisdomDerived()` and draws again through `useWisdomData()`. Wisdom's own pages and Manage import `wisdomDataEager.ts`, which fills it at once. Never import `generatedClaims.ts` or `generatedPages.ts` from a module on the shop's graph.
- **Startup never shows Reload for someone else's error.** Only a failure of Teajia's own scripts, or 20 s with nothing, brings up Reload (`index.html`); in-app browsers and extensions throw their own errors.

## Still to do, biggest saving first

1. **Scripts, 300 KB.** Moved out so far: search, the home editor bar, the Curate stores' sync (`CompassSync`, behind the shared `ErrorBoundary fallback={null}`), About, the room bands and the rate hook (`useRates.ts`). Still on the first page: Wisdom's frame (`WisdomFallback` in `App.tsx`), the icons (38 KB) and motion (44 KB) files, and `api.ts`. Find what pulls a module in with a graph dump (a Rollup plugin writing `getModuleInfo(id).importedIds`) and a breadth-first path from `src/index.tsx`.
2. **Styles.** Manage's rooms (Stock, Library, Curate, Purchases, Logistics) now live in `src/styles/manage-rooms.css`, imported by each file that uses those classes (and `AdminApp.tsx`), so they arrive with the room. `card-utilities.css` still holds the shop's alcove, tasting and Read rules (about 240 KB raw); split those the same way: move rules whose classes start with one prefix, then import the new file in every file that uses one of its classes, and check none of those files is in the entry graph.
3. **Data waits.** Rates, tea spaces, the stores, a store's page and published uncurated stories now answer from the edge (above). Still read from D1 on every visit: the Tea Table, tastings on the main page and Teajia's work (`no-store` on purpose, A4 review findings 4 and 13), Read's curated stories (`no-store`, so an unpublished draft never leaks) and every signed-in read. A read that must stay fresh makes one trip to D1: the Tea Table sends its held pieces, its page and its questions to D1 as one `db.batch` (the allowance guard below runs queries awaited side by side one after another, so `Promise.all` does not help), with each tasting's photographs inside the tasting query. A copy lives at one edge location, so a quiet location still waits once; D1 read replicas (`withSession`) or Smart Placement would shorten that first wait and need the Cloudflare dashboard. The reads still start only after the scripts run (about 0.6 s on a fast line).
4. **The shared-allowance guard before every database read.** Every request that touches D1 first asks the shared allowance governor (a Durable Object, `worker/src/allowanceGuard.mjs`, shared with i64os) for a grant, and the guard runs a request's queries one after another. After the Tea Table went to one batch (1.7 s to 0.8 s from a US edge), a single read still costs about 0.6 s, more than D1 alone should. Measure the reserve call (a `Server-Timing` header) before changing it; a short per-isolate grant would be an i64os decision.
5. **Fonts, 250 KB.** Two serif families (Cormorant Garamond and Lora) plus Plus Jakarta Sans, each with an extended-Latin file. Subsetting to the letters used, or one serif instead of two, is a look decision for Adrian.
