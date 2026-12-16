// Google sign-in inside the iPhone app: the sealed code only becomes a
// session with the app's own secret, and only for two minutes.
import { expect, it } from 'vitest';
import { appSignInDone, appSignInReturn, exchangeAppSignIn, readAppSignIn } from '../src/appSignIn';

const SECRET = 'app-sign-in-secret';
const verifier = 'v'.repeat(43) + 'erifier';
const challengeOf = async (text: string) => {
  let out = '';
  for (const byte of new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))) out += String.fromCharCode(byte);
  return btoa(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const exchange = (code: string, given: string, now?: number) => exchangeAppSignIn(new Request('https://t.test/api/auth/app-exchange', {
  method: 'POST', body: JSON.stringify({ code, verifier: given }),
}), SECRET, now);

it('carries the challenge through the signed state and back', async () => {
  const challenge = await challengeOf(verifier);
  expect(appSignInReturn('short', '/account')).toBeNull();
  expect(readAppSignIn(appSignInReturn(challenge, '/account')!)).toEqual({ challenge, returnPath: '/account' });
  expect(readAppSignIn('/account'), 'a web sign-in is not an app one').toBeNull();
});

it('turns the code into the session only with the right secret, within two minutes', async () => {
  const challenge = await challengeOf(verifier);
  const now = Date.parse('2026-12-16T01:00:00Z');
  const back = await appSignInDone(SECRET, challenge, '/account', 'session-token', now);
  const location = back.headers.get('Location')!;
  expect(location.startsWith('teajia://signed-in?code=')).toBe(true);
  const code = new URL(location).searchParams.get('code')!;
  expect((await exchange(code, 'w'.repeat(50), now)).status, 'a thief without the secret').toBe(400);
  expect((await exchange(code, verifier, now + 3 * 60_000)).status, 'too late').toBe(400);
  const ok = await exchange(code, verifier, now + 30_000);
  expect(await ok.json()).toEqual({ token: 'session-token', return: '/account' });
});
