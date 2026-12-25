---
title: "How changes are tested safely"
kg:
  id: teajia:testing-rules
  type: document
  status: active
  audience: private
---

# Testing, CI and the local sandbox

> Moved verbatim from CLAUDE.md on 2026-11-03 so it loads only when needed. The short rules stay in [CLAUDE.md](../../CLAUDE.md).

## Local sandbox — how to verify admin work yourself

`npm run dev` points the site at the **live production API**, so anything you
click in `/admin` edits the real shop. Never verify admin changes that way.

Use the sandbox instead: `npm run sandbox` runs the API locally on 8787 against
its own database plus the site on 7777 pointed at it. Sign in as `sandbox` /
`sandbox` (owner-tier, both shops). The local database carries a copy of the
product catalogue and **no users, customers, invoices or orders**, so clicking
anything is free. Refresh the copy with `npm run sandbox:refresh`.

On a fresh worktree, `npm run sandbox:offline:fixtures` boots a separate shop
from fabricated data and the checked-in migration files. It needs Node 22 and
the `sqlite3` CLI. It uses the same sandbox sign-in and ports.

Full notes, including the browser snippet that drops a session into storage
without touching the sign-in form: [worker/sandbox/README.md](../../worker/sandbox/README.md).

**Do not hand admin verification back to Adrian.** The sandbox exists so the
agent can click the thing it just changed.

## Testing
```bash
npm run test:mobile  # Playwright mobile audit at 390×844 (Mobile Chrome)
```
Catches: JS crashes (error boundaries), 404 pages, JS console errors, horizontal overflow.
The Playwright config starts its own server (`npm run dev:test`); stop any running `npm run dev` first. Takes ~90 seconds.

### What actually runs on a push to main

Until 2026-09-09, nothing did. `deploy-frontend.yml` was `workflow_dispatch` only
and `playwright.yml` ran two of 48 browser specs, so a syntax error unreachable
from those two specs landed green: two JSX comments placed inside an element's
attribute list in `AddProductModal.tsx` broke `tsc`, `vite build` and every
Cloudflare Pages build for two days (six production deploys failed in a row),
because the dev server transpiles a file only when a visited route imports it,
and neither mobile spec opens the admin route that does. Fixed in `2f1b7ea3`.

`.github/workflows/playwright.yml` is the gate, on every pull request and on
every push to main whose exact tree no pull request already passed. Its
`checks` job joins `checks-static` (`npm run lint`, `lint:worker-types`,
`test:src`, `lint:colors`, `test:china-scan`, `test:platform-hardening`),
`build` and the two `worker-tests` shards. Apart from the admin journeys in
`build` (below), none of them depend on a route being visited. `npm run lint` covers `src` only, not `worker/tsconfig.json`, and
`wrangler deploy --dry-run` builds with esbuild, which strips types rather than
checking them; worker type errors are ratcheted by `lint:worker-types`.
`build` also runs `test:admin-behavior`; `mobile` runs `test:mobile`. `e2e-changed` runs the
browser specs a pull request changed.

`.github/workflows/browser-suite.yml` runs every browser spec on main, on the
Desktop Chrome and Mobile Chrome projects (the two `tests/inventory-scroll.spec.ts`
names), four shards, at most once every two hours. A red run names the commits
since the one before it: `git log <previous sha>..<this sha>`. To test main
now, use Run workflow on it.

`recovery` runs nightly: it builds once before Playwright starts so
`playwright.recovery.config.ts`'s own `npm run build && npm run preview` warms
into its 120-second budget. `tea-reference-preview.spec.ts` and
`tea-reference-revision-workflow.spec.ts` stay out of CI:
`playwright.config.ts` excludes them, because they need a server started under
`--mode tea-reference-preview` and a private `TEA_REFERENCE_HANDOFF_PATH` file.

**Worker tests and databases.** `new SqliteD1('migrations')`, `new SqliteD1()`
and `seedFromMigrations()` each hand back a private copy of a database built
once per run (`worker/tests/helpers/databaseTemplate.ts`). Use them. A test
that builds its own from `schema.sql` or the ledger costs up to half a second
of a machine every time it runs.

The final quarantined browser scenario, tasting-note promotion, now checks the
product page's actual figure caption and runs in the blocking browser lanes.
There are no remaining `KNOWN_FAILING_E2E` exclusions or advisory quarantine job.

The browsers are NOT installed by `npm install` on this machine: npm blocks the
install scripts that would fetch them, so a fresh checkout fails every test in a
millisecond with "Executable doesn't exist". Run this once per machine:

```bash
npx playwright install chromium
```

Run the suite with the sandbox disabled; Playwright cannot manage its own browser
processes inside it and every test dies on `kill EPERM`.

**Stop `npm run dev` before running the browser suite.** The config starts
`npm run dev:test`, which points `VITE_API_URL` at the dev server itself so
every API call lands on a Playwright mock. It also sets
`reuseExistingServer`, so if your ordinary dev server is already on 7777 the
suite silently runs against the LIVE API instead. Tests that mock auth then
have their fake tokens rejected by the real worker and fail in ways that look
like app bugs: on 2026-08-31 that alone accounted for eight false failures and
several hours chasing them. If a test fails only when you have been developing,
check which server is on 7777 before believing it.

**A free port is not the same as your port.** The warning above is about 7777,
but the shape of it applies to any port, and the second half is worse because it
does not look like a failure. Adrian runs five or six sessions on this repo at
once and each has its own worktree, so a dev server answering on the port you
picked may be serving a different checkout entirely. On 2026-08-31 a browser run
started on 7788 to avoid disturbing 7777, got a healthy server and three passing
tests, and every one of them had exercised another session's copy of the code.
Reintroducing the defect under test changed nothing, which is the tell: a
mutation that cannot fail its own test means the test is not looking at your
work. Confirm the server is yours before believing a result:

```bash
for p in $(lsof -ti:PORT); do lsof -p "$p" | awk '$4=="cwd"{print $NF}'; done
```

The stronger habit is to make the code prove it: request the file you changed
from the server and check the change is in the response, then run. That is one
command and it converts "the server is up" into "the server is serving my work".

When you do need a server of your own, `PLAYWRIGHT_BASE_URL` skips the config's
managed one entirely, so you can point the suite at a port you started and
verified without touching anyone else's:

```bash
cd "$(git rev-parse --show-toplevel)" && VITE_API_URL=http://localhost:7802 npx vite --port 7802 --strictPort
```

Kill only what you started. Another session's dev server is another session's
verification in progress.

A build is also a prerequisite for two specs: `china-reachability` and
`admin-chunk-failure-production` read `dist/sw.js` and `dist/_headers`, so run
`npm run build` first or they fail on a stale or missing `dist`.

```bash
cd "$(git rev-parse --show-toplevel)" && lsof -ti:7777 | xargs kill 2>/dev/null; npm run build && npm run test:mobile
```

**Run `npm run test:mobile` before pushing any change that touches:**
- `src/components/AccountPanel/` — panel views, navigation, sub-views
- `src/pages/` — any account route page
- Any routing or navigation change in `src/App.tsx`

**Test files (examples, not the full list):**
- `tests/account-panel-mobile.spec.ts` — AccountPanel + linked routes
- `tests/inventory-scroll.spec.ts` — InventoryView scroll regression guard (Desktop + Mobile)

**Screenshots saved to:** `test-results/<spec-name>/` (not committed)

### Known stub/incomplete pages — do not add links to these without building them first
| Route | Status |
|---|---|
| `/account/orders` | Wired (`api.me.orders()`); per-order detail page still missing (TODO in `OrderHistoryPage.tsx`) |
| `/account/samples` | Wired (`api.me.samples()`) |
| `/api/verify/*` | Email delivery is built (Resend, `worker/src/verificationDelivery.ts`) but sends nothing until the worker has `RESEND_API_KEY` and `SENDER_EMAIL`; without them a code request answers 503 `email_not_configured` and the sign-in page says so in words. The same two secrets gate signup verification. `DEV_RETURN_VERIFY_CODES=true` (dev only) echoes the code so a sandbox with no provider can walk the whole sign-in. WhatsApp delivery is not built |

### Loading regressions

Every `npm run build` checks cold JavaScript size for the shared shell, Read,
Shop, a product link and Manage. The limits in `scripts/check-loading-budget.mjs`
count each reachable static import once per destination, gzip each file separately
and ignore earlier releases carried for open tabs. Run
`node scripts/check-loading-budget.mjs dist` to inspect an existing build.
When a route grows, trace the new imports in `dist/.vite/manifest.json` and
move optional editors, tools and reference data out of the initial render.

The browser checks in `tests/boot-loading.spec.ts`, `tests/catalogue-demand.spec.ts`,
`tests/product-loading.spec.ts` and `tests/manage-loading.spec.ts` hold back
individual responses and count requests. Keep the assertions on usable content
while a secondary response is still pending. This makes them independent of CI
machine speed. The transport, page import and version recovery tests in
`src/lib` use a fake clock to check hard deadlines and retries.
