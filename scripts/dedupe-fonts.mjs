// Google serves one variable font file for every weight of a family, style
// and subset. Fetched once per weight, the browser downloaded the same file
// up to five times under different names (2026-12-15: 18 font requests,
// 540 KB, on the home page). This folds those faces into one face with a
// weight range and deletes the duplicate files. Run after build-fonts.mjs.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DIR = 'public/fonts';
const cssPath = path.join(DIR, 'fonts.css');
const css = fs.readFileSync(cssPath, 'utf8');
const re = /(\/\*[^*]*\*\/\s*)?@font-face\s*\{[^}]*\}/g;
const groups = new Map();
const order = [];
for (const m of css.matchAll(re)) {
  const block = m[0];
  const file = block.match(/url\(\/fonts\/([^)]+)\)/)[1];
  const weight = block.match(/font-weight:\s*(\d+)(?:\s+(\d+))?/);
  const lo = Number(weight[1]);
  const hi = Number(weight[2] ?? weight[1]);
  const hash = crypto.createHash('md5').update(fs.readFileSync(path.join(DIR, file))).digest('hex');
  const fam = block.match(/font-family:\s*'([^']+)'/)[1];
  const style = block.match(/font-style:\s*(\w+)/)[1];
  const range = (block.match(/unicode-range:[^;]*/) || [''])[0];
  const key = [fam, style, range, hash].join('|');
  if (!groups.has(key)) { groups.set(key, { block, file, lo, hi, files: new Set([file]) }); order.push(key); }
  const g = groups.get(key);
  g.lo = Math.min(g.lo, lo); g.hi = Math.max(g.hi, hi); g.files.add(file);
}
const out = order.map(key => {
  const g = groups.get(key);
  const w = g.lo === g.hi ? `${g.lo}` : `${g.lo} ${g.hi}`;
  for (const f of g.files) if (f !== g.file) fs.rmSync(path.join(DIR, f), { force: true });
  return g.block.replace(/font-weight:\s*\d+(?:\s+\d+)?/, `font-weight: ${w}`);
});
fs.writeFileSync(cssPath, out.join('\n') + '\n');
console.log(`${order.length} faces (was ${[...css.matchAll(re)].length})`);
