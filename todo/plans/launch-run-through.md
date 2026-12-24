# The last run-through before launch

The run sheet for one more full walk of the site by strangers, just before launch (Adrian, 2026-12-24). Do not start it until Adrian says to run it. His one-page view is the [plan he reads](https://claude.ai/artifact/E4TTeKGyqmmzTcDiXetn3Y); this file holds what the agents running it need. If the two differ, his page wins and this file is corrected.

It tests the finish lines in [Direction](../../docs/CONSOLIDATED_DIRECTION.md) and writes its real-world results in [Launch Validation](../../docs/LAUNCH_VALIDATION.md). It is not a second launch checklist.

## Before it starts

Check each one and tell Adrian which is missing. Do not start around a missing one.

1. Shipping is decided and a buyer sees its cost before paying. Adrian is researching the routes himself with ChatGPT.
2. The teas he wants at launch are written, priced and photographed. Teas in his private selection do not count.
3. The builds under way on 24 December (bringing buyers back, following up after a table, the host's guide, the tea space offer, the safety check) are live or set aside.
4. Every open repair from ChatGPT's audit is merged: `gh api 'repos/storyoftheleaf/teajia/pulls?state=open'`, branches starting `codex/launch-audit`.
5. The site is frozen: only fixes from this run merge until it ends. Write down the `buildId` from `https://www.teajia.com/version.json`.
6. Search engine and AI crawler visibility stays off until the run has passed.

## Rules for every walk

- **The live site is read only.** No order, seat, account, message or save on it by a walker. Everything that writes happens in the practice shop (below). The real-people round is the only exception, and Adrian does it or approves it.
- **A stranger knows nothing.** A walker gets its card and a link, nothing else: no repo, no docs, no memory, no earlier findings, no list of pages. Whoever writes the card must not name a button or a page the walker should find for itself.
- **Judge from the screen.** A walker works from screenshots and taps, never from the page's code. If it cannot see the way on, that is a finding, not a reason to look in the source.
- **Two tries, then stop.** After two honest tries at the same step the walker writes "I would leave here" and why. It does not work around it.
- **A fresh walker for every repeat.** One that has walked a journey never walks it again.
- **Private things stay private.** Any supplier name, another person's order, name or number, or a table's address shown before a seat is confirmed is a Stop, wherever it turns up.

## Where it runs

| Need | Use |
|---|---|
| Reading, looks, words, real teas and photographs | The live site, signed out |
| Accounts, orders, payment reports, seats, tables | `npm run practice` and `npm run practice:seed` (API 8798, site 7813). It returns emailed codes to the page, which the plain sandbox does not. [Notes](../../worker/sandbox/README.md) |
| Several people at once (host and guests, buyer and seller) | The [review rig](../../tests/review/README.md), a fresh slot for each run, `--set live` |
| Automatic PayPal payment | The PayPal sandbox path (`worker/src/paypalSandbox.ts`), loopback only |

Before the first walk, confirm the practice shop matches the live site: same commit, same switches, a refreshed copy of the teas. A finding that exists only because the practice shop has no photographs or people is not a finding.

Sizes: 390 x 844 and 1440 x 900 for every walker. Repeat the first buyer, the invited guest and the new host at 320 x 568, and in the light theme. Use WebKit for at least one phone pass (ChatGPT's setup on the Mac has it; the cloud container has Chromium only).

## Round 1: every page, by machine

1. Open every public address and every signed-in page on phone and desktop. Fail on a console error, a failed request, a broken picture, sideways scroll, a dead link, or a page that never stops loading.
2. Repeat ChatGPT's checks once on the frozen build, from its record: [launch-2026-12-23.md](../review/launch-2026-12-23.md), section "Repeat the checks".
3. Read every page for leftovers: placeholder words, "Coming soon", test names, old words (a gathering is a "table"; "session" only in Manage), an empty page that leads nowhere, small print.
4. Compare the price of five teas everywhere it shows: shop list, tea page, basket, collection link, invoice, order page, receipt.

Fix what it finds before any stranger walks. Strangers are for what a machine cannot see.

## Round 2: the strangers

Give the walker the **Card** and the **Start**. Keep **Watch** for whoever reads the walk afterwards.

### 1. First buyer
- **Card:** A friend who sells tea sent you this on WhatsApp after you chose two teas together. Sort it out. The next day, find what you bought.
- **Start:** an invoice link with two teas and a cup.
- **Done when:** paid or reported as paid, account made or knowingly skipped, the receipt and one of the teas found again from a cold start.
- **Watch:** total agrees with its parts, shipping included. Tea names are the same on the invoice, the order and the tea page. "I've paid" stays said. The seller's side sees it. A cut-off link explains itself.

### 2. Shopper in the US
- **Card:** You saw a photograph of a tea on Instagram and tapped it. You drink tea most days. If you like it, buy a small amount to try, posted to Portland, Oregon.
- **Start:** a tea page, opened at phone size with Instagram's in-app browser user agent.
- **Done when:** an order is placed and the walker can state the full cost before paying.
- **Watch:** shipping cost appears before payment. Amount and price are understood. Nothing depends on opening another app.

### 3. Shopper in London
- **Card:** A friend sent you a link to a tea they loved. Find out if you can get some, and what it would cost you.
- **Start:** the same tea page, with a UK time zone and language.
- **Done when:** they know whether it can reach them and the cost, or know exactly who to ask and have asked.
- **Watch:** on 24 December the shop offered no pound or euro. Outside the US the way on was a WhatsApp question. Compare with what shipping has become.

### 4. Gift buyer
- **Card:** Your sister loves tea and you know nothing about it. Find her a present, around 60 dollars. You are a little worried about getting it wrong.
- **Start:** the home page.
- **Done when:** one thing chosen, with a reason in their own words.
- **Watch:** which words lose them. Whether anything helps a person who cannot tell teas apart. Whether teaware without a photograph gets in the way.

### 5. Returning buyer
- **Card:** You finished a tea you bought here two months ago and want the same one again. You don't remember its name.
- **Start:** signed out, with an old paid invoice link; a second pass starts from only the site's name.
- **Done when:** the same tea is in a new order, or its seller has been asked in one message.
- **Watch:** sold-out teas, a changed price, a tea no longer public.

### 6. Invited guest
- **Card:** A friend invited you to tea on Sunday. Say yes, and get yourself there. (After the host has closed the table:) They sent you this afterwards.
- **Start:** a table link, then the thank-you link.
- **Done when:** seat asked for and confirmed, the way to the door found, one tea kept, and the table found again a day later.
- **Watch:** time zone and hour. The address only after the yes. The site asks nothing during the sit. Run a second guest who gives the seat back, and a third who arrives when the table is full.

### 7. New host
- **Card:** You make good tea at home and want four friends over next week. Someone said this site makes it easy.
- **Start:** the home page.
- **Done when:** account made, table made, link sent to one friend, that friend's seat answered, and a thank-you sent after.
- **Watch:** pair this with guest 6 so both sides are real. The host's guide being built should carry them without anyone explaining.

### 8. Reader
- **Card:** A friend said this was worth reading. Read it, and follow anything that makes you curious.
- **Start:** the link to Porcelain and Tea.
- **Done when:** read to the end, both people's pages opened, one tea or Wisdom page opened, and returned to the same place in the story.
- **Watch:** what they do at the end of the piece, and whether they want a second one.

### 9. Tea maker or writer
- **Card:** Someone you respect sent you this site and said you might fit. Take two minutes, then tell them what it is and what you would do there.
- **Start:** the home page. Stop them at two minutes.
- **Done when:** their own words describe Teajia rightly, and they name a way to take part.
- **Watch:** if they call it a shop, an events calendar or a franchise, that is a Doubt on the home page, not on them.

### 10. Someone dreaming of a tea space
- **Card:** You have a spare room, and you saw a photograph of a place like the one you want.
- **Start:** a tea space's own page.
- **Done when:** they found that Teajia helps make spaces, saw a real example, and wrote.
- **Watch:** a buyer (walks 1, 2 and 5) must never be led here on the way to a tea.

### 11. The doubter
- **Card:** You nearly bought something here, then wondered if it is real. Decide.
- **Start:** a tea page with one tea in the basket.
- **Done when:** a clear yes or no, with the evidence that settled it.
- **Watch:** who is behind it, how to reach them, what happens if a parcel is lost or a tea disappoints, what is done with their email.

### 12. Someone with weak eyesight
- **Card:** You use large text and move with the keyboard. Buy a tea, then ask for a seat at a table.
- **Start:** the shop, at 200% text, no pointer.
- **Done when:** both are done without a pointer.
- **Watch:** where the focus is, words over photographs, contrast in both themes, names read out for every control.

### The owner's side
One agent plays Adrian on a phone in Manage during walks 1, 2, 3, 5, 6, 7 and 10. It answers whatever arrives: checks a payment, adds tracking, answers a seat, saves who came. A thing a stranger did that never reached him, or that he could not answer in two taps, is a finding against that walk.

## What each walker hands back

1. Finished, finished with doubts, or left; and the last thing they did.
2. The journey, one line a step, with a screenshot of each.
3. In their own words: what this place is, who it is for, what they would tell a friend.
4. Every hesitation: what they expected, what they saw, any word they did not know.
5. Would they really pay, come or write? If not, the one thing that would change it.

## One list of findings, shared with ChatGPT

ChatGPT's audit records workflows that were repaired and how to repeat them, screen by screen, on local made-up records. It held 103 checks on 24 December. It is strong on interrupted connections, small screens, retries, keyboard use and stock forms. It says itself that it cannot prove inbox delivery, outside sign-in, real fulfilment or a mainland connection, and it does not judge whether a newcomer understands or trusts the site.

- Its record stays its own: read `todo/review/launch-2026-12-23.md` (and any later `todo/review/launch-*.md`) on main and on open `codex/launch-audit*` branches. Never edit it from this run.
- This run keeps one list, `todo/review/launch-run-through.md`, made at the start of the run. Take in anything ChatGPT still has open first.

| Column | Holds |
|---|---|
| Where | The page as a person would name it, and its address |
| Who | The walk, or "ChatGPT", or both |
| What happened | One plain sentence a person could check |
| Kind | Stop, Doubt or Small |
| Picture | A path to the screenshot |
| Outcome | Fixed (pull request), Adrian's (the question), or After launch |

- Same place and same trouble is one row, with both names in Who. Found by both goes first.
- Where the two disagree, a new walker tries it. Neither record wins by itself.
- A stranger tripping on something ChatGPT marked repaired reopens it.
- If ChatGPT is asked to test more, give it the table's columns and ask for new rows only.

## Kinds

- **Stop:** they cannot finish; a price or total is wrong; an order, seat or message is lost; something private shows. Launch waits.
- **Doubt:** they finish but hesitate, misread or trust it less. Fixed before launch unless Adrian says leave it.
- **Small:** nobody would turn away. Goes to [intake](../../TODO.md) for after.

Fix plain mistakes without asking, under the repo's usual [ship rules](../../docs/claude/ship-fast.md). Prices, payments, customer messages, looks, names and navigation are Adrian's: bring them as pictures, at most three, at the end.

## Earlier trouble to look at again

Found by the [16 December walks](https://github.com/storyoftheleaf/teajia/pull/1074) and repaired or decided since. Check each one held.

- Invoice total without its shipping; two different days or two names for one order; "I've paid" forgotten on return.
- The same tea at different prices on a collection link and in the shop.
- Guest first names visible to anyone with the link; a finished table's link opening "not found".
- A table's hour shown without its zone; the wrong country offered for a phone number.
- A host unable to finish a table whose guests came without a seat.
- The end of Porcelain and Tea leading to unphotographed teaware; "Ask for a seat" opening a mail app that some phones do not have.
- Never proven then: emailed codes and Google sign-in on the live site, part payment, a discount on an invoice, a refund.

## Round 3: fix, then new strangers

Group the findings by cause, fix, deploy, and send new walkers down every journey that had a Stop or a Doubt, plus the first buyer and invited guest every time. A journey passes when two different strangers in a row finish it on a phone with no Stop. If the same step fails a third time, the design is wrong: take it to Adrian as a picture and do not patch it again.

## Round 4: real people

Only once Round 3 passes. Adrian chooses the people; nothing is sent to anyone without his word.

- One small order, real money, posted to a real address, arrival confirmed.
- A new address receives a sign-in code in Gmail and in one other inbox; another person signs in with Google.
- A consenting guest opens a thank-you, keeps a tea and finds it a day later.
- A friend hosts a table without help.
- A reader follows the story and both bylines on their own phone, from Instagram.
- Links pasted into WhatsApp and Instagram show their card and open.
- If mainland China is part of the launch: pages, sign-in and reading on a mainland network, not through a VPN.

Record each in Launch Validation with the date and what was seen.

## The end

Launch is ready when all twelve journeys pass, no Stop is open on either list, and the real order has arrived. Adrian gets one dark page: what each stranger managed, before and after pictures, what was left for later, and at most three questions. The go is his. After it, search visibility is switched on, the first day's site problems are watched on `/account/fixes`, and this file is retired with a line in Launch Validation.
