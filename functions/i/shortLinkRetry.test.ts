import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from './[code]';

const PATH = '/people/adrian/pay?t=abc';
const open = () => onRequestGet({
  request: new Request('https://www.teajia.com/i/TJB-00001-abcdefabcdef'),
  env: { WORKER_ORIGIN: 'https://worker.test' },
  params: { code: 'TJB-00001-abcdefabcdef' },
  next: async () => new Response('not found page', { status: 200 }),
} as never) as Promise<Response>;

afterEach(() => vi.unstubAllGlobals());

describe('the short invoice link', () => {
  it('asks again when the first lookup falls over, by fault or by dropped connection', async () => {
    for (const first of [async () => new Response('', { status: 503 }), async () => { throw new TypeError('reset'); }]) {
      const lookup = vi.fn().mockImplementationOnce(first).mockImplementation(async () => Response.json({ path: PATH }));
      vi.stubGlobal('fetch', lookup);
      const answer = await open();
      expect(answer.status).toBe(302);
      expect(answer.headers.get('Location')).toBe(`https://www.teajia.com${PATH}`);
      expect(lookup).toHaveBeenCalledTimes(2);
    }
  });
  it('asks once about a link that is not there', async () => {
    const lookup = vi.fn(async () => Response.json({ error: 'Link not found' }, { status: 404 }));
    vi.stubGlobal('fetch', lookup);
    expect(await (await open()).text()).toBe('not found page');
    expect(lookup).toHaveBeenCalledTimes(1);
  });
});
