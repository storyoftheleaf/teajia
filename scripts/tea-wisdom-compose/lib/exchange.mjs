// Where the claude CLI is not signed in (a cloud session), a prompt is written to
// <base>.prompt.txt and the answer read from <base>.reply.txt, written by another model.
import fs from 'node:fs/promises';
import path from 'node:path';

export class Waiting extends Error {}

export async function exchange(dir, name, prompt) {
  const base = path.join(path.resolve(dir), name);
  await fs.mkdir(path.dirname(base), { recursive: true });
  await fs.writeFile(`${base}.prompt.txt`, prompt);
  try { return await fs.readFile(`${base}.reply.txt`, 'utf8'); } catch { throw new Waiting(`waiting for ${base}.reply.txt`); }
}
