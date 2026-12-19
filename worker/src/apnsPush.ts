// Apple push for Teajia's iPhone app. One signed token (ES256, the .p8 key
// from Apple) is made at most every 50 minutes and reused, as Apple asks.
// No key set means no push: the email and the dot still carry everything.

export interface ApnsEnv {
  APNS_KEY_P8?: string;
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  APNS_TOPIC?: string;
}

export interface PushDevice { token: string; environment: 'production' | 'sandbox' }
export interface PushNote { title: string; body: string; path: string }
export type PushResult = 'sent' | 'gone' | 'failed';

const TOKEN_LIFE_MS = 50 * 60 * 1000;
let cached: { jwt: string; at: number; kid: string } | null = null;

const base64url = (bytes: ArrayBuffer | Uint8Array) => {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let text = '';
  for (const byte of view) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export function apnsReady(env: ApnsEnv): boolean {
  return Boolean(env.APNS_KEY_P8 && env.APNS_KEY_ID && env.APNS_TEAM_ID && env.APNS_TOPIC);
}

async function signedToken(env: Required<ApnsEnv>, now: number): Promise<string> {
  if (cached && cached.kid === env.APNS_KEY_ID && now - cached.at < TOKEN_LIFE_MS) return cached.jwt;
  const pem = env.APNS_KEY_P8.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), ch => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const encode = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));
  const unsigned = `${encode({ alg: 'ES256', kid: env.APNS_KEY_ID })}.${encode({ iss: env.APNS_TEAM_ID, iat: Math.floor(now / 1000) })}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));
  cached = { jwt: `${unsigned}.${base64url(signature)}`, at: now, kid: env.APNS_KEY_ID };
  return cached.jwt;
}

/** One alert to one phone. 'gone' means Apple no longer knows the phone: forget it. */
export async function sendApns(env: ApnsEnv, device: PushDevice, note: PushNote, now = Date.now()): Promise<PushResult> {
  if (!apnsReady(env)) return 'failed';
  const host = device.environment === 'sandbox' ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
  try {
    const response = await fetch(`https://${host}/3/device/${encodeURIComponent(device.token)}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${await signedToken(env as Required<ApnsEnv>, now)}`,
        'apns-topic': env.APNS_TOPIC!,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ aps: { alert: { title: note.title, body: note.body }, sound: 'default' }, path: note.path }),
    });
    if (response.ok) return 'sent';
    const reason = await response.json().then(value => String((value as { reason?: unknown })?.reason ?? '')).catch(() => '');
    if (response.status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered' || reason === 'DeviceTokenNotForTopic') return 'gone';
    console.error('Apple push refused', response.status, reason);
    return 'failed';
  } catch (error) {
    console.error('Apple push failed', error);
    return 'failed';
  }
}
