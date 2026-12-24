import { expect, test } from './fixtures';

test('contact offers one on-page note and carries the subject through each way to write', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  const writes: string[] = [];
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'POST' && path.includes('inquir')) writes.push(path);
    return route.fulfill({ json: path.startsWith('/api/s/') ? { whatsapp_number: '15550100123' } : [] });
  });
  await page.goto('/contact?about=tea+classes');
  await expect(page.getByTestId('contact-about')).toHaveText('About tea classes');
  const ways = page.getByRole('navigation', { name: 'Ways to reach Teajia' });
  await expect(ways.getByRole('link', { name: 'Email' })).toHaveAttribute('href', /Tea%20classes/);
  await expect(ways.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /tea(%20|\+)classes/);
  const button = page.getByRole('button', { name: 'Write a note here' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Your note' })).toHaveValue(/^About tea classes/);
  await page.getByRole('button', { name: isMobile ? 'Back' : 'Close', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Your note' })).toHaveCount(0);
  await expect(button).toBeVisible();
  expect(writes).toEqual([]);
});
