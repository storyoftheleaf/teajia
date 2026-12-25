// Tags are words over the customer list (Adrian, 2026-12-25). Edit tags opens
// over the list, reaches both places a tag is kept, and its own dialogs answer.
import { test, expect } from './fixtures';
import { injectAuth, mockInventoryApi } from './helpers/inventoryMocks';

test('tag words narrow the list, and Edit tags deletes one from inside its own sheet', async ({ page }) => {
  await injectAuth(page);
  await mockInventoryApi(page);
  let people = [
    { id: 'c-1', name: 'Lin Example', tags: ['retail'], contact_tags: ['loves puer'] },
    { id: 'c-2', name: 'Sol Example', tags: ['retail'], contact_tags: [] as string[] },
  ];
  await page.route('**/api/customers', route => route.fulfill({ json: people }));
  await page.route('**/api/customer-tags/**', route => {
    expect(route.request().postDataJSON()).toEqual({ rename_to: '' });
    people = people.map(person => ({ ...person, contact_tags: [] }));
    return route.fulfill({ json: { success: true } });
  });
  await page.route('**/api/customer-tags?on=everyone', route => route.fulfill({ json: [
    { tag: 'retail', count: 2 },
    // One of the two is archived, so only this sheet knows of them.
    ...(people[0].contact_tags.length ? [{ tag: 'loves puer', count: 2 }] : []),
  ] }));
  const named = (name: string) => page.getByRole('main').getByText(name).filter({ visible: true });

  await page.goto('/admin/people');
  await expect(named('Sol Example')).toBeVisible();
  await page.getByRole('button', { name: /^loves puer/i }).click();
  await expect(named('Lin Example')).toBeVisible();
  await expect(named('Sol Example')).toHaveCount(0);

  await page.getByRole('button', { name: 'Edit tags' }).click();
  await expect(page).toHaveURL(/tags=edit/);
  const sheet = page.getByRole('dialog', { name: 'Edit tags' });
  await sheet.getByRole('button', { name: 'Delete loves puer' }).click();
  await expect(page.getByText('off 2 people')).toBeVisible();
  await page.getByRole('dialog', { name: 'Delete tag?' }).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(sheet.getByText('loves puer')).toHaveCount(0);

  // The word that was narrowing the list is gone, so everyone is back.
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(named('Sol Example')).toBeVisible();
});
