// A page's own code used to be asked for only after the first scripts had
// downloaded and run: two waits in a row, and in Manage three. The build knows
// every file each address needs, so index.html asks for them all at once.
import path from 'node:path';

/**
 * Address to the page modules it opens, most specific first; the first match
 * wins. Leave out Read stories: their files are private until published
 * (read-delivery-plugin.mjs).
 */
export const ROUTE_MODULES = [
  ['^/people/[^/]+/pay/?$', ['src/pages/ProfilePaymentPage.tsx']],
  ['^/people/[^/]+/?$', ['src/pages/ContributorProfilePage.tsx']],
  ['^/people/?$', ['src/pages/ContributorsIndexPage.tsx']],
  ['^/c/', ['src/pages/PublicCollectionPage.tsx']],
  ['^/shop/product/', ['src/pages/ProductPage.tsx']],
  ['^/shop/?$', ['src/components/Shop.tsx']],
  ['^/tea-table/?$', ['src/pages/TeaTablePage.tsx']],
  ['^/offerings/?$', ['src/pages/StartHerePage.tsx']],
  ['^/read/?$', ['src/pages/read/ReadIndex.tsx']],
  ['^/read/lessons/?$', ['src/pages/lessons/LessonsHub.tsx']],
  ['^/wisdom/?$', ['src/pages/wisdom/WisdomRoom.tsx', 'src/pages/wisdom/WisdomHomePage.tsx']],
  ['^/admin/stock/?$', ['src/admin/AdminApp.tsx', 'src/admin/components/InventoryView.tsx']],
  ['^/admin/activity', ['src/admin/AdminApp.tsx', 'src/admin/components/ActivityView.tsx']],
  ['^/admin/people/?$', ['src/admin/AdminApp.tsx', 'src/admin/components/PeopleView.tsx']],
  ['^/admin(/(compass/?)?)?$', ['src/admin/AdminApp.tsx', 'src/components/TeaCompass/index.tsx']],
  ['^/admin', ['src/admin/AdminApp.tsx']],
];

const clean = id => id.replaceAll('\\', '/').split('?')[0];

/** For each address, the files it needs that the page does not already name. */
export function routeFiles(bundle, root, routes = ROUTE_MODULES) {
  const chunks = Object.values(bundle).filter(output => output.type === 'chunk');
  const byFile = new Map(chunks.map(chunk => [chunk.fileName, chunk]));
  const graph = (start, seen = new Set()) => {
    if (seen.has(start) || !byFile.has(start)) return seen;
    seen.add(start);
    for (const file of byFile.get(start).imports) graph(file, seen);
    return seen;
  };
  const first = new Set(chunks.filter(chunk => chunk.isEntry).flatMap(chunk => [...graph(chunk.fileName)]));
  return routes.map(([address, modules]) => {
    const files = new Set();
    for (const module of modules) {
      const id = clean(path.resolve(root, module));
      const chunk = chunks.find(candidate => Object.keys(candidate.modules).some(key => clean(key) === id));
      if (!chunk) throw new Error(`route-files: ${module} is not in the build. Correct ROUTE_MODULES in scripts/route-files-plugin.mjs.`);
      for (const file of graph(chunk.fileName)) if (!first.has(file)) files.add(file);
    }
    const names = [...files].sort();
    const hidden = names.find(file => !file.startsWith('assets/'));
    if (hidden) throw new Error(`route-files: ${address} would name ${hidden}, which is not a public script.`);
    return [address, names];
  });
}

/** Each file name is written once and pointed at by number: most pages share most of their files. */
export function routeFilesScript(routes) {
  const names = [...new Set(routes.flatMap(([, files]) => files))].sort();
  const at = new Map(names.map((name, index) => [name, index]));
  const table = routes.map(([address, files]) => [address, files.map(file => at.get(file))]);
  // A route preload can fail before the entry script installs its error listener.
  // Mark just that link for watchFailedModules. The user decides when to retry.
  return `(function(n,r){for(var i=0;i<r.length;i++)if(new RegExp(r[i][0]).test(location.pathname)){r[i][1].forEach(function(f){var l=document.createElement('link');l.rel='modulepreload';l.href='/assets/'+n[f]+'.js';l.onerror=function(){l.dataset.preloadFailed='true'};document.head.appendChild(l)});return}})(${JSON.stringify(names.map(name => name.slice('assets/'.length, -'.js'.length)))},${JSON.stringify(table)})`;
}

export function routeFilesPlugin() {
  let root = process.cwd();
  return {
    name: 'teajia-route-files',
    // The Tea Reference preview build swaps pages this list names.
    apply: (_config, { command, mode }) => command === 'build' && mode !== 'tea-reference-preview',
    configResolved(config) { root = config.root; },
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        if (!bundle) return;
        return [{ tag: 'script', children: routeFilesScript(routeFiles(bundle, root)), injectTo: 'head' }];
      },
    },
  };
}
