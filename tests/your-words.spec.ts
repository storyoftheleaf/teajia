import type { WordPiece } from '../src/lib/yourWords';
import { expect, test } from './fixtures';

test('reading and marking need no AI and a quote opens the exact older tasting', async ({ page }) => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'HS256' })}.${encode({
    sub: 'tester', email: 'tester@example.test', role: 'owner', active_account_id: 'test-shop',
    memberships: [{ account_id: 'test-shop', role: 'owner' }], exp: Math.floor(Date.now() / 1000) + 3600,
  })}.sig`;
  await page.addInitScript(jwt => {
    localStorage.setItem('teajia_token', jwt);
    localStorage.setItem('teajia-storage', JSON.stringify({ version: 2, state: {
      activeAccountId: 'test-shop', activeUserId: 'tester',
      memberships: [{ account_id: 'test-shop', account_name: 'Test shop', role: 'owner' }],
    } }));
  }, token);
  const olderId = 'tasting:older:1';
  const quote = 'soft  wood finish';
  const pieces: WordPiece[] = [
    { id: 'tasting:newer:1', at: '2026-12-23T08:00:00Z', how: 'tasting', text: quote, onPage: false, noteId: null, usedAt: null, practical: null, marks: [] },
    { id: olderId, at: '2026-12-22T08:00:00Z', how: 'tasting', text: quote, onPage: false, noteId: null, usedAt: null, practical: null, marks: [] },
    { id: 'note:stock', at: null, how: 'typed', text: 'Count samples', onPage: false, noteId: 'stock', usedAt: null, practical: null, marks: [] },
    { id: 'note:taste', at: null, how: 'typed', text: 'Steeped again', onPage: false, noteId: 'taste', usedAt: null, practical: null, marks: [] },
  ];
  const aiCalls: { path: string; body: unknown }[] = [];
  await page.route('**/api/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'tester', email: 'tester@example.test', role: 'owner' } });
    if (path === '/api/auth/refresh') return route.fulfill({ json: { token } });
    if (path === '/api/your-words') return route.fulfill({ json: {
      teas: [{ id: 'shou', productId: 'shou', sampleId: null, name: 'Test Shou', image: null, pieces }],
    } });
    if (path === '/api/your-words/practical') {
      const { note_id, practical } = req.postDataJSON();
      pieces.find(piece => piece.noteId === note_id)!.practical = practical;
      return route.fulfill({ json: { ok: true } });
    }
    if (path === '/api/your-words/ask' || path === '/api/your-words/sort') aiCalls.push({ path, body: req.postDataJSON() });
    if (path === '/api/your-words/sort') return route.fulfill({ json: { sorted: ['taste'], practical: [] } });
    if (path === '/api/your-words/ask') return route.fulfill({ json: {
      say: 'From the older tasting.',
      lines: [{ tea: 'shou', name: 'Test Shou', at: '2026-12-22T08:00:00Z', pieceId: olderId, quote }],
    } });
    return route.fulfill({ json: [] });
  });

  await page.goto('/admin/stock/words');
  await page.getByRole('button', { name: 'Test Shou' }).click();
  await page.locator('[id="words-note:stock"]').getByRole('button', { name: 'Practical', exact: true }).click();
  await expect(page.locator('[id="words-note:stock"]')).toHaveCount(0);
  await expect.poll(() => pieces.find(piece => piece.noteId === 'stock')?.practical).toBe(true);
  expect(aiCalls).toEqual([]);
  await page.getByRole('button', { name: 'Sort notes with AI' }).click();
  await expect.poll(() => aiCalls).toEqual([{ path: '/api/your-words/sort', body: { note_ids: ['taste'] } }]);

  const askBar = page.getByRole('button', { name: 'Ask your words', exact: true });
  if (await askBar.isVisible()) await askBar.click();
  await page.getByRole('button', { name: 'Find the best lines' }).click();
  await page.getByRole('button', { name: /soft wood finish/ }).click();
  await expect(page.locator('[id="words-tasting:older:1"]')).toBeFocused();
  expect(aiCalls[1]).toEqual({ path: '/api/your-words/ask', body: { kind: 'best', tea: 'shou' } });
  await page.screenshot({ path: test.info().outputPath('exact-quote-source.png') });
});
