/**
 * Playbook journey "buy-from-invoice": a buyer is sent an invoice link, reads
 * the teas, pays, keeps the order and later asks for the same again, while the
 * seller answers from Your Table. Walked by two people on two phones.
 *
 * Start the practice shop first, then walk:
 *   DEV_RETURN_VERIFY_CODES=true node --experimental-sqlite --experimental-strip-types scripts/review-rig.mjs --set all --slot 4
 *   REVIEW_SITE=http://localhost:7940 REVIEW_API=http://127.0.0.1:8940 node tests/playbook/buy-from-invoice.mjs
 */
import { BUYER, INVOICE_PATH, NUMBER, seed } from './buy-from-invoice.seed.mjs';
import { SITE, signInAs, startWalk } from './walk.mjs';

await seed();
const { person, shoot, finish } = await startWalk('buy-from-invoice');
const buyer = await person();
const invoice = SITE + INVOICE_PATH;

// 1. The link opens on the teas and the total. No account.
await buyer.goto(invoice);
await buyer.getByTestId('pay-sheet').waitFor();
await buyer.getByText('Jilong Kan Mother Tree').first().waitFor();
await shoot(buyer, 'open-invoice', {
  invoice: buyer.getByTestId('pay-sheet-invoice'),
  tea: buyer.getByText('Jilong Kan Mother Tree'),
  total: buyer.getByTestId('pay-invoice-total'),
});

// 2. A tea opens on the shop's own page, with the way back above it.
await buyer.getByText('Jilong Kan Mother Tree').first().click();
await buyer.getByText(/^yours · 50g/i).first().waitFor();
await shoot(buyer, 'read-tea', {
  back: buyer.getByRole('button', { name: 'Back', exact: true }),
  yours: buyer.getByText(/^yours · 50g/i),
  next: buyer.getByRole('button', { name: 'The tea after' }),
}, { hold: 2500 });
await buyer.getByRole('button', { name: 'Back', exact: true }).first().click();
await buyer.getByTestId('pay-paid').waitFor();

// 3. How to pay, and what to copy into the bank's own app.
await shoot(buyer, 'send-money', {
  amount: buyer.getByRole('button', { name: 'Copy amount' }),
  reference: buyer.getByRole('button', { name: 'Copy reference' }),
  account: buyer.getByRole('button', { name: /copy all/i }),
  paid: buyer.getByTestId('pay-paid-button'),
}, { scrollTo: buyer.getByRole('button', { name: 'Copy amount' }) });

// 4. One tap tells the seller.
await buyer.getByTestId('pay-paid-button').click();
await buyer.getByTestId('pay-paid-sent').waitFor();
await shoot(buyer, 'say-paid', { said: buyer.getByTestId('pay-paid-sent') }, { scrollTo: buyer.getByRole('button', { name: 'Copy amount' }) });

// Behind it: the seller finds it in Your Table and says the money came.
const session = await signInAs('sandbox');
const seller = await person({ ...session, account: 'acc_teajia_bali' });
await seller.goto(`${SITE}/account`);
const act = words => seller.getByRole('button', { name: `${words}: ${BUYER.name}` });
await act('Received').waitFor();
await shoot(seller, 'seller-money-in', { who: seller.getByText(BUYER.name), received: act('Received') });

// 5. Keeping the order: an emailed code, no password.
await buyer.evaluate(() => window.scrollTo(0, 0));
await buyer.getByTestId('pay-log-in-to-save').click();
await buyer.locator('#signin-identifier').fill(BUYER.email);
await shoot(buyer, 'keep-order', {
  teas: buyer.getByText(/Organic Liu Bao/),
  name: buyer.locator('#signin-shown-name'),
  code: buyer.getByRole('button', { name: 'Email me a code' }),
});
const [answer] = await Promise.all([
  buyer.waitForResponse(response => response.url().includes('/api/verify/request')),
  buyer.getByRole('button', { name: 'Email me a code' }).click(),
]);
const { code } = await answer.json();
if (!code) throw new Error('The practice shop did not hand back a code: start it with DEV_RETURN_VERIFY_CODES=true');
await buyer.locator('#signin-code').fill(code);
await buyer.getByRole('button', { name: 'Sign in', exact: true }).click();
await buyer.getByTestId('pay-your-teas').waitFor();
await shoot(buyer, 'order-kept', { yours: buyer.getByTestId('pay-your-teas') });

// Behind it: two taps, because it settles money and takes the teas out of stock.
await act('Received').click();
await seller.getByRole('button', { name: 'Yes, received' }).click();
await act('Mark sent').waitFor();
await shoot(seller, 'seller-parcel', { settled: seller.getByText('$92.00 received'), send: act('Mark sent') });

// 6. The same link is now the receipt.
await buyer.reload();
await buyer.getByTestId('pay-sheet-receipt').waitFor();
await shoot(buyer, 'receipt', { paid: buyer.getByTestId('pay-sheet-receipt'), settled: buyer.getByTestId('pay-invoice-paid') });

// Behind it: the seller posts the parcel and says so. The order then leaves the list.
await act('Mark sent').click();
await seller.getByRole('button', { name: 'Yes, sent' }).waitFor();
await shoot(seller, 'seller-sent', {
  question: seller.getByText(`Is ${NUMBER} on its way to ${BUYER.name}?`),
  yes: seller.getByRole('button', { name: 'Yes, sent' }),
});
await seller.getByRole('button', { name: 'Yes, sent' }).click();
await act('Mark sent').waitFor({ state: 'detached' });

// 7. The link follows the parcel. The buyer says it arrived, and what they found.
await buyer.reload();
await buyer.getByTestId('parcel-arrived').waitFor();
await shoot(buyer, 'parcel-on-its-way', { strip: buyer.getByTestId('parcel-strip'), arrived: buyer.getByTestId('parcel-arrived') });
await buyer.getByTestId('parcel-arrived').click();
await buyer.getByTestId('parcel-arrived').waitFor({ state: 'detached' });
const found = buyer.getByLabel('What did you find in Jilong Kan Mother Tree?');
await found.fill('Orange peel, then honey. It stayed for an hour.');
await shoot(buyer, 'tell-seller', { words: found, tell: buyer.getByRole('button', { name: /^Tell / }) }, { scrollTo: found });
await buyer.getByRole('button', { name: /^Tell / }).click();
await buyer.getByText(/ has this\.$/).waitFor();

// 8. The same order again, written for them. The walk stops before anything is sent.
const again = buyer.getByTestId('parcel-again');
await again.getByRole('button', { name: 'Ask for it again' }).click();
await shoot(buyer, 'order-again', {
  teas: again.locator('ul'),
  message: again.getByTestId('parcel-again-message'),
  send: again.locator('a.btn-primary'),
}, { scrollTo: again });

await finish();
