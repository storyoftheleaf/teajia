# Teajia

Teajia is a home for fine tea and the people who source it, study it and share it: [teajia.com](https://teajia.com).

## In plain words

**What a visitor can do**

- **Read:** stories, lessons, and Wisdom, the reference for teas, regions and makers.
- **Tea table:** see what people chose to share after drinking tea together.
- **Offerings:** find a way in, such as hosting a table or opening a tea space.
- **Shop:** look at teas and teaware, and order.

**What a member can do.** Your Table is the private side: teas you have kept, notes, orders and the tables you host.

**What a shop can do.** Manage is the working side: what is in stock, what was bought, invoices and guests. Each person sees only the rooms they were given.

**How to open it.** Go to [teajia.com](https://teajia.com). Once signed in, open [Your Table](https://teajia.com/account) or [Manage](https://teajia.com/admin).

**How it connects.** AR Create is where talks and recordings become stories; Teajia is where they are published. New tea knowledge belongs in Wisdom, so there is one place to look it up.

## For whoever works on the code

Read the [Pillar](docs/PILLAR.md) for the product, [Direction](docs/CONSOLIDATED_DIRECTION.md) for current work and the [document guide](docs/INDEX.md) for technical references.

## Structure

- **Public site** — Read, Tea table, Offerings and Shop. The [section map](docs/SECTIONS.md) explains how these connect.
- **Admin** (`/admin/*`) -- Private inventory management, invoicing, cost tracking, and analytics. Protected by JWT auth.
- **Worker API** (`worker/`) -- Cloudflare Worker backend with D1 (SQLite) database for products, invoices, exchange rates, and auth.

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | React 19, TypeScript, Vite 6 |
| Routing | react-router-dom v7 |
| State | Zustand (client), React Query (server) |
| Backend | Cloudflare Workers + D1 (SQLite) |
| Styling | Tailwind CSS |
| Deploy | Cloudflare Pages (frontend) + Workers (API) |

## Development

```bash
npm install
npm run dev          # Frontend at http://localhost:7777 (port reserved — see CLAUDE.md)
```

### Worker (API)

```bash
cd worker
npm run dev          # Pulls secrets from Infisical, then wrangler dev at http://localhost:8787
```

## Environment

Secrets live in Infisical (project: Teajia) — see the Secrets section in
`CLAUDE.md`. `npm run dev` (root and worker) generates `.env.local` /
`worker/.dev.vars` from Infisical on boot; neither file is tracked.

## Browser Tests

Playwright is pinned in the project dependencies. After a clean install, install
the supported Chromium browser once, then run the mobile regression suite:

```bash
npm ci
npx playwright install chromium
npm run test:mobile
```

The Playwright runner starts Vite through `npm run dev:test`; browser tests do
not require Infisical or a generated `.env.local`. CI installs Chromium with its
Linux system dependencies before running the same `test:mobile` command.

## Build & Deploy

Deploys run from GitHub Actions on push to `main`:

- `.github/workflows/deploy-frontend.yml` — type check, color lint, build, then
  Cloudflare Pages deploy to project **`teajiafinal`** (teajia.com). Do NOT
  deploy to the abandoned `teajia` Pages project.
- `.github/workflows/deploy-worker.yml` — worker tests, D1 migrations
  (`wrangler d1 migrations apply`), then worker deploy.

Manual builds: `npm run build` → `dist/`. The `_redirects` file handles SPA routing.

## Architecture

Both the public shop and admin inventory read from the same Cloudflare D1 database:
- Public: `GET /api/products/public` -- returns only active, public products with sensitive fields stripped
- Admin: `GET /api/products` -- returns all products (requires admin auth)

See `CLAUDE.md` for full architectural context.
