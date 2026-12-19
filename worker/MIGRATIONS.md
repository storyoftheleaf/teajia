# Database migrations & schema provenance

> `schema.sql` bootstraps clean databases. Cloudflare's D1 migration ledger
> tracks forward migrations for existing databases.

## Source of truth

**`worker/schema.sql` is the canonical schema.** A ground-up build is:

```bash
cd worker
npm run db:init        # wrangler d1 execute teajia-db --remote --file=./schema.sql
npm run db:seed        # optional sample data
```

`schema.sql` is **idempotent** (`CREATE TABLE/INDEX IF NOT EXISTS`) and already
absorbs the cumulative result of the numbered migrations — including the core
tables (`products`, `invoices`, `invoice_line_items`, `customers`,
`activity_logs`) that exist **only** here and in no numbered migration.

> ⚠️ Do **not** rebuild from `migrations/` alone: those base tables are not
> defined there, so it produces a broken schema. The numbered files are a
> forward-only reconciliation journal applied to the already-live D1 as the
> schema evolved. `wrangler d1 migrations apply` records their filenames in
> D1's migration ledger.

## Applying a new migration

```bash
cd worker
npm run ship
```

`ship` applies pending migrations and THEN deploys the Worker, in that order,
because the order is not a preference: a migration that adds a column the new
Worker selects has to land first, or every query against that table fails
between the two commands. Migrations alone are still:

```bash
cd worker
wrangler d1 migrations apply teajia-db --remote
```

**Never apply a migration with `wrangler d1 execute --file=`.** It runs the SQL
but writes nothing to D1's ledger, so the file still counts as pending. The next
`migrations apply` runs it a second time, and since SQLite has no
`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, a column-adding migration fails with
`duplicate column name` and takes the rest of the batch down with it. If it has
already happened, mark the file applied by hand in `d1_migrations` rather than
letting the next apply trip over it.

Then **fold the change into `schema.sql`** so the canonical source stays
current (e.g. migrations 086–088 are already reflected there).

Migration `118_email_verification_and_provider_jobs.sql` adds purpose-bound,
nonce-bound signup email challenges, durable `users.email_verified_at` identity
state, and account-scoped provider job locks. It backfills verification only for
identities already vouched for by Google, a platform role, or an active account
membership. Apply it before deploying the corresponding Worker.

Migration `119_curate_import_analysis.sql` adds AI-analysis state, per-source
outcomes, vendor-group review, exact receipt-cost provenance, and durable
Curate-to-Inventory receipt links for the full-screen import workflow.

Migration `0073_teajia_family.sql` adds new tables only (member photographs,
a member's cover per tea, tasting shares, restock requests, reports, the
owner's hides) for the Teajia family plan (`https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/teajia-family.md`). It
reads and changes no existing row and is folded into `schema.sql`. Routes:
`worker/src/familyRoutes.ts`.

Migration `0074_family_page_tier.sql` adds one column, `contributors.page_tier`
(`family`, `creator`, `master`, or NULL for a page from before the family). It
reads and changes no existing row and is folded into `schema.sql`. The word on
a page, the review gate (family pages go live without it) and Pay (tea masters
only) read it: `worker/src/familyPages.ts`.

Caveats baked into this repo's history:
- SQLite `ALTER TABLE ... ADD COLUMN` has **no `IF NOT EXISTS`** — column-adding
  migrations (e.g. 087, 088) error if run twice. Apply each exactly once.
- `CHECK` / `NOT NULL` additions require a full table rebuild — see the
  review-required template in `089_inventory_integrity_constraints.sql`. Never
  auto-apply a rebuild; copy the live column list verbatim first.

## Duplicate-numbered files (historical — do not re-run blindly)

Several migration numbers were reused for unrelated changes. On a fresh restore
this is moot (use `schema.sql`); the notes below disambiguate the journal:

| Number | Files | Canonical / notes |
|---|---|---|
| 004 | `004_add_form_column.sql`, `004_events_v2.sql`, `004_saved_locations.sql` | Three unrelated changes. `004_add_form_column.sql` is a `SELECT 1` no-op. All folded into `schema.sql`. |
| 012 | `012_invoice_source_event.sql`, `012_source_compass_entry_id.sql` | Both real, both applied; both columns present in `schema.sql`. |
| **017** | `017_multi_account_patched.sql` | Canonical artifact. Production evidence retained in the hardening plan: legacy ledger rows 18/19 recorded both former filenames at the same timestamp; the read-only evidence query wrote zero rows. Repository history and migration 018 show the patched variant is the convergent artifact. No production ledger/data mutation is required. |
| 025 | `025_notes.sql`, `025_stock_ledger_seed.sql`, `025_venues.sql` | Three unrelated; all applied. |
| 028 | `028_customer_type.sql`, `028_invoice_custom_items.sql`, `028_sample_data.sql` | Three unrelated; all reflected in `schema.sql`. |
| 058 | `058_articles_category_vocabulary.sql`, `058_in_transit_details.sql` | Two unrelated; both applied. |
| 059 | `059_contributors.sql`, `059_session_product_link.sql`, `059_session_reserve_grams.sql` | Three unrelated; all applied. |
| 082 | `082_compass_verdict.sql`, `082_oauth_authorize_requests.sql`, `082_tea_discovery_profiles.sql` | Three unrelated; all applied. |

Keep every forward change in both a numbered migration and `schema.sql`. Never
rename a migration after its filename has entered a production D1 ledger.
