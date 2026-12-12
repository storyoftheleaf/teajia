# What Teajia is building next

This page owns the sequence of work: the goal, who it serves now, and every build still left, as one tree. The [Pillar](PILLAR.md) describes the product. Dated real-world results go in [Launch Validation](LAUNCH_VALIDATION.md). New observations go in [intake](../TODO.md) and come here only when they serve a branch below.

## The goal

Adrian, 2026-12-12: "The goal is to bring presence to the tea table and take care of all the other things before and after, so that when you're there, you can fully be there." Before the table, reading and learning let a person arrive prepared, with fewer questions to ask. After it, the site keeps what was poured, said and seen. Education brings people in and inspires them. Space curation helps people create a place of their own so they can start sharing tea. "The role is just to help people become more present in the creation of spaces and places and experiences, and fully support every step of the way. To remove the resistances or challenges effortlessly."

Every build is judged by one question: what does this bring into a person's life, and does it make the next step easier for them?

## Who it serves now

Not a global launch yet (Adrian, 2026-12-12). In this order:

1. **People buying tea** from Adrian's invoices.
2. **Adrian himself**, bringing in, translating, organising and counting the teas he carries.
3. **Guests at Adrian's own sits**, which start now.
4. **Tea people and collaborators** he wants on board: hosts, tea masters, writers and the people interviewed. The vision and how to take part must be clear to them.
5. **People who want a tea space** in their life or business, who should find the offer and get excited. Someone who came to buy tea is never led there, but it is obvious Teajia does it.

## How to read the tree

Each branch has a **finish line** a person can see happen. Under it are the **builds** it still needs, each one line, with the file most likely involved. A branch is structure: it is built so Adrian can fill it. Content (photographs, articles, space words) follows the separate fill plan below and never holds a build back or counts against it. A build is done when code and tests land; a finish line is done when a real person has walked it, recorded in Launch Validation.

Problems found by the automated walk of 2026-12-12 (sandbox, phone size; findings in the project files, `vision-review/walks/FINDINGS.md`) are marked *(walk)*.

## 1. The buyer's path, from invoice to reorder

Done once: Max's invoice TJB-00008, paid, delivered, opening as his receipt (2026-12-05, [evidence](LAUNCH_VALIDATION.md#flagship-journeys)). Adrian now sends invoices through the site.

**Finish line:** a new buyer opens an invoice on their phone, reads each tea, keeps what they like, pays, receives it, and later finds the same tea again and reorders without asking how.

- A seller's pay link opens once their payment details are saved, or says plainly what is missing; `set_my_payment_details` and `get_invoice` must agree. *(walk)* `worker/src/paymentDetails.ts`, the invoice pay resolver in `worker/src/index.ts`.
- "Keep your teas" keeps every tea on the invoice, including teas from outside counted stock, or says why one cannot be kept. *(walk)* pay-access keep route.
- One name for keeping a tea across invoice, after page and Your Table (kept, favourites, collection and Tea Chest are used today); Tea Chest shows a buyer no shop-owner words. Adrian names the word. *(walk)* `CellarPage`, `AccountPage`.
- The order page offers a way to ask the seller instead of "Contact details are unavailable". *(walk)* `OrderDetailPage`.
- Reorder from a receipt or a kept tea is one message to the seller.

## 2. Adrian's own tea work

**Finish line:** a new tea goes from Curate to the shop, translated, priced, counted and photographed, with no workaround.

- `curate_promote_tea` confirm stops failing with "Database unavailable" on the live shop (reproduce with one throwaway tea).
- A way for Adrian or an agent to put a shop photo on a tea without the admin upload (today agents commit files under `public/photos/shop-teas/`).

## 3. Adrian's own sits, booked by talking

Adrian is ready to run his own sits now. He books them by talking to an assistant, which makes the sit and hands back the link to post (Adrian, 2026-12-12).

**Finish line:** Adrian says the day, time, space and teas; an assistant makes the sit and gives him the link; guests from WhatsApp take a seat, sit with nothing asked of them, then open the after page on their own phones, keep a tea, add a photo or a word, and find the sit again later.

- `host_table` works for Adrian's own account through the Teajia connector and returns the invitation link; today it refuses the approved owner with no reason. *(walk)* `worker/src/mcpTools/fewHosts.ts`.
- A guest who took a seat without an account can keep the sit, add a photo and leave a word: the seat's name and number make the account in one email code, and sign-in returns to the same after page. *(walk)* `AfterSitPage.tsx`, `PrivateKeptSetup.tsx`, sign-in return path.
- Every sign-in door a guest meets opens on the email code, never the password form, and never shows a blank name. *(walk)* `SignInPage`, `EventLanding`.
- One after page for every kind of sit, replacing the six guest pages a sit can produce today (`/m`, `/after-sit`, `/sit`, `/session`, `/t`, recap).
- Your sits reachable from Tea table, with readable dates.
- The host's thank-you is sent from the table's own page, not copied by hand, and the recap stays in Your Table. *(walk)* `HostTableAfter.tsx`.
- Guest pass times shown in the space's time, tea rows open the shop page, "I can't come" hidden once the sit has begun, the keep sign-in's email box not pre-ticked outside the consent rule. *(walk)*
- Before a weighed pour, repeat and interrupt a 5 g pour and its reversal on a 100 g holding; until then record the sit unweighted.

## 4. Before the table: arriving prepared

**Finish line:** a guest opens the invitation and, before coming, can read one piece the host chose and look up each tea that will be poured, so they arrive with fewer questions.

- The invitation pass carries a short "Before you come": the reading the host chose (`set_session_reading`) and each tea's Wisdom page. Nothing is sent or asked during the sit.
- The host can choose the reading while booking by voice (one more field on `host_table`).

## 5. Tea table opens on what has happened

**Finish line:** a visitor tapping Tea table sees real tables that happened, and beside them, plainly, how to sit at one and how to host one.

- When few pieces exist, the page leads with the spaces and the two doors (sit at a table, host one), never an empty list.
- A guest's after page offers sharing a tasting or photo to the Tea table by their own choice (checked end to end with a real guest).

## 6. The vision is clear to tea people and collaborators

**Finish line:** a tea master or a writer Adrian sends the site to can say in their own words what Teajia is and how they would take part, after two minutes and without his help.

- One page, reached from Home and Offerings, that says why Teajia exists and the ways to take part: sit, host a table, write or be interviewed, bring your tea, make a space.
- Each published edition: a real reader follows a tea and a byline and returns to the same place ([evidence](LAUNCH_VALIDATION.md#flagship-journeys)).

## 7. People who want a tea space find it

**Finish line:** someone who wants a tea space reaches the offer from a space, a story or Offerings and writes to Teajia; a buyer never meets it on the way to a tea.

- Offerings separates "Sit at a table" from "Make a space of your own"; "Make a space of your own" no longer opens Host a table. *(walk)* `/offerings`, `/tea-houses`.
- Each space page can carry its vision: why it was made and what it holds, in the owner's words, and the tables that happened there.
- The offer shows where it belongs (spaces, Offerings, stories about spaces, the footer) and never on a tea page, invoice or the buying path.

## 8. A few hosts, by hand

Starts once Adrian's own sits run (branch 3).

**Finish line:** three people Adrian knows each host a table without his help, one pours his tea, a guest of theirs buys it, and the host sees tea credit arrive.

- Whatever those hosts stumble on, found by walking it with them, nothing guessed in advance.
- First real use of host credit: later-order attribution and retry-safe holds verified first ([rules](MEMBERS_AND_ACCESS_GUIDE.md#host-credit)).
- A named pourer repeats the 5 g pour and reversal from a hosted table (`worker/src/tablePour.ts`).
- Gatherings with several hosts and tables, built from the design of 2026-12-12 ([design doc](https://claude.ai/artifact/7h3qGpQjMmW6RhzHnmfd8M)) when the first shared gathering has a date.
- A host exports their own record, checked with one real host.

## 9. The wider service

Each opens only when a real person is ready.

- **A second shop** (Jesse): account, opening stock, staff receipt permission, storefront visibility, a two-account order. Check agent access, OTP, recovery and restore before claiming them.
- **Wholesale between shops:** a quote agrees from picker to both shops' invoices (100 g at CNY 1.80/g gives CNY 180); unknown freight, explicit free freight, currency and customer postage preserved.
- **A personal seller:** a partial private holding, the seller's own payee, unsold quantity returned, separate invoices.
- **A tasting box:** one box bought once, when there is a price and people who asked. Never a subscription.
- **Licensed study material:** when a piece and its rights are chosen.

## The content fill plan

Content follows Adrian's pace and fills structure that already exists. It never blocks a build.

| What | How it gets filled |
|---|---|
| Shop photographs | Adrian photographs each tea he sells with its T code tag in the frame; each shot is graded to the porcelain look (`todo/photo-grade-porcelain.py`) and placed on that tea. |
| Stories | "Just Leaf and Water" (built at `/read/essay`, waiting to publish), then pieces from recorded interviews: Two Rooms in Bali, The Pot That Remembers, Rock Remembers. |
| Space visions | Adrian talks about each space, the vision it holds and why it was brought together; the words go on its page in his own voice. Enki's photographs and interview join Intaaya's. |
| Tea table | Shared pieces from his own sits. |
| Wisdom | Name words on public teas researched through `/tea-wisdom` ([intake](../TODO.md)). |

## Frozen, stopped and removed

- **Frozen** (left as built, no work until its branch opens): the wholesale room, second shops, personal sellers, licensed study, circles, host assistants, "Does anyone know this tea", the four unwritten lessons, Wisdom beyond teas going public.
- **Stopped:** new host features, new social parts and new Curate redesign rounds that no branch above names. New review walks run only against a branch.
- **Not shown until real:** pages with placeholder words, lessons marked "soon", out-of-stock teaware.
- **Retired 2026-12-12:** the plan files under `todo/plans/` and `todo/ux-upgrade/` whose decisions now live in the Pillar, Members and access, Sections and the other owner documents ([where they went](plans/README.md)).

## When something new comes up

| When | Decision |
|---|---|
| A reachable defect threatens private information, ownership, money or physical stock | Repair it before relying on the operation. Recheck older findings against current code first. |
| A person in a branch above cannot finish | Add the smallest repair to that branch, with its finish line. |
| An idea serves no branch | Put it in [intake](../TODO.md) with the trigger that would make it relevant, or drop it. |
| A route change, map, automatic shipping rate, broader editorial program or historical data repair is proposed | Hold until a real operator, content choice, price or approved preview supplies the missing decision. Navigation changes need Adrian's explicit yes. |
| A proposal duplicates an existing route or rebuilds Curate or Sales in parallel | Retire it. Reopen only a specific demonstrated gap. |
