// Being found on Google and by AI (docs/claude/search.md). While SEARCH_OPEN
// (src/lib/searchOpen.ts) is off this plugin does nothing, so the build is the
// one crawlers have always read. On, it writes the words each page gives a
// crawler, the full site maps, robots.txt, llms.txt and the wider _routes.json
// over the copies from public/.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

/** Bundles a module of the site's own to plain ESM in a throwaway file, then imports it. */
async function load(root, entry) {
  const outfile = join(tmpdir(), `teajia-search-${process.pid}-${Date.now()}-${entry.replace(/\W+/g, '-')}.mjs`);
  try {
    await build({ entryPoints: [join(root, entry)], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent', jsx: 'automatic' });
    return await import(pathToFileURL(outfile).href);
  } finally {
    rmSync(outfile, { force: true });
  }
}

/** Writes the open files into a finished build, or nothing while the switch is off. Returns how many. */
export async function writeSearchFiles(root, dist, env = process.env) {
  const { searchOpen } = await load(root, 'src/lib/searchOpen.ts');
  if (!searchOpen(env)) return 0;
  const { searchFiles } = await load(root, 'src/search/searchPages.ts');
  const files = searchFiles({
    llms: readFileSync(join(root, 'public/llms.txt'), 'utf8'),
    routes: JSON.parse(readFileSync(join(root, 'public/_routes.json'), 'utf8')),
  });
  for (const [name, text] of files) {
    const file = join(dist, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  return files.size;
}

export function searchOpenPlugin() {
  let config;
  return {
    name: 'teajia-search-open',
    apply: 'build',
    configResolved(resolved) { config = resolved; },
    async closeBundle() {
      const count = await writeSearchFiles(config.root, resolve(config.root, config.build.outDir));
      if (count) config.logger.info(`Search is open: ${count} files written for crawlers.`);
    },
  };
}
