import { describe, expect, it } from 'vitest';
import { withVisitorAddress, PROXY_KEY_HEADER, VISITOR_ADDRESS_HEADER } from '../src/visitorAddress';

const KEY = 'k'.repeat(40);
const SHARED = '2a06:98c0:3600::103';

function viaProxy(headers: Record<string, string>) {
  return new Request('https://api.example/api/auth/login', { method: 'POST', body: '{"a":1}', headers: { 'CF-Connecting-IP': SHARED, ...headers } });
}

describe('each visitor keeps their own address through the site', () => {
  it('takes the visitor address the proxy vouches for', async () => {
    const r = withVisitorAddress(viaProxy({ [VISITOR_ADDRESS_HEADER]: '187.15.101.60', [PROXY_KEY_HEADER]: KEY }), KEY);
    expect(r.headers.get('CF-Connecting-IP')).toBe('187.15.101.60');
    expect(r.headers.get(PROXY_KEY_HEADER)).toBeNull();
    expect(await r.text()).toBe('{"a":1}');
  });

  it('ignores an address offered with the wrong secret, or with none set', () => {
    for (const [given, configured] of [['wrong'.padEnd(40, 'x'), KEY], [KEY, undefined], [KEY, 'short']] as const) {
      const r = withVisitorAddress(viaProxy({ [VISITOR_ADDRESS_HEADER]: '1.2.3.4', [PROXY_KEY_HEADER]: given }), configured);
      expect(r.headers.get('CF-Connecting-IP')).toBe(SHARED);
      expect(r.headers.get(VISITOR_ADDRESS_HEADER)).toBeNull();
    }
  });

  it('refuses something that is not an address', () => {
    const r = withVisitorAddress(viaProxy({ [VISITOR_ADDRESS_HEADER]: 'evil, 1.2.3.4', [PROXY_KEY_HEADER]: KEY }), KEY);
    expect(r.headers.get('CF-Connecting-IP')).toBe(SHARED);
  });

  it('leaves a plain request untouched', () => {
    const plain = viaProxy({});
    expect(withVisitorAddress(plain, KEY)).toBe(plain);
  });
});
