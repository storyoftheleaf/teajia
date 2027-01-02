# November 2026 route inventory

This dated inventory preserves the route and role comparisons used during the section overhaul. For the current section names and destinations, read [the section map](SECTIONS.md). For exact routes and authorization, consult [public routes](../src/App.tsx), [Manage routes](../src/admin/AdminApp.tsx) and [the access guide](MEMBERS_AND_ACCESS_GUIDE.md).

## The Manage column

The Manage rooms come from one list, `src/components/manageNav.ts`, read by the desktop column, the phone's site panel and the Manage door in Your Table. Each room shows only to someone the route behind it admits (`getVisibleAdminItemIds` in `src/components/navigationConnections.ts`). One word per route: `src/components/manageNav.oneWord.test.ts` fails if a route carries two words or a word leads to two routes, across this list and the phone's admin bar.

| Room | Route | Shows for | Children |
|---|---|---|---|
| Today | `/account` (Your Table's "Your shop"; `/admin/dashboard` redirects there) | owner tier | |
| Stock | `/admin/stock` | catalog or stock | Tea Glossary, Capture, Curate, Carry from network (catalog) |
| Sales | `/admin/activity` | sell | Collections (`?tab=collections`, with publish too), Wholesale |
| Publish > Collections | `/admin/collections` | publish without sell | |
| People | `/admin/people` | any bundle | Customers (tags are words over the list, Edit tags at `?tags=edit`), Suppliers, Hosts (owner tier, `?tab=hosts`), Sellers (Teajia's owner alone, `?tab=sellers`: invite someone who sells here, copy their private link, limit where they ship) |
| Events | `/admin/events` | gather | |
| Magazine | `/admin/magazine` | publish | Tasting Notes |
| Wisdom | `/admin/wisdom` | publish | |
| Network | `/admin/network` | catalog or sell | |
| Members | `/admin/access` | members, or owner tier | |
| Settings | `/admin/settings` | owner tier | |

The phone's bottom bar carries the site's words everywhere, Manage included (Adrian, 2027-01-01: "Keep bottom static"). On Your Table a brown row over it opens the rooms a person may use: sales, stock, sessions, people, then a thought (`workLinks` in `src/components/AccountPanel/ledger/QuickStarts.tsx`).

---

## Every route

### Public and member routes (`src/App.tsx`)

| Route | Opens | Notes |
|---|---|---|
| `/admin/*` | AdminApp |  |
| `/` | Storefront |  |
| `/article/:slug` | ArticleRouteSwitch |  |
| `/read` | ReadIndex |  |
| `/read/leaf-to-liquor` | LeafToLiquor |  |
| `/read/leaf-to-liquor/:template` | LeafToLiquor |  |
| `/read/rock-remembers` | RockRemembers |  |
| `/read/earth-water-fire` | EarthWaterFire |  |
| `/read/before-the-mist` | BeforeTheMist |  |
| `/read/atlas` | AtlasMapOfMountains |  |
| `/read/craft` | CraftPotThatRemembers |  |
| `/read/porcelain-and-tea` | CraftRenewalPorcelain |  |
| `/read/essay` | EssayLongWayToCup |  |
| `/read/field-notes` | FieldNotesTwoRoomsBali |  |
| `/read/field-study` | FieldStudyWaterBeforeLeaf |  |
| `/read/history` | HistoryTenThousandMornings |  |
| `/read/legend` | LegendImmortalsCliff |  |
| `/read/ritual` | RitualSevenSteeps |  |
| `/read/tasting` | TastingVocabularyOfTaste |  |
| `/read/tea-house` | TeaHouseQuietHours |  |
| `/read/lessons` | LessonsHub | Read's Lessons shelf (was Craft); lessons at `?v=course`, `journeys`, `reading`, and unlisted `spaces`, `wisdom` |
| `/wisdom/glossary` | GlossaryPage | the glossary, moved from Craft |
| `/craft`, `/craft?v=...`, `/craft/*` | CraftMoved | redirect: glossary to `/wisdom/glossary`, any other view to `/read/lessons?v=` the same, landing to `/read/lessons` |
| `/learn` |  | redirect to `/read/lessons` |
| `/shop` | Shop |  |
| `/liu-bao`, `/dark` and every other tag (`shared/shopTagIds.json`) | Shop | the shop on that tag's teas alone; the address people share. At a seller's own address, their teas |
| `/shop/product/:id` | ProductPage |  |
| `/advise` | AdvisePage |  |
| `/consult` |  | redirect to `/advise` |
| `/for-your-space` | ForYourSpacePage |  |
| `/spaces` | redirects to `/tea-houses` |  |
| `/start` | StartHerePage |  |
| `/discover` | DiscoverPage |  |
| `/store-launch-playbook` | StoreLaunchPlaybookPage |  |
| `/collection` | SharedCollection |  |
| `/wisdom` | WisdomFallback |  |
| `/wisdom/cultivars` | WisdomFallback |  |
| `/wisdom/cultivar/:id` | WisdomFallback |  |
| `/wisdom/regions` | WisdomFallback |  |
| `/wisdom/region/:id` | WisdomFallback |  |
| `/wisdom/producers` | WisdomFallback |  |
| `/wisdom/producer/:id` | WisdomFallback |  |
| `/wisdom/marks` | WisdomFallback |  |
| `/wisdom/mark/:id` | WisdomFallback |  |
| `/wisdom/styles` | WisdomFallback |  |
| `/wisdom/style/:id` | WisdomFallback |  |
| `/wisdom/named` | WisdomFallback |  |
| `/wisdom/named/:id` | WisdomFallback |  |
| `/about` | AboutPage |  |
| `/mcp` | McpPage |  |
| `/account` | AccountPanel page or AccountRouteBridge | Page with `YOUR_TABLE_PAGE_OPEN`; overlay by default |
| `/account/sessions` | AccountPanel sessions page | `YOUR_TABLE_PAGE_OPEN`, off by default |
| `/account/tea-houses` | AccountPanel house switcher page | `YOUR_TABLE_PAGE_OPEN`, off by default |
| `/account/favourites` | FavouritesPage | `FAVOURITES_OPEN`, off by default; signed-in list |
| `/account/journal` | JournalPage |  |
| `/account/collection` | CollectionPage |  |
| `/account/cellar` | CellarPage | A tea the shop shows opens the shop's own page over the chest; "Bought" opens the order, "From <sit>" the sit |
| `/account/collections` | SharedCollectionsPage |  |
| `/account/sits` | YourSitsPage | Where you sat; `/account/sits/:id` a private sit, `/account/sits/invite` its invitation |
| `/account/journey` | redirect | To `/account/sits`, query and hash kept (also `/account/journey/sits/:id`, `/account/journey/sit-invite`) |
| `/signin` | SignInPage |  |
| `/signup` | SignUpPage |  |
| `/account/settings` | AccountSettingsPage | Steps You and, for the owner tier, Your shop (`?step=shop`) |
| `/account/profile` | redirect | To `/account/settings#your-page`, query kept |
| `/account/orders` | OrderHistoryPage |  |
| `/account/orders/:id` | OrderDetailPage | Each tea's name opens its shop page while the shop has it |
| `/account/samples` | SampleHistoryPage |  |
| `/account/docs` | DeveloperDocsPage |  |
| `/account/briefing` | BriefingPage |  |
| `/design/article-editor` | ArticleEditorHarness | development only |
| `/design/system` | DesignSystemShowcase | development only |
| `/events` | EventsPage |  |
| `/tea-table` | TeaTablePage | `TEA_TABLE_OPEN`, off by default; sends visitors Home when off |
| `/tea-feed` | Redirect | To `/tea-table` when its switch is on, otherwise Home |
| `/event/:slug` | EventLanding |  |
| `/event/:slug/recap` | EventRecapPage |  |
| `/m/:magicToken` | GuestManagement |  |
| `/order/:ref` | OrderStatusPage |  |
| `/reset-password` | ResetPasswordPage |  |
| `/journey` | JourneyPage |  |
| `/passport/:token` | redirect to `/account/sits` (2026-12-16) |  |
| `/invite/:token` | GuestInviteClaimPage |  |
| `/s/:sampleId` | SamplePage |  |
| `/share/:token` | ShareCardPage |  |
| `/c/:slug` | PublicCollectionPage |  |
| `/session/:id` | SessionPage | Once completed, a link to Your tastings (`/account/journal`); nothing is added while people sit |
| `/join` | JoinPage |  |
| `/join/:code` | JoinPage |  |
| `/t/:token` | TableCardPage |  |
| `/u/:slug` | ShelfPage |  |
| `/find-a-table` |  | redirect to `/tea-houses` (2026-12-15) |
| `/tea-houses/visit` | redirect to `/tea-houses` (2026-12-16) | Behind `TEA_HOUSES_OPEN` |
| `/community` |  | redirect to `/tea-houses` |
| `/store/:slug` | Storefront |  |
| `/sell/:token` | SellPage | A seller's private page, by its link alone |
| `/people/:slug` | ContributorProfilePage |  |
| `/people/:slug/favorites` | ProfileFavoritesPage |  |
| `/people/:slug/pay` | ProfilePaymentPage |  |
| `/people` | ContributorsIndexPage |  |
| `*` |  |  |

### Manage routes (`src/admin/AdminApp.tsx`)

| Route | Opens | Gate |
|---|---|---|
| `/admin` |  | redirect to `/admin/stock` |
| `/admin/home` |  | redirect to `/admin/stock` |
| `/admin/compass` | CurateToStock | redirect to `/admin/stock` |
| `/admin/compass-playbook` | CurateToStock | redirect to `/admin/stock` |
| `/admin/compass-current` | CurateToStock | redirect to `/admin/stock` |
| `/admin/capture` | DraftsView | catalog |
| `/admin/pour` | PourView (pick a tea, type its weight, send the sit) | gather |
| `/admin/events` | EventsManager | gather |
| `/admin/events/:id` | EventDetail | gather |
| `/admin/tasting-events` | opens Sessions, where tastings are listed with the tables | gather |
| `/admin/tasting-events/new` | TastingEventForm | gather |
| `/admin/tasting-events/:sessionId` | TastingControlRoom | gather |
| `/admin/tasting-events/:sessionId/live` | TastingControlRoom | gather |
| `/admin/venues` | VenueManager | gather |
| `/admin/samples` |  | redirect to `/admin/stock?view=samples&samples=1` |
| `/admin/activity` | ActivityView | sell |
| `/admin/activity-logs` |  | redirect to `/admin/activity?tab=log` |
| `/admin/people` | PeopleView | any bundle |
| `/admin/people/:customerId` | CustomerProfilePage | any bundle |
| `/admin/contact-tags` | redirects to `/admin/people?tags=edit` | any bundle |
| `/admin/stock` | InventoryView | catalog or stock |
| `/admin/inventory` |  | redirect to `/admin/stock` |
| `/admin/intake` | IntakeWorkspace | catalog or stock |
| `/admin/dashboard` |  | redirect to `/account` (Today is part of Your Table) |
| `/admin/vendors/:vendorId` | VendorProfileView | catalog or stock |
| `/admin/products/:id/story` | ProductStoryView | catalog |
| `/admin/purchase-orders` |  | redirect to `/admin/people?tab=purchase-orders` |
| `/admin/team` |  | redirect to `/admin/access` |
| `/admin/launch-playbook` |  | redirect to `/admin/account-settings` |
| `/admin/access` | AccessView | members |
| `/admin/access/platform` | PlatformAccessView | platform staff |
| `/admin/currency` | CurrencyRatesView | platform staff |
| `/admin/mcp-tokens` | MCPTokensView | owner tier |
| `/admin/oauth-consent` | OAuthConsentView | owner tier |
| `/admin/oauth-consent/:requestId` | OAuthConsentView | owner tier |
| `/admin/tasting-notes` | CustomerNotesView | publish |
| `/admin/wisdom` | WisdomView | publish |
| `/admin/network` | NetworkLanding | catalog, sell or platform staff |
| `/admin/network/catalog` |  | redirect to `/admin/network?tab=catalog` |
| `/admin/network/suggestions` |  | redirect to `/admin/network?tab=suggestions` |
| `/admin/network/wholesale` |  | redirect to `/admin/network?tab=wholesale` |
| `/admin/network/adoptions` |  | redirect to `/admin/network?tab=adoptions` |
| `/admin/network/listings/:listingId` | PartnerListingEdit | catalog, sell or platform staff |
| `/admin/network/wholesale/new` | WholesaleOrderDraft | sell |
| `/admin/network/wholesale/:orderId` | WholesaleOrderDraft | sell |
| `/admin/network/wholesale/:orderId/timeline` | WholesaleOrderTimeline | sell |
| `/admin/account-settings` | AccountSettingsView | owner tier |
| `/admin/platform` | PlatformAdminView | platform staff |
| `/admin/platform/audit-log` | PlatformAuditLogPage | platform staff |
| `/admin/platform/all-stock` | MovementStockView | platform staff |
| `/admin/magazine` | MagazineView | publish |
| `/admin/contributors` | redirects to `/admin/people?tab=hosts` | owner tier |
| `/admin/collections` | redirects to `/admin/activity?tab=collections` for whoever sells too; CollectionsView otherwise | publish |
| `/admin/collections/inbound/:pubId` | InboundCollectionView | publish |
| `/admin/collections/:id` | CollectionEditView | publish |
| `/admin/catalog` | CatalogView | catalog (a platform account goes to `/admin/stock`) |
| `/admin/teaware` |  | redirect to `/admin/stock` |
| `/admin/personal` |  | redirect to `/admin/stock` |
| `/admin/customers` |  | redirect to `/admin/people` |
| `/admin/sources` |  | redirect to `/admin/people` |
| `/admin/orders` |  | redirect to `/admin/activity?tab=orders` |
| `/admin/records` |  | redirect to `/admin/activity?tab=log` |
| `/admin/settings` |  | redirect to `/admin/account-settings` |
| `/admin/*` (anything else) |  | redirect to `/admin/home` |

---

## Public Routes (Guest + all tiers)

### / (Home)
- Hero section, magazine feed, network store strip, search
- **Status:** WIRED

### /read
- The Read index: the interactive issue, conversations, field notes and long reads. A visitor sees only published pieces; a signed-in Teajia owner or editor sees every piece, drafts marked (`src/pages/read/articleLive.ts`)
- **Sub-routes:**
  - `/read/leaf-to-liquor` (and `/read/leaf-to-liquor/:template`): From Leaf to Liquor, published, first in the interactive issue
  - `/read/<article>`: one route per immersive article
  - `/article/:slug`: the editor's articles, full-screen reader; the scrolling reader ends on the footer, opened by Read's three shelves
- **Status:** WIRED

### /read/lessons (Lessons, once Craft)
- Read's second shelf. Begin, Practise and Go further groups: Discover Your Tea (live), and four lessons built as Read pages (`src/pages/lessons/`), each open only to Teajia's editors until its row in `lessonsLive.ts` is live: Six Foundations (`?v=course`), Brewing by Tea Type (`?v=brewing`), Three Journeys (`?v=journeys`), Reading and Listening (`?v=reading`). A visitor at a lesson's address sees its name and "coming soon"
- Every tea fact in a lesson is a quoted Wisdom passage (`wisdomPassage.tsx`); the teas Adrian links to a foundation in Content Links (modules m1 to m6) show at its end
- **Status:** WIRED (future: contextual content surfacing from knowledge graph)

### /advise (Consultation)
- Question form (Consult page)
- Path cards, consultation entry points, guides
- **Status:** WIRED

### /shop
- Tea + teaware grid, Flavor Map (coming), product filtering
- **Sub-routes:**
  - `/shop/product/:slug` opens AlcoveModal with full detail. The segment is the readable name from `products.slug`; the legacy UUID still resolves (see `worker/migrations/132_product_slugs.sql`)
  - Product detail: rich lore, tasting notes, origin, brewing parameters, taste-alike discovery
  - Teaware detail: specifications, usage guides
- **Status:** WIRED (Flavor Map coming)

### /events
- Event list, upcoming sessions, event cards. With no table ahead it has no tab row and no empty sentence: it opens on the newest sits from the Tea table, the other past tables, then the rooms and the people (`WhatThereIs`). It never offers a seat from Teajia: a seat is asked of the host, on a table's own invitation
- **Sub-routes:**
  - `/event/:slug`: Event landing: description, attendee count, RSVP flow, tea menu preview
  - `/event/:slug/recap`: Published recap, public “Poured with” credits, the shown tea space it was held in, the host's next sit, and any included notes or photographs with permission. Its own host sees their table strip (`HostTableBar`). Family photo credit and recap credit open with `TEA_TABLE_OPEN`.
- **Status:** WIRED

### /tea-table

- Off by default. Enable the page and controls with `VITE_TEA_TABLE_OPEN=true` on the site and the API with `TEA_TABLE_OPEN=true` in the Worker. When off, Tea Table API routes return 404.
- Public list of eligible tastings shared with fresh Tea Table consent and published public network recaps that hosts place there. Its newest-first order uses the placement time. Manual holds expire.
- All, Tastings and Sessions use the `show` refinement. Earlier uses the `before` step. Sessions and People are separate links. Nothing still to come is named.
- Signed-in keeps are private. The platform owner alone sees totals in Manage under Publish, Guest notes, where they can hide or restore pieces. “Take off the table” can leave the author’s tasting on their profile.

### /tea-houses/visit

- Folded into the tea spaces page (Adrian, 2026-12-16): the address opens `/tea-houses`. `/spaces` redirects to `/tea-houses` (2026-12-16). `/find-a-table` and `/community` open `/tea-houses` (2026-12-15).

### /store/:storeSlug
- Location/Tea Master public storefront
- Products by account, store profile, contact, WhatsApp order button
- A seller who runs their own Shopify shop (`worker/src/sellers/`) has the shop itself (Adrian, 2026-12-31): `Storefront` draws `Shop` with their teas in it, so a change to the shop reaches every seller's store. On top stand only their name, their page and where they ship. A tea's sizes and money are their shop's own. The order goes to their own checkout. A subdomain spelled as their shop's name leads here once they are open.
- **Status:** WIRED

### /about
- Adrian's story, sourcing philosophy, contact, press
- **Status:** WIRED

### /people and /people/:slug
- Published people directory and one global profile per person. “Pours at tables” is based on public credit on a completed session and has no effect on order. The person’s page can show the word Adrian granted by hand. “Pours at tables” opens with `TEA_TABLE_OPEN`; the granted word has no switch.
- A host’s own tea selection comes from their active public storefront account. Guest collaborations are shown separately.
- **Sub-routes:**
  - `/people/:slug/favorites`: shareable Public favorites
  - `/people/:slug/pay`: external transfer destinations with optional account, amount, currency, and reference context
- **Status:** WIRED

### /wisdom and /wisdom/*
- Public Tea Wisdom Base for cultivars, regions, producers, marks, styles, and named teas; a plant, a mark and a style each list the shop's teas that stand on them (`ReferenceTeas`)
- Approved related teas and writing render on detail pages; explicitly hidden nodes fail closed on direct access
- **Status:** WIRED

### Marketing & Onboarding Routes

- `/for-your-space`: B2B marketing page (private events, ongoing supply, team experiences) with WhatsApp inquiry CTA
- `/spaces`: redirects to `/tea-houses` (the old Network location showcase is retired)
- `/start`: "Start Here" path picker routing to /read/lessons, /shop, /advise, /admin, /read

**Status:** WIRED. PREVIEW_MODE flag was removed 2026-04-27 (was permanently `false`).

---

## Member Routes (/account/*)

Member records require sign-in. Your Table itself can show a visitor view.

### /account

- Your Table opens as the existing overlay by default. `VITE_YOUR_TABLE_PAGE_OPEN=true` makes the person glyph open a grouped page at `/account`. The page uses the same tiles and omits empty groups.
- The page opens Sessions at `/account/sessions` and the house switcher at `/account/tea-houses`. Journal and Tea Chest open the existing member pages. The “remember” tile still opens `/account/collection`.
- The Worker’s `YOUR_TABLE_PAGE_OPEN=true` enables the signed-in journal share-state read at `GET /api/family/tasting-shares`.

### /account/favourites

- Private page for kept articles, shop teas saved with the existing heart, and marked Tea Chest teas. Each nonempty group appears and each item can be removed. “From the Tea Table” needs `TEA_TABLE_OPEN` too.
- `VITE_FAVOURITES_OPEN=true` enables the page and the article and Tea Chest controls. `FAVOURITES_OPEN=true` enables the Worker endpoints. While closed the page shows Not Found and the endpoints return 404. With the page open, signed-out visitors go to sign-in and back.

### /account/journal
- Tasting journal: list of tasting entries
- Open an entry to read or edit your private tasting and score. Shared views omit other people’s scores and score-like verdicts. The authenticated structured tasting host’s live endpoint is the remaining exception on this branch. Score privacy has no dedicated flag.
- With the Your Table page flag on, eligible shop-tea entries show the profile share state and can reopen Share.
- Add new tasting (start from product detail or here)
- Inventory deep links can focus the exact personal entry through `tea` and `entry` query parameters
- **Status:** WIRED (per project_tasting_model: one CustomerTasting per user × product)

### /account/profile
- Moved into `/account/settings` (the You step, `#your-page`); the old address sends there
- Tea Master public-profile draft, readiness, portrait, Public favorites, and external payment destinations
- Draft publication remains owner/platform reviewed; Request changes carries a reviewer note
- Profile, favorites, and payment share links are directly copyable
- **Status:** WIRED

### /account/collection
- The existing member view for saved shop teas and collections shared with them.
- Owned teas live at `/account/cellar`. The independently flagged Favourites page has its own address.
- **Status:** WIRED (favorites)

### /account/sits (was /account/journey)
- Where you sat (`GET /api/me/seats`), private sits and hosted tables, saved setups, private reflections
- Your words at the table, teas you marked there, the kinds and places of tea you have met (no counts, no marks). Each tea opens its shop page (only a tea the shop shows to anyone), each sit its own page, each kind and place its Wisdom page where one is written
- **Status:** WIRED

### /account/orders
- Purchase history via WhatsApp orders
- Order status tracking by order ref
- **Status:** WIRED (order list); per-order detail page remains open in Track 6

### /account/samples
- Requested/received tasting samples
- Sample detail, request flow
- **Status:** WIRED (sample history)

### /account/settings
- The one Settings page. You: your details (name, email, username, phone), sign-in and password, appearance, email answers, Your page, delete account
- Your shop (owner tier, `?step=shop`): one door to the shop's settings at `/admin/account-settings`
- **Status:** WIRED (profile edit: API handler in progress)

---

## Admin Routes (/admin/*)

All behind JWT auth. Bundle-gated per NETWORK_ROLLOUT_PLAN Step 0.

### /admin (Dashboard)
- Overview for any admin
- The Manage column beside the rail lists the rooms this person may open (see "The Manage column" above)
- **Status:** WIRED

### Admin Tools: Bundle-Gated Access

Bundles (per NETWORK_ROLLOUT_PLAN): Catalog, Stock, Publish, Gather, Sell, Members

#### Catalog Bundle
- `/admin/inventory`: Stock view, product list (entry point for "Carry from network")
- `/admin/products`: Product edit/create (tea profiles)
- `/admin/network?tab=catalog`: Catalog browse (carry from network, step 2)
- `/admin/network?tab=suggestions`: Incoming edit suggestions (step 3)
- `/admin/compass`: opens Stock
- `/admin/capture`: Quick data entry for sourcing
- **Status:** Mostly WIRED (Catalog browse: STUB; Suggestions: STUB per UI brief)

#### Stock Bundle
- `/admin/inventory` (stock tab): Quantity management
- `/admin/purchase-orders`: Purchase order creation/management
- RPC actions: reserve-stock, release-stock, increment-stock
- **Status:** PARTIAL (no bundle enforcement on some endpoints; HIGH RISK gaps on RPC)

#### Publish Bundle
- `/admin/magazine`: Article editor, layout (150+ variants)
- `/admin/activity?tab=collections` (`/admin/collections` without the sell bundle): Curate lists, add items, publish to shop or public
- `/admin/tasting-notes`: Tasting notes, under Magazine in the column
- **Status:** WIRED (owner-gated, no bundle fallback yet)

#### Gather Bundle
- `/admin/events`: Event CRUD, capacity, waitlist, RSVP approvals
- `/admin/events?tab=venues`: Venue/space management
- `/admin/events?tab=interest`: Interest signups/forms
- **Status:** WIRED (no explicit bundle gate yet; HIGH RISK gaps on event RPC)

#### Sell Bundle
- `/admin/activity`: Orders: invoices, transaction log, activity
- `/admin/activity?qi=1`: Quick invoice creation
- `/admin/wholesale`: Wholesale order draft → submission → fulfillment (step 4; future UI per brief)
- Invoice management (create, update, delete, fulfill, void)
- **Status:** PARTIAL (bundle-gated on wholesale endpoints; HIGH RISK gaps on invoice RPC)

#### Members Bundle
- `/admin/access`: Location Owner view: roster, member invite, bundle grants
- Editor sheet: revoke/grant bundles per member (Catalog, Stock, Publish, Gather, Sell, Members)
- **Status:** WIRED (API done; UI drawer for mobile coming)

#### Owner-Only (No Bundle Shortcut)
- `/admin/settings`: Settings (redirects to `/admin/account-settings`): branding, profile
- `/admin/people?tab=team`: Staff roster (separate from Members/Access)
- **Status:** WIRED

---

## Platform Tier Routes

### /admin/access/platform
- Location Owner and Tea Master register (future: sub-counts: Locations, Masters, Pending)
- Roster by account kind; tap account → sub-frame with that account's roster
- Hidden Platform tab: application queue, trust tier management
- **Status:** WIRED (roster live; adoption queue surfaces in `/admin/network?tab=adoptions`)

### Account Switcher ("Acting As")
- AccountPanel context → setActiveAccountId dropdown
- X-Teajia-Account header + active_account_id JWT claim enforce scoping
- OperatingAsBanner shows: "Operating as [name]: every action is logged"
- Every cross-account write audited to platform_audit_log
- **Status:** WIRED (audit clarity: acting_as_account_id field TODO)

---

## Single-Use / Token-Based Routes

All public (no auth required).

| Route | Purpose | Status |
|---|---|---|
| `/m/:magicToken` | Event guest link (pre-auth) | WIRED |
| `/order/:ref` | Order status by reference | WIRED |
| `/reset-password` | Password reset via token | WIRED |
| `/passport/:token` | Opens Your tables (old passport page retired 2026-12-16) | REDIRECT |
| `/invite/:token` | Guest invite claim | WIRED |
| `/s/:sampleId` | Sample detail | WIRED |
| `/share/:token` | Social proof / attestation card | WIRED |
| `/c/:slug` | Public collection by slug | WIRED |
| `/session/:id` | Gathering detail by ID | WIRED |
| `/t/:token` | Guest feedback at the table, from the Tea Compass feedback QR | WIRED |
| `/journey` | Public journey view (deprecated; see /account/sits) | WIRED |
| `/compass` | Tea preference quiz (member-gated) | WIRED (sync: PARTIAL) |

---

## Known Stubs & Orphans

| Route | Status | Notes |
|---|---|---|
| `/account/orders` | WIRED | Order list is live; per-order detail remains open in Track 6. |
| `/account/samples` | WIRED | Sample history is connected to the member API. |
| `/design/*` | DEV ONLY | Design harnesses (tabs, palette preview, article editor, system); registered only in development. |
| `/admin/network?tab=adoptions` | WIRED | Platform-tier adoption queue lives inside the Network hub (`AdoptionQueue` rendered embedded by `NetworkLanding` when `isPlatform`). Reads `GET /api/network/adoption-queue`; decisions go to `POST /api/network/profiles/:id/adopt`. |

---

## Authorization status

The April 31-gap bundle audit is closed; server-side enforcement and auth-boundary tests shipped. Current residual work is narrower: cross-account tenancy-isolation coverage and a few inconsistent route-specific bundle assignments. Track 8 and the maintained route/auth inventory are authoritative.

---

**Source files:** `src/App.tsx` (public/member routes), `src/admin/AdminApp.tsx` (admin routing), `worker/src/index.ts` (API routing), `plan/product-architecture-route-auth-inventory.md` (maintained auth inventory), and `tracks/08-platform-hardening.md` (open hardening work).
