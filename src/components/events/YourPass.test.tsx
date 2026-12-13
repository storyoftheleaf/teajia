import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { YourPass } from './YourPass';

const pass = (signedIn: boolean) => renderToStaticMarkup(
  <MemoryRouter initialEntries={['/event/the-return']}>
    <YourPass status="requested" name="Aiko" token="seat" inviteUrl="https://teajia.com/event/the-return" title="The return" signedIn={signedIn} />
  </MemoryRouter>,
);

describe('the pass invites a guest without an account to keep the sit', () => {
  it('offers it plainly, before bringing someone, through the emailed code', () => {
    const html = pass(false);
    expect(html).toContain('data-testid="keep-sit-invite"');
    expect(html).toContain('Your email is all it takes, no password.');
    expect(html).toContain('href="/signin?returnTo=%2Fevent%2Fthe-return%3Fkeep%3D1&amp;method=code"');
    expect(html.indexOf('keep-sit-invite')).toBeLessThan(html.indexOf('bring-someone'));
  });

  it('says nothing of it to someone signed in', () => {
    expect(pass(true)).not.toContain('keep-sit-invite');
  });
});
