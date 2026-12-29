/**
 * Three playbook journeys of people who arrive with no invitation and no invoice:
 *   "buy-from-shop"   finds a tea in the shop and asks for it
 *   "curious-about-tea"  reads, answers a few questions, and finds a first tea
 *   "want-a-tea-space"   sees what Teajia does with a room and starts a conversation
 *
 * Start the practice shop first (see docs/agents/JOURNEY-WALKS.md), then:
 *   REVIEW_SITE=http://localhost:7940 REVIEW_API=http://127.0.0.1:8940 node tests/playbook/visitors.mjs [journey]
 *
 * The rooms are Teajia's own public ones, read from the live site's public list,
 * since the practice shop holds none.
 */
import { seed } from './buy-from-invoice.seed.mjs';
import { SITE, signInAs, sql, startWalk } from './walk.mjs';

const only = process.argv[2];
const TEA = 'Jilong Kan Mother Tree';
const LIVE = 'https://www.teajia.com';
await seed();
// The public pages look for the house shop under its real address.
sql("UPDATE accounts SET slug = 'teajia-bali' WHERE id = 'acc_teajia_bali';");

const seller = async walk => {
  const session = await signInAs('sandbox');
  return walk.person({ ...session, account: 'acc_teajia_bali' });
};

async function buyFromShop() {
  const walk = await startWalk('buy-from-shop');
  const { shoot } = walk;
  const buyer = await walk.person();

  await buyer.goto(`${SITE}/shop`);
  const row = buyer.getByRole('button', { name: `View ${TEA}` });
  await row.waitFor();
  await shoot(buyer, 'find-in-shop', { tea: row, amount: buyer.getByRole('button', { name: `Choose amount for ${TEA}` }), search: buyer.getByRole('button', { name: 'Search teas' }) });

  await row.click();
  const add = buyer.getByRole('button', { name: /^Add to order/ });
  await add.waitFor();
  await shoot(buyer, 'read-the-tea', { name: buyer.getByRole('heading', { name: TEA }), keep: buyer.getByRole('button', { name: 'Collect', exact: true }), add });

  await buyer.getByRole('button', { name: /^Change amount/ }).click();
  await buyer.getByRole('button', { name: /^25g/ }).waitFor();
  await shoot(buyer, 'choose-amount', { amount: buyer.getByRole('button', { name: /^25g/ }), other: buyer.getByRole('button', { name: /^Custom amount/ }), add });
  await buyer.getByRole('button', { name: /^25g/ }).click();
  await buyer.getByRole('button', { name: /^Add to order/ }).click();
  await buyer.getByRole('button', { name: /^Open order/ }).click();

  const order = buyer.getByRole('dialog', { name: 'Your order' });
  const place = order.getByRole('button', { name: 'Place order request' });
  await place.waitFor();
  await order.getByRole('radio', { name: /^US shipping/ }).check();
  await order.getByLabel('Street address and apartment', { exact: true }).fill('12 Example Lane');
  await order.getByLabel('City', { exact: true }).fill('Los Angeles');
  await order.getByLabel('State', { exact: true }).fill('CA');
  await order.getByLabel('ZIP code', { exact: true }).fill('90012');
  await shoot(buyer, 'say-where', { receiving: order.getByText('US shipping', { exact: true }), later: order.getByText(/hold your items for 24 hours/) }, { hold: 1500 });

  await order.getByRole('radio', { name: 'Email', exact: true }).check({ force: true });
  await order.getByLabel('Your name', { exact: true }).fill('Mina Sato');
  await order.getByLabel('Your email address', { exact: true }).fill('mina@sandbox.test');
  await order.getByLabel('Your email address', { exact: true }).scrollIntoViewIfNeeded();
  const button = order.getByRole('button', { name: 'Place order request' });
  await shoot(buyer, 'say-who', { reply: order.getByText('How we reply'), name: order.getByLabel('Your name', { exact: true }), send: button });
  await button.click();
  const receipt = buyer.getByRole('region', { name: 'Order request confirmation' });
  await receipt.waitFor();
  const follow = receipt.getByRole('link', { name: /View order status/ });
  await shoot(buyer, 'request-sent', { follow }, {});
  await buyer.goto(SITE + await follow.getAttribute('href'));
  await buyer.getByText(TEA).first().waitFor();
  await shoot(buyer, 'follow-order', { tea: buyer.getByText(TEA) });

  const shop = await seller(walk);
  await shop.goto(`${SITE}/account`);
  await shop.getByText('Mina Sato').first().waitFor();
  await shoot(shop, 'seller-order-asked', { who: shop.getByText('Mina Sato') }, { scrollTo: shop.getByText('Mina Sato') });
  await walk.finish();
}

async function curiousAboutTea() {
  const walk = await startWalk('curious-about-tea');
  const { shoot } = walk;
  const reader = await walk.person();

  await reader.goto(`${SITE}/read`);
  const story = reader.locator('main a[href="/read/porcelain-and-tea"]').last();
  await story.waitFor();
  await shoot(reader, 'open-read', { shelves: reader.getByRole('navigation').filter({ hasText: /lessons/i }).first(), story });

  await story.click();
  await reader.getByRole('link', { name: 'Yan Jinwen' }).first().waitFor();
  await shoot(reader, 'start-story', { person: reader.getByRole('link', { name: 'Yan Jinwen' }) }, { hold: 2000 });

  const word = reader.getByRole('button', { name: 'gaiwan' }).first();
  await word.scrollIntoViewIfNeeded();
  await word.click();
  const card = reader.getByText('guy-wahn');
  await card.waitFor();
  await shoot(reader, 'tap-a-word', { word, says: card });
  await reader.getByRole('button', { name: 'Close' }).last().click();

  const ware = reader.getByRole('link', { name: 'Old tea ware in the shop' });
  const next = reader.locator('a[href="/read/lessons"]').filter({ hasText: 'The practice' });
  await ware.scrollIntoViewIfNeeded();
  await reader.waitForTimeout(800);
  await shoot(reader, 'story-ends', { ware, person: reader.getByRole('link', { name: 'Yan Jinwen' }).last() }, { scrollTo: ware });
  await next.click();

  const tool = reader.locator('a[href="/discover"]').filter({ hasText: 'brew tonight' }).first();
  await tool.waitFor();
  await shoot(reader, 'open-lessons', { tool });
  await tool.click();
  await reader.getByRole('button', { name: 'Begin' }).click();
  const answer = reader.getByRole('button', { name: /coffee person/ });
  await answer.waitFor();
  await shoot(reader, 'answer-questions', { answer });
  await answer.click();
  for (const words of [/lidded cup/, /Sweet, roasted/, /One-on-one/, /Flavor & craft/]) {
    await reader.getByRole('button', { name: words }).click();
    await reader.waitForTimeout(700);
  }
  await reader.getByRole('button', { name: 'See my profile' }).click();
  const begin = reader.getByText('Where to begin', { exact: true });
  await begin.waitFor();
  const learn = reader.getByRole('link', { name: /What oolong is/ });
  const toShop = reader.locator('a[href^="/shop"]').filter({ hasText: /oolong/i }).first();
  await shoot(reader, 'where-to-begin', { learn, shop: toShop }, { scrollTo: begin });
  await toShop.click();
  await reader.getByRole('button', { name: `View ${TEA}` }).click();
  const place = reader.getByRole('link', { name: 'Phoenix Mountain', exact: true }).first();
  await place.waitFor();
  await shoot(reader, 'meet-a-tea', { place }, { scrollTo: place });
  await walk.finish();
}

async function wantATeaSpace() {
  const walk = await startWalk('want-a-tea-space');
  const { shoot } = walk;
  const guest = await walk.person();
  await guest.route(url => url.pathname.startsWith('/api/tea-spaces'), async route => {
    const { pathname } = new URL(route.request().url());
    const answer = await fetch(LIVE + pathname);
    await route.fulfill({ status: answer.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: await answer.text() });
  });

  await guest.goto(`${SITE}/offerings`);
  const way = guest.getByText('Your tea space', { exact: true }).first();
  await way.waitFor();
  await guest.waitForTimeout(1500);
  await shoot(guest, 'open-offerings', { way }, { scrollTo: way });

  await guest.goto(`${SITE}/offerings?way=open-a-space`);
  const talk = guest.locator('a[href="/advise"]').first();
  await talk.waitFor();
  await shoot(guest, 'choose-help', { talk }, { scrollTo: guest.getByRole('heading', { name: 'Your tea space' }) });

  await guest.goto(`${SITE}/advise`);
  const steps = guest.getByRole('heading', { name: 'How a space comes together' });
  await steps.waitFor();
  await shoot(guest, 'see-the-steps', { steps, first: guest.getByRole('heading', { name: 'We meet.' }) }, { scrollTo: steps });

  const see = guest.locator('a[href^="/tea-houses/space/"]').last();
  await see.scrollIntoViewIfNeeded();
  await shoot(guest, 'see-a-real-one', { see }, { scrollTo: guest.getByText('Set up by Teajia', { exact: false }).first() });
  await see.click();
  const had = guest.getByText('What they had');
  await had.waitFor();
  await shoot(guest, 'read-its-story', { had }, { scrollTo: had });
  const start = guest.getByRole('link', { name: 'Start a conversation' });
  await start.scrollIntoViewIfNeeded();
  await start.click();

  await guest.getByRole('button', { name: 'Start a conversation' }).first().click();
  const planning = guest.getByRole('button', { name: 'Planning a new space' });
  await planning.click();
  await guest.getByRole('button', { name: 'Quiet and meditative' }).click();
  await planning.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await shoot(guest, 'say-what-you-hope', { stage: planning });
  await guest.getByLabel('Your name').fill('Iris Vale');
  await guest.getByLabel('your@email.com').fill('iris@sandbox.test');
  const send = guest.getByRole('button', { name: 'Send', exact: true });
  await send.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await shoot(guest, 'leave-your-name', { name: guest.getByLabel('Your name'), send });
  await send.click();
  const thanks = guest.getByText(/Thank you\. I'll be in touch soon/);
  await thanks.waitFor();
  await shoot(guest, 'conversation-started', { thanks }, { hold: 300 });

  const shop = await seller(walk);
  await shop.goto(`${SITE}/account`);
  await shop.getByText('Iris Vale').first().waitFor();
  await shoot(shop, 'seller-space-asked', { who: shop.getByText('Iris Vale'), done: shop.getByRole('button', { name: /^Answered/ }) }, { scrollTo: shop.getByText('Iris Vale') });
  await walk.finish();
}

const journeys = { 'buy-from-shop': buyFromShop, 'curious-about-tea': curiousAboutTea, 'want-a-tea-space': wantATeaSpace };
try {
  for (const [name, walk] of Object.entries(journeys)) if (!only || only === name) await walk();
} finally {
  sql("UPDATE accounts SET slug = 'bali' WHERE id = 'acc_teajia_bali';");
}
process.exit();
