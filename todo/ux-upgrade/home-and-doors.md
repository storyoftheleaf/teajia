# UX upgrade: home page and the four doors

## Where we are

Adrian picked 2 and 3 (2026-11-29). Fable designed their look (search line as the last door row, a quiet full-screen search panel on phones, welcome back as one line). Built into the real home page in PR 709 (the preview was removed from the branch before it became the shipping PR). Adrian then asked for welcome back in two lines, on brand: Fable folded it into the opener's kicker line (PR 717, live 2026-11-29), and Start here hides for a returning buyer (coordinator's call, easy to undo). Still open:
- Upgrade 1 and Discover vs Deepen: Adrian asked how the two differ. Proposed Discover = reading (stories, lessons, Wisdom), Deepen = the people side (tables, sessions, Host a table, shared tastings). Waiting on his word; door changes need his yes.
- Welcome back shows for invoices already tied to the account (linked customer, saved, or the shop's own members by email or phone). Matching any invoice by email alone across shops changes who can see an invoice: asked Adrian, not built.
- Welcome back's seat line was in the preview only: no read gives a person's next seat yet.
- Agent path for "same again": needs a buyer tool to reorder from the last invoice.
- The search group label "Journal (saved on this device)" reads like fine print: Adrian's call.

## The area

- **For:** the first page a person sees; it says what Teajia is and sends each person to the one place they came for.
- **Who:** a buyer back from a WhatsApp invoice, a guest after a table, Adrian on his phone, another seller with a space.
- **Main jobs:** buy a tea again; find a table to come to; understand Teajia and Adrian; reach tea house design; find one tea.
- **Today:** the four doors are Discover `/read`, Source `/shop`, Deepen `tableDoor()` and Create `housesDoor()` (`src/components/navSections.ts`, `src/pages/home/homeDoors.ts`).

## What the testers found (2026-11-29, live site at 390 px)

**Buyer from WhatsApp**
- Buy again fails: they don't know the tea's name, the shop has no visible search box, "Bought" marks need an account and a tapped Save. A buyer who just paid has nothing on file.
- Who Adrian is: about 4,100 px of scrolling to "about"; the headline and doors never name him. /about says "139 teas" while the shop shows 38.
- Their invoice: /account signed out never mentions orders; the site could match the invoice email instead of asking for Save.
- Menu open does not change the address; Back leaves the site.
- Agent: `list_my_orders` shows only saved invoices; no buyer-side reorder tool.

**Guest after a table**
- Deepen lands on an empty Tea Table, "Come to a table" on "No upcoming sessions", no way on but a six-digit code.
- `/events` Upcoming/Past tabs are `useState` (EventsPage.tsx:185), not in the address.
- Recaps reachable only from a host's link or Your Table.
- /start says "Six ways in" and lists seven; none is "I came to a table". Its "Hosts & Professionals" goes to /admin sign-in. Its tiles are buttons, not links.
- Three lists of places: /tea-houses/visit, /spaces, /find-a-table. /spaces' WhatsApp button has no number.
- Agent: no public tool to see sessions, reserve a seat or find a space to visit.

**Adrian and another seller**
- Every Create link (door, "Tea house design" plate, "Work with us") lands on /tea-houses: three "(placeholder)" boxes, no way to the design offer (/advise). Home's footer has no Advise link.
- Only the opener photo edits in place; the featured tea is fixed in Curate/the shop.
- Manage from home: a hidden long press, or two taps through the account panel.
- /host is a 404; the real address is /account/host.
- A seller's store has no door from home and appears in only one of the two space lists.
- Agent: no tool hands out a public page link; `add_my_tea_space` adds a space but nothing puts it on Create.

**From the journey pass (coordinator, 2026-11-29):** a guest's table page shows the recap only once the table is closed; one sit has three after-pages that open teas differently; saving from a collection and from an invoice go to two different sign-ups. These belong to the Tea table and invoice areas.

## The three upgrades

1. **Every door opens onto something real** (quick win, the site decides). A door whose page is empty or still placeholders leads to the next real page in its own section and moves back by itself once that page has something: Deepen goes Tea Table, else sessions (never into Read, so it stays distinct from Discover); Create goes Tea Houses once a house is written, else the design page (/advise). "Work with us" follows Create. Why: every tester's Create tap landed on placeholders; Deepen landed on empty. Agent sentence: none needed, it follows the data. Changes where doors lead, so it needs Adrian's yes (nav rule); the bar words follow the same functions.
2. **Find any tea, story or place by typing, from home** (simpler). A field under the doors opens the site's own search (`GlobalSearch`), open state in the address so Back closes it. Why: a buyer and a guest both had to scroll 38 rows to find the tea they drank. Agent sentence: "find the oolong I had" is `search_tea` today.
3. **Come back to your own teas** (bold). Someone signed in whose email is on an invoice sees, at the top of home, last time's teas with weights and prices, "Same again" (one tap fills the order, the next opens WhatsApp), and their next seat. Matched by email, no Save needed. Why: buy again failed for the buyer, and the only reorder path today is a WhatsApp message the site never sees. Agent sentence: "send me the same as last time" needs a new buyer tool (reorder from my last invoice) and the worker needs invoices matched by email.

Adrian's pick (2026-11-29): yes to 3, "super minimal" (one line: name, last teas, Same again; seat line only when there is one). 1 and 2 undecided. He was unsure how Discover and Deepen differ: proposed Discover = reading (stories, lessons, Wisdom), Deepen = the people side (tables, sessions, Host a table, shared tastings), never pointing into Read.

## The preview

Route `/ux-preview/home?v=now|1|2|3`, files in `src/pages/preview/uxHome/` (fake teas, every `/api/` call stubbed, writes refused). Link and PR: see the thread.

## One board per home link (2026-11-29)

Adrian asked for a whiteboard per link on home: its purpose, ideal contents, how people use it, what is live, what is missing and the missing assets. The overview, [Home page, link by link](https://claude.ai/artifact/NrhRcA15R1gTsGPGiMTmTQ), lists them in page order. Checked live, signed out, on a phone. Photo suggestions name albums and paths in the catalogue on Adrian's Mac (teajia-photos/photo-catalogue); nothing was uploaded.

- [Start here](https://claude.ai/artifact/3y9mgPZGswni8CUeNZ8YMu): Works. Three ways lead to sign-in or to the same pages.
- [Discover](https://claude.ai/artifact/9zNsthxxH2Lp7W8UtntU9L): Works. Lessons is mostly "coming soon".
- [Source](https://claude.ai/artifact/9tk21bPZ5Ptv8qh6UXc4Se): Works. No tea has a photograph in the grid.
- [Deepen](https://claude.ai/artifact/WZuzLDUcVUELQLi14yCzfm): Empty. "Nothing is on the table yet."
- [Create](https://claude.ai/artifact/8iPCh7VRCkLx7obwivbWby): Placeholders. Three "(placeholder)" boxes.
- [Find a tea, a story or a place](https://claude.ai/artifact/ExDzjRSY2xiBacCLbdzeJB): Works. Typing "liu bao" finds five teas.
- [From the magazine](https://claude.ai/artifact/2dxcur6Ej3u9moVLbBsji3): Works. Full story, 25 photographs.
- [On the shelf](https://claude.ai/artifact/2XPdVBFa66zWUtKB2dneET): Works. The tea has no photograph.
- [Ideas for your own space](https://claude.ai/artifact/CFSjfmwxRUzjqW3C9c2XYe): Wrong page for its words. No ideas on it.
- [Come to a table](https://claude.ai/artifact/H3UD3TavgV3S2y5enFMVLf): Empty. "No upcoming sessions."
- [Host a table](https://claude.ai/artifact/PWoTDodTcrV4YLmDzXptcn): Sign-in wall for anyone signed out.
- [Your teas](https://claude.ai/artifact/4WeRzbp5krnAvsWnB11WrC): Works, for a returning buyer only.
- [Strips that wait for content](https://claude.ai/artifact/P7w28jnMaJWKMn3WPfr5Dv): Hidden. Each waits for something real.
- [Join, create an account, sign in](https://claude.ai/artifact/SrH8FRcPrnFBk2ucmHjZyT): Works.
- [People](https://claude.ai/artifact/LqC9eCG6rjvWdeSQMqykRM): Works. Two people.
- [About, Instagram, contact](https://claude.ai/artifact/EScYG2D3CptcJvgtkQHpBL): Works. The tea count is wrong.

Keep a board true when its link or page changes, in the same piece of work.

### The mural and Adrian's list (2026-11-30)

[The home page, as one wall](https://claude.ai/artifact/9HC7U8LC5D8kMW9MDshenv) shows every link as a tile, and "Your list" walks Adrian through the 25 things only he can give (choices, words, photographs, tables, approvals), saving each answer. Its machine copy is [home-links.json](home-links.json): every missing item with its id and who makes it (Claude builds, Claude drafts, Adrian), and every to-do with the items it covers. Project rule (Adrian, 2026-11-30): any work that changes a home link updates that file in the same change, then the link's board, the mural and its to-do; read Adrian's answers in the mural (`ArtifactData` list of `todo`) before building.
