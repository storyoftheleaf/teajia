---
title: "Journeys walked in a practice shop"
kg:
  id: teajia:journey-walks
  type: document
  status: active
  audience: public
  relations:
    depends_on: ["teajia:pillar", "teajia:payment-notices"]
---

# Journeys walked in a practice shop

A journey is one thing a person comes to do, from arriving to done. Each one here is a script that walks the real screens with made-up people, saves the phone screen at every step and measures where the things to press are. Adrian's living playbook is drawn from these pictures. The words beside them live with the playbook, outside this public repository.

| Journey | What the person wants | Walk | Relies on |
|---|---|---|---|
| `teajia:journey:buy-from-invoice` | Buy the tea they were sent an invoice for, and ask for the same again | [`tests/playbook/buy-from-invoice.mjs`](../../tests/playbook/buy-from-invoice.mjs) | The invoice link (`ProfilePaymentPage`), its parcel page (`InvoiceParcel`), a tea's own page on a link, sign-in by emailed code, Money in and Parcels on Your Table |
| `teajia:journey:host-a-table` | Gather people for tea, from the table's card to the thank-you | [`tests/playbook/host-and-guest.mjs`](../../tests/playbook/host-and-guest.mjs) | Host a table (`TableCardEditor`), the table's own page (`HostedTablePage`, `tableMoments`), the host's WhatsApp to a guest (`seatWhatsApp`) |
| `teajia:journey:sit-at-a-table` | Come to a table and remember it afterwards | the same walk, on the guest's phone | The invitation and pass (`EventLanding`), the thank-you (`TableThanksPage`), sign-in by emailed code, Your tables |
| `teajia:journey:buy-from-shop` | Find a tea in the shop and ask for it, with no invoice | [`tests/playbook/visitors.mjs`](../../tests/playbook/visitors.mjs) | The shop's list and tea page, the order panel (`PublicCart`), the order status page, Replies on Your Table |
| `teajia:journey:curious-about-tea` | Read about tea and find a first one | the same script | Read, Porcelain and Tea, its word cards (`GlossaryTerms`), Lessons, Discover your tea (`recommendations.ts`), a tea's own page |
| `teajia:journey:want-a-tea-space` | Make a room of their own for tea | the same script | Offerings, Open a tea space (`AdviseIndex`), Intaaya's page, `InquiryForm`, Replies on Your Table |

## When you change something a journey passes through

1. Walk the journey again. A step that moved or lost its button stops the script and names it.
2. Look at the new pictures in `test-results/playbook/<journey>/`, and update the playbook's screens and words from them.
3. A step that changed goes back to unchecked for Adrian, since his tick belonged to the earlier version.
4. A new feature no journey passes through is worth saying out loud: a journey is missing, or the feature is.

## Walking one

```bash
node --experimental-sqlite --experimental-strip-types scripts/review-rig.mjs --set all --slot 4
REVIEW_SITE=http://localhost:7940 REVIEW_API=http://127.0.0.1:8940 node tests/playbook/buy-from-invoice.mjs
```

The host's and guest's walk is `node tests/playbook/host-and-guest.mjs` with the same two addresses and `TZ=Asia/Makassar`, the table's own time zone.

The visitors' three walks are `node tests/playbook/visitors.mjs`, or one at a time with the journey's name as its argument, such as `want-a-tea-space`. The script gives the practice shop its public address while it runs and puts the old one back, and reads Teajia's own rooms from the live public list.

Start the first with `DEV_RETURN_VERIFY_CODES=true` in the environment, so the practice shop hands an emailed code back to the walk. Set `REVIEW_CHROMIUM` to a browser already on the machine if Playwright's own is not installed. Use `--set all`: it is the closest to the live site. The two teas are read from the public shop, their prices are invented, and the script refuses any address that is not this machine. The shop accepts six “I've paid” reports in ten minutes, so after six walks close together, wait or start the practice shop again. Names and step ids never change once used, because Adrian's notes hang on them.
