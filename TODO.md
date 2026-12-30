# Teajia intake

Capture a new observation here with the affected tea, person or step and the evidence available. Move an accepted change to its journey in [Consolidated Direction](docs/CONSOLIDATED_DIRECTION.md). Record a completed real-world check in [Launch Validation](docs/LAUNCH_VALIDATION.md). Keep each item in one place.

## Awaiting facts

- [ ] Move the browser tests that open Curate's parts at `/admin/curate-parts` (development only, `src/admin/dev/CurateParts.tsx`) onto the same parts in Stock, then delete what only the closed Curate page drew: `TeaCompass/index.tsx`, `LedgerView`, `LedgerOverviewPanel`, `BrowseView` and their helpers. _(band: agent-runnable)_ _(effort: big)_
- [ ] Remove the thank-you link's unused tab copy in `src/lib/afterSitAccess.ts` (`__teajiaAfterSit`, `heldForTab`, `getAfterSitCredential`): nothing sets it since the link moved into history; keep `askToKeepSit`. _(band: agent-runnable)_ _(effort: quick)_
- [ ] Delete `CardGridItem`, `ShopGridLayout` and `PageHeaderActions` in `src/components/shared`, which nothing uses since the teaware shelf joined the tea list, with their COMPONENTS.md row. _(band: agent-runnable)_ _(effort: quick)_
- [ ] Research the name words the Wisdom check found on public teas through `/tea-wisdom`: Tuan Cha on the 1960 Liu Bao (no source defines it on a Liu Bao; asked Adrian 2026-12-03), Guogai, Xiao Yuan, Bamboo Leaf, Large Basket, Ginseng, Dragon, and Muyun on the Da Hong Pao (no source found; likely the maker's name). Sticky Rice has a draft page and Wulongshan is Adrian's origin mountain (lotNames.ts), 2026-12-03. _(band: agent-runnable)_ _(effort: moderate)_ [The check](docs/agents/TEA-WISDOM-AGENTS.md#step-1-check-what-the-wisdom-base-lacks)
- [ ] Make "Wild" explainable on dark teas (2024 and 2023 Wild An Cha): the wild section lives on the red page and applies only to Red, so the needs check says covered while the composer cannot use it. _(band: agent-runnable)_ _(effort: quick)_
- [ ] Re-read the 2026-12-03 Sticky Rice, Gongjian (An Cha) and Shuixian research in full through the Mac's browser: the cloud read only search summaries (/mnt/project-files/tea-wisdom-type/research/). _(band: agent-runnable)_ _(effort: moderate)_
- [ ] Before offering a photographed lot from the November closeout, confirm its identity from the original evidence (15 candidates, six unmatched and two conflicting matches); pots 12, 19, 30 and 33 need identifying views, including a continuous side-to-base view for 33. _(band: you-required)_ _(effort: moderate)_ [Photo handoff](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/docs/plans/from-mac/todo/teaware-photo-handoff.md)

- [ ] Recount the seven Wuyi lots flagged on 24 November before relying on their figures, and identify the unpriced Meizhan Yancha 2024 and the unnamed Yancha against the original list. _(band: you-required)_ _(effort: quick)_ [Lots and placeholder weights](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/TODO.md#L7)
- [ ] Confirm receiving companies, missing parcel weights and physical collection at the old warehouse against the purchase evidence and consolidator’s reply. _(band: you-required)_ _(effort: moderate)_
- [ ] Compare the purchase export with the Library, Ledger and logistics screens for known amounts, currencies and quantity units, leaving any missing figure blank. _(band: agent-runnable)_ _(effort: moderate)_
- [ ] Review the preview of unstated historical cost currencies supplier by supplier before correcting any rows. _(band: you-required)_ _(effort: moderate)_ [Money rules](docs/claude/money.md)
- [ ] If an edition includes the An Cha couple, confirm how the principal speaker and Dai Haizhong want to be named, how photographs may appear and which contact details each person agreed to share. _(band: you-required)_ _(effort: quick)_ [Interview-specific permissions, exclusions and feedback procedure](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/TODO.md#L27-L30)
- [ ] For a tea selected for an edition, resolve any held Wisdom claim against its source and keep disputed wording private until reviewed. _(band: you-required)_ _(effort: moderate)_ [Held teas and requested corrections](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/TODO.md#L9-L11)
- [ ] Reconcile the Family photograph-storage reading and the requested legal review of “How we use photographs” before expanding that collection. _(band: you-required)_ _(effort: moderate)_ [Original acceptance request](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/TODO.md#L12)

- [ ] Print one sheet of tea tags on the shop printer and scan five tags with an iPhone and an Android phone; then say whether a merged vendor's V number may be handed out again (retire it, keep a record of retired codes so old tags follow their tea, or reprint after a merge). _(band: you-required)_ _(effort: quick)_ [Tea tags system, section 6](/mnt/project-files/ux-upgrade/tea-tags/system.md)
- [ ] Confirm the three placeholder lines for the email box: on joining "Teajia and the hosts I choose may email me about teas and tables.", in settings "Teajia may email me about new teas and tables." and "Hosts who may email me" (the order line is Adrian's). _(band: you-required)_ _(effort: quick)_ [The words](src/lib/emailConsent.ts)

- [ ] Confirm a packed US sale from Bali with Pos Ekspor, including food paperwork, the minimum charge and any fees on arrival, before the first parcel. _(band: you-required)_ _(effort: moderate)_ [Pick up here](todo/plans/shipping-routes.md)
- [ ] Build gatherings with several hosts: the pour invite (card stack, Adrian picked look A 2026-12-13), Your place on Your Table, selling through the pourer's own account. Timing on a gathering is built. _(band: agent-runnable)_ _(effort: large)_ [Plan](todo/plans/pour-invite-and-your-place.md)

## Requests with a trigger

- [ ] When Adrian says to launch, turn on being found on Google and by AI: one switch, a live check, then the site maps handed to Google and Bing. _(band: you-required)_ _(effort: quick)_ [Turning it on](docs/claude/search.md#turning-it-on-when-adrian-says-so)
- [ ] When any email other than an order email is built (Teajia letters or a host writing to guests), it sends only to people `mayEmailAboutTea` allows, for Teajia or for that host. _(band: agent-runnable)_ _(effort: quick)_ [Email answers](worker/src/emailConsent.ts)

- [ ] When tea tags are picked on one device and printed on another, move Tags to print to the account (a new `curate_tag_list` table: account, tea, count; no rows rewritten) in place of the device copy in `src/components/curate/teaTagList.ts`. _(band: agent-runnable)_ _(effort: moderate)_
- [ ] When automatic US postage is proposed, obtain the outbound rate, currency, packed-weight allowance, minimum and covered destinations. _(band: you-required)_ _(effort: quick)_
- [ ] When a real set is ready to offer, confirm each member’s identity, availability, material, capacity and orderability before reopening the Shop's Sets tab (Teaware reopened with the one-row shop bar, 2026-12-04; Sets stays paused in `PAUSED_TABS`, `src/components/Shop.tsx`). _(band: you-required)_ _(effort: moderate)_
- [ ] When Adrian selects a portfolio case or Tea Spaces service for publication, confirm its actual stages, offering, permissions and photographs. _(band: you-required)_ _(effort: moderate)_ [Advise portfolio and photo brief](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/TODO.md#L37-L44)
- [ ] If the tasting-note review flow is used to select a customer quotation, verify how the writer authorizes public wording, attribution and withdrawal before publishing. _(band: you-required)_ _(effort: quick)_
- [ ] At the next change to Atlas source management, assess owner correction and removal, the Obsidian copy and the separate Global Tea Hut refresh against the current importer. _(band: agent-runnable)_ _(effort: moderate)_ [Original source requests](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/TODO.md#L55-L58)
- [ ] Before changing schema defaults, verify which tenant, unit, freight, cost and policy defaults still reach writes and rehearse any table rebuild with existing data. _(band: agent-runnable)_ _(effort: moderate)_ [Historical findings and safeguards](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/TODO.md#L122-L143)

- [ ] Give About this tea a step for a tea's name, maker or story ("The name"): six teas put a trademark, company or name meaning under "The strain", and three ripe teas put piling history under "The place" (final review, 2026-12-16, /mnt/project-files/tea-notes/final-review.md items 8 and Schema risk 5). _(band: agent-runnable)_ _(effort: moderate)_
- [ ] Refuse a public tea description that holds a price, a currency or a cake count (Ya Bao's carried its cost until 2026-12-16), and fail `needs.mjs` when a name carries a year, decade, "Aged" or gushu while the field is empty (Schema risks 7, 10, 13). _(band: agent-runnable)_ _(effort: moderate)_
- [ ] Hide a chip whose study the paragraph already tells in other words (`shou:wet-piling-why` repeats on 17 teas, `liu-bao:making-factory-why` on 7), and use fixed lists for tea type and form in the Tea details sheet (Schema risks 9, 14). _(band: agent-runnable)_ _(effort: moderate)_
- [ ] When a Wisdom claim is corrected after an entry using it is live, flag the entries that used it and put a recomposed draft beside the live one, as articles already do through `article_wisdom_claim_uses`. _(band: agent-runnable)_ _(effort: moderate)_ [How an entry is built](docs/TEA_WISDOM_BASE.md)
- [ ] When a tea is next promoted from Curate with a known grade, add a grade field set at intake and offer composing on promotion, instead of reading the grade from the name. _(band: agent-runnable)_ _(effort: moderate)_
- [ ] Decide how a tea's tasting history counts a day (one record each time you open the tasting and save is recommended). _(band: you-required)_ _(effort: moderate)_
- [ ] When Adrian asks for a Running low group in Curate's Waiting, build it on one rule that also feeds Today's low-stock line, and ask him first. _(band: you-required)_ _(effort: moderate)_

## New observations
- [ ] A few tea entries call a tea young or early (seven An Cha, red and oolong lots from 2022 to 2025, and the 2023 raw pu'er cake a488b5ae): their age counts itself, but re-read the words "young", "early" and "beginning" on each by 2029. _(band: agent-runnable)_ _(effort: quick)_

- [ ] The client quotes in `src/data/adviseTestimonials.ts` and the results in `src/data/adviseProjects.ts` have no known source, and no page shows them. The files stay as they are; a quote returns to a page only with the name of who said it. _(band: you-required)_ _(effort: quick)_

- [ ] `curate_promote_tea` confirm answered "Database unavailable" every time on the live shop while making TJB-00008 (2026-11-29) and passes against the migrations in tests, so the failure is D1-specific; reproduce it on the live connector with one throwaway Curate tea before trusting `make_invoice` on a Curate tea with nothing on its way (it uses the arrival path whenever an arrival is pending). _(band: agent-runnable)_ _(effort: moderate)_

### Feature guide (owner walk-throughs)

<!-- scripts/intake-findings.mjs inserts owner findings immediately beneath this heading. Preserve each finding marker when triaging so a later sync can recognize it. -->

### Every home link, checked live (2026-11-29, phone, signed out)

Each has its own board: [Home page, link by link](https://claude.ai/artifact/NrhRcA15R1gTsGPGiMTmTQ).

- [ ] No tea in the shop grid shows a photograph, and the home featured tea (Bamboo Leaf Old Tea) has no photo, brewing advice or tasting note. _(band: you-required)_ _(effort: moderate)_
- [ ] Every Create link (the door, "Tea house design", "Work with us") lands on `/tea-houses` with three placeholder boxes, and `/advise` is not linked from home; where doors lead is Adrian's to change. _(band: you-required)_ _(effort: quick)_

### Walking an invoice as a newcomer (2026-11-28, sandbox, phone and desktop)

- [x] Show “This invoice wasn’t added to your account.” on a forwarded invoice when the save is refused. Keep the tea saved separately and never name the first keeper. _(band: you-required)_ _(effort: quick)_
- [ ] Google's consent screen for sign-in returns to `teajia-api.lightcodes.workers.dev`; check what name and domain Google shows a newcomer there, and whether the consent screen names Teajia. _(band: you-required)_ _(effort: quick)_
- [ ] A contributor whose page tier is `family` has no pay sheet (`familyPageAllowsPay` allows only none or `master`), so an invoice sent with their name on it opens to "Payment page unavailable". Confirm that is intended before any family member sends an invoice. _(band: you-required)_ _(effort: quick)_

[The complete pre-consolidation intake](https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/TODO.md) retains the earlier requests, named lots, source evidence, design proposals, acceptance notes and dated measurements. Reopen an old observation when it affects a chosen journey and current evidence reproduces it.
- Yellow Label Tie Bing (88774ca9) and 7572 Menghai (5a356849) were rewritten under the schema on 2026-12-16 but stay draft until the yellow-label and 7572 Wisdom claims are approved on the review page; Pasha Village (2205c8f5) keeps its older entry because its wording is pinned in wisdomWordingReview.json. _(band: next)_ _(effort: small)_
