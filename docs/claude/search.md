---
title: "Being found on Google and by AI"
kg:
  id: teajia:search-rules
  type: document
  status: active
  audience: private
  relations:
    depends_on: ["teajia:homepage-search-text"]
---

# Being found on Google and by AI

Built and **switched off**. Adrian, 2026-12-24: "I haven't figured out fulfillment and am not ready to launch this yet. However, I'm open to putting all that together as long as it's not switched on." Nothing here goes on without his word.

## The switch

`SEARCH_OPEN` in `src/lib/searchOpen.ts`. Off, the build writes none of these files and the edge answers every crawler as it did before the switch existed (`src/search/searchPages.test.ts`, `functions/searchEdge.test.ts`). To look at the open state on a machine of your own, set `VITE_SEARCH_OPEN=true` for the build and `SEARCH_OPEN=true` for the edge; never set either on the live site.

## What it opens

| Page | Off, today | On |
|---|---|---|
| A tea | Title, line and picture; a price that is wrong for a tea with a fixed price a gram; a gone tea looks like the home page | Its story, facts, each amount with its real total, a crumb back to the Shop; a gone tea is not found |
| A Wisdom entry, About, Contact, a tea space | The home page's title, and an address that points at home | Its own title, line, words and address |
| Shop, Wisdom and its lists | A title | The list of what is in them, linked |
| A live story | A title and line | Its words, and who wrote it |
| Home | Its words | Also the `www` address and Teajia's Instagram |
| Site maps | Pages that have moved, and Wisdom entries with only a name | `www` addresses only: live stories, tea spaces, and Wisdom entries with something written |
| `robots.txt` | Closes all of `/api`, so Google draws a tea page with no tea in it | Opens the public reads a page needs, `PUBLIC_READS` |

Page titles and lines are the ones each page already uses; a test holds the plain pages to their own file. The home page's words are locked (see [Homepage search text](../HOMEPAGE_SEARCH_TEXT.md)).

People's own pages are left out on purpose: whether a person wants to be found by name is theirs to say.

## What is true with the switch off

- The site has never been hidden from Google. `robots.txt` allows it and `/sitemap-products.xml` lists every public tea.
- Cloudflare refuses the crawlers that collect text to train models (GPTBot, ClaudeBot, CCBot and others) and leaves alone the ones that answer a person's question (OAI-SearchBot, ChatGPT-User, Claude-User, Claude-SearchBot, PerplexityBot). The two are separate settings at OpenAI and Anthropic, so being found by an assistant needs no change there and training stays refused. Checked against the live site, 2026-12-24.

## Where it lives

- `src/search/searchPages.ts`: the pages whose words are in the code, the site maps, `robots.txt`, `llms.txt`. Run by `scripts/search-open-plugin.mjs` at the end of a build. A new conversation story goes in `CONVERSATIONS`, a new plain page in `PLAIN_PAGES`.
- `functions/searchEdge.ts`: teas, tea spaces, the shop's list and the live part of the site map. A Wisdom entry Adrian has hidden is not found here either. Public fields only: a tea's source and a space's address never reach it.
- `src/lib/productOffers.ts`: the amounts and totals, shared with the tea's own page.

## Turning it on, when Adrian says so

1. Set `SEARCH_OPEN` to `true`, change the "is off" test in `searchPages.test.ts` in the same commit, and ship.
2. On the live site, as Googlebot and as OAI-SearchBot, read a tea, a Wisdom entry, a story, `/about`, a gone tea (404), `/robots.txt` and the three site maps.
3. In Google Search Console and Bing Webmaster Tools, submit `sitemap.xml`, `sitemap-products.xml` and `wisdom/sitemap.xml`, and ask for the home page, the Shop and one tea to be read again.
4. Once shipping is settled, add its cost, countries and returns to the offers in `teaPage`; Google asks for them before it shows a product as something to buy.
5. Rewrite this file as what is on and since when, and close its line in `TODO.md`.
