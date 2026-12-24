# AccountPanel code index

> “Your Table” is the role-adaptive personal launchpad: a mobile full sheet and desktop drawer opened from account identity. Role and membership semantics live in [`docs/ARCHITECTURE.md`](../../../docs/ARCHITECTURE.md).

## Main files

- `index.tsx`: authentication, panel navigation, focus/scroll behavior, account context, and view dispatch.
- `ReaderView.tsx`: signed-out entry and public exploration.
- `ledger/LedgerView.tsx`: Your Table as a page. The name with quick starts, then what waits one pile at a time (`ledger/PileDesk.tsx`, rows from `ledger/useYourPiles.tsx`, look A, Adrian 2026-12-24), with Since yesterday, the shelf and Coming up beside it, then Yours. It grows by what the person does: a guest sees only For you, a host Tables, a seller the shop's piles. Pile names are placeholders until Adrian names them.
- `ledger/OpenedRow.tsx`: any row opened, saying what it is and what its buttons do. `ledger/useOrderMoves.ts`: what an order's button writes.
- `ledger/ledgerParts.tsx`: the Ledger's row, block label, door line and tea photographs.
- `LaunchpadView.tsx`: the overlay's tiles (only while the page switch is off), and `buildWaitingLine`, which the Ledger's line under the name reuses.
- `AccountSwitcherChip.tsx`: which table the person is sitting at, and the switch between tables.
- `TastingJournalView.tsx`, `MyCollection.tsx`, `CellarView.tsx`: personal tea surfaces.
- `workflows.ts`: the signed-out explore links (`READER_EXPLORE_LINKS`).
- `InvoicesSection.tsx`: Invoices for a seller: the sum still to come, each waiting invoice with its age and whether the link was opened, a buyer's report confirmed on its row, money received this week. On the page a row opens in place as `?invoice=<id>`; in the overlay it goes to Sales.
- `InvoiceInPlace.tsx`: the opened invoice, loaded on demand: Sales' own `OrderPayLink`, `SendRecordPanel` and `OrderPaymentsPanel`, with Edit invoice and the whole order.
- `invoicesWaiting.ts`: the arithmetic and words behind it (what is waiting, what was received, the sum owed, opened or not).
- `primitives.tsx`: `ListShell` and `daysWord`, the pieces the views still share.
- `types.ts`: panel-local view types.

## Your Table as a page (behind `YOUR_TABLE_PAGE_OPEN`)

- `src/lib/yourTablePage.ts` is the switch (off; `VITE_YOUR_TABLE_PAGE_OPEN` on the site, `YOUR_TABLE_PAGE_OPEN` in the worker). Plan: `https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/your-table.md`, build stages 1 to 3.
- Open, `index.tsx` renders with `asPage` at `/account`, `/account/sessions` and `/account/tea-houses`: the view is the address, the session tabs are `?when=`, the switcher's search is `?q=`, and the journal and Tea Chest tiles go to their own pages instead of the panel's copies. `useYourTablePage.ts` is how the app shell sends the glyph and "open Your Table" there.
- The page renders `LedgerView` instead of the tiles. The sessions view (`/account/sessions`) and the switcher (`/account/tea-houses`) keep their addresses; the switcher opens from "All your tables" in the Ledger's foot.
- Each journal tasting carries one share line (`src/components/tasting/JournalShareLine.tsx`), read in one call from `GET /api/family/tasting-shares`, and opens the one Share step.
- Closed, none of this runs and the overlay below is unchanged.

## Current surface model

- Signed out: `ReaderView`.
- Signed in: `LaunchpadView`, with tiles filtered by role, memberships, and delegated capabilities. The one Manage door reads `tableItems` from `src/components/manageNav.ts`; there is no second list of rooms here.
- Journal, Favorites, and Cellar are distinct records connected by quiet cross-links; do not merge them into one engagement system. Your sits is a fourth, separate record. Each journal tasting carries one plain share line (private, on your page and the Tea Table, or offered to Teajia) that opens the one Share step, with no counts. Your Table is the Ledger (Adrian, 2026-12-02), and one Add line puts things on it in one tap: "make sure it's really easy for people to put what they need on there."
- Account switching must invalidate or re-scope account-owned client state.

## Invariants

- Panel uses `z-panel-modal` (70), above the bars and admin overlays.
- Mobile sheet and desktop drawer must preserve focus trapping, scroll lock, and bottom-navigation clearance.
- Use `TYPOGRAPHY_CLASSES` and the named UI text scale.
- Do not change tab labels, navigation, or routes without explicit confirmation.
- Add or remove links in the live registries and renderers together; unused registries are dead code, not documentation.

Canonical route reference: [`docs/SITE_MAP.md`](../../../docs/SITE_MAP.md). Active account-panel/product work belongs in Tracks 1 or 5, not historical audit files.
