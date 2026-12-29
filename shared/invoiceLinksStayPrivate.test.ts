import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkLink, readLinks } from '../scripts/smoke-invoice-links.mjs';

// A working invoice link opens a customer's invoice, and this repository is
// public. Examples use the made-up codes below; a real one never goes in.
const MADE_UP = /^(0a1b2c3d4e5[f0]|f0e1d2c3b4a5|([0-9a-f])\2{11}|abcdef.{6}|.{6}abcdef)/;

describe('invoice links stay private', () => {
  it('no file holds an invoice link that is not a known example', () => {
    const files = execFileSync('git', ['grep', '-lIE', '[A-Z]{2,4}-[0-9]{5}-[0-9a-f]{12}'], { encoding: 'utf8' }).trim().split('\n');
    const found = files.flatMap(file => [...readFileSync(file, 'utf8').matchAll(/[A-Z]{2,4}-\d{5}-([0-9a-f]{12})/g)]
      .filter(match => !MADE_UP.test(match[1])).map(() => file));
    // Names the file only: the test log is public too.
    expect([...new Set(found)]).toEqual([]);
  });

  it('the daily check never says which invoice, amount or link failed', async () => {
    const [want] = readLinks('TJB-00042-0a1b2c3d4e5f=12.50');
    const invoice = { invoice_number: 'TJB-00042', lines: [{ name: 'Rou Gui', unit: 'g', line_total_usd: 99 }] };
    const json = async (url: string) => url.includes('/invoice-links/')
      ? { status: 200, body: { path: '/people/kenji/pay?t=0a1b2c3d4e5f' } }
      : { status: 200, body: { access: 'open', invoice } };
    const problem = await checkLink(want, json, 'https://api.test');
    expect(problem).toBe('the total is not the one expected');
    expect(await checkLink({ ...want, total: 99 }, json, 'https://api.test')).toBeNull();
    const gone = await checkLink(want, async () => ({ status: 404, body: null }), 'https://api.test');
    expect(gone).toBe('short link answered 404');
    expect([problem, gone, want.label].join()).not.toMatch(/TJB|0a1b|Rou Gui|12\.5|99/);
  });

  it('prints no link even when an answer cannot be read', () => {
    const server = `import http from 'node:http';import {spawnSync,spawn} from 'node:child_process';
      const s=http.createServer((q,r)=>{r.setHeader('content-type','application/json');r.end(JSON.stringify({path:'http://[bad/pay?t=0a1b2c3d4e5f'}))}).listen(0,'127.0.0.1',()=>{
      const c=spawn(process.execPath,['scripts/smoke-invoice-links.mjs'],{env:{...process.env,TEAJIA_API_ORIGIN:'http://127.0.0.1:'+s.address().port,SMOKE_INVOICE_LINKS:'TJB-00042-0a1b2c3d4e5f'}});
      let o='';c.stdout.on('data',d=>o+=d);c.stderr.on('data',d=>o+=d);c.on('close',code=>{console.log(code+' '+o);s.close()})});`;
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', server], { encoding: 'utf8' });
    expect(output).toContain('1 broken  invoice link 1: the check itself failed');
    expect(output).not.toMatch(/TJB|0a1b/);
  });
});
