// "Continue with Google" inside Teajia's iPhone app. Google refuses sign-in in
// an embedded web view, so the app opens Apple's sign-in sheet
// (ASWebAuthenticationSession) on /api/auth/google?app_challenge=..., and the
// callback hands back teajia://signed-in?code=... instead of the web page.
// The code is sealed and only turns into a session with the app's own secret
// (PKCE: the sheet carried sha256 of it), so another app that grabs the
// teajia:// link gets nothing. Adrian, 2026-12-16: "Do it now".

// The code is sealed with its own key: HKDF of JWT_SECRET under an info string used nowhere else.
async function sealKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('teajia/app-sign-in/v1'), info: enc.encode('app-sign-in-code') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}
const toB64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function seal(secret: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealKey(secret), new TextEncoder().encode(plain)));
  return toB64url(Uint8Array.from([...iv, ...ct]));
}
async function unseal(secret: string, code: string): Promise<string> {
  const buf = fromB64url(code);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, await sealKey(secret), buf.slice(12)));
}

export const APP_SCHEME_CALLBACK = 'teajia://signed-in';
const MARK = '/app-sign-in|';
const CODE_LIFE_MS = 2 * 60 * 1000;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

/** The state's return for an app sign-in: the challenge rides along, signed. */
export function appSignInReturn(challenge: string | null, returnPath: string): string | null {
  if (!challenge || !CHALLENGE.test(challenge)) return null;
  return `${MARK}${challenge}|${returnPath}`;
}

/** Undo appSignInReturn on the callback; null for an ordinary web sign-in. */
export function readAppSignIn(stateReturn: string): { challenge: string; returnPath: string } | null {
  if (!stateReturn.startsWith(MARK)) return null;
  const rest = stateReturn.slice(MARK.length);
  const bar = rest.indexOf('|');
  const challenge = rest.slice(0, bar);
  if (bar < 0 || !CHALLENGE.test(challenge)) return null;
  return { challenge, returnPath: rest.slice(bar + 1) || '/' };
}

export function appSignInError(error: string): Response {
  return Response.redirect(`${APP_SCHEME_CALLBACK}?${new URLSearchParams({ error })}`, 302);
}

/** Back to the app with a sealed, two-minute code that holds the session. */
export async function appSignInDone(secret: string, challenge: string, returnPath: string, token: string, now = Date.now()): Promise<Response> {
  const code = await seal(secret, JSON.stringify({ token, challenge, returnPath, exp: now + CODE_LIFE_MS }));
  return Response.redirect(`${APP_SCHEME_CALLBACK}?${new URLSearchParams({ code })}`, 302);
}

const base64url = (bytes: ArrayBuffer) => {
  let text = '';
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** POST /api/auth/app-exchange {code, verifier}: the app's secret turns the code into the session. */
export async function exchangeAppSignIn(request: Request, secret: string, now = Date.now()): Promise<Response> {
  const body = await request.json().catch(() => null) as { code?: unknown; verifier?: unknown } | null;
  const code = typeof body?.code === 'string' ? body.code : '';
  const verifier = typeof body?.verifier === 'string' ? body.verifier : '';
  const refuse = () => Response.json({ error: 'Sign-in expired. Try again.' }, { status: 400 });
  if (!code || verifier.length < 43 || verifier.length > 128) return refuse();
  let sealed: { token?: string; challenge?: string; returnPath?: string; exp?: number };
  try { sealed = JSON.parse(await unseal(secret, code)); } catch { return refuse(); }
  if (!sealed.token || !sealed.challenge || typeof sealed.exp !== 'number' || now > sealed.exp) return refuse();
  const hashed = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  if (hashed !== sealed.challenge) return refuse();
  const response = Response.json({ token: sealed.token, return: typeof sealed.returnPath === 'string' && sealed.returnPath.startsWith('/') && !sealed.returnPath.startsWith('//') ? sealed.returnPath : '/' });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
