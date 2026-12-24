import test from 'node:test';
import assert from 'node:assert/strict';
import { routeFiles, routeFilesScript } from './route-files-plugin.mjs';

const chunk = (fileName, modules, imports = [], isEntry = false) => ({ type: 'chunk', fileName, imports, isEntry, modules: Object.fromEntries(modules.map(id => [`/app/${id}`, {}])) });
const bundle = {
  entry: chunk('assets/index-1.js', ['src/index.tsx'], ['assets/vendor-1.js'], true),
  vendor: chunk('assets/vendor-1.js', ['react']),
  pay: chunk('assets/Pay-1.js', ['src/Pay.tsx'], ['assets/vendor-1.js', 'assets/shared-1.js']),
  person: chunk('assets/Person-1.js', ['src/Person.tsx'], ['assets/shared-1.js']),
  shared: chunk('assets/shared-1.js', ['src/shared.ts']),
  draft: chunk('read-assets/read-content-draft-1.js', ['src/Draft.tsx']),
};
const routes = [['^/people/[^/]+/pay$', ['src/Pay.tsx']], ['^/people/', ['src/Person.tsx']]];

test('names every file an address needs, and none the page already asks for', () => {
  assert.deepEqual(routeFiles(bundle, '/app', routes), [
    ['^/people/[^/]+/pay$', ['assets/Pay-1.js', 'assets/shared-1.js']],
    ['^/people/', ['assets/Person-1.js', 'assets/shared-1.js']],
  ]);
});

test('the script asks for the first matching address only', () => {
  const run = pathname => {
    const asked = [];
    const document = { createElement: () => ({}), head: { appendChild: link => asked.push(`${link.rel} ${link.href}`) } };
    new Function('location', 'document', routeFilesScript(routeFiles(bundle, '/app', routes)))({ pathname }, document);
    return asked;
  };
  assert.deepEqual(run('/people/kenji/pay'), ['modulepreload /assets/Pay-1.js', 'modulepreload /assets/shared-1.js']);
  assert.deepEqual(run('/people/kenji'), ['modulepreload /assets/Person-1.js', 'modulepreload /assets/shared-1.js']);
  assert.deepEqual(run('/about'), []);
});

test('an early route download failure stays on that link until the app starts', () => {
  const links = [];
  const document = { createElement: () => ({ dataset: {} }), head: { appendChild: link => links.push(link) } };
  new Function('location', 'document', routeFilesScript(routeFiles(bundle, '/app', routes)))({ pathname: '/people/ada' }, document);
  assert.equal(links[0].dataset.preloadFailed, undefined);
  links[1].onerror();
  assert.equal(links[1].dataset.preloadFailed, 'true');
  assert.equal(links[0].dataset.preloadFailed, undefined);
  assert.equal(links.length, 2);
});

test('a page that moved, or a private story, stops the build', () => {
  assert.throws(() => routeFiles(bundle, '/app', [['^/x', ['src/Gone.tsx']]]), /not in the build/);
  assert.throws(() => routeFiles(bundle, '/app', [['^/x', ['src/Draft.tsx']]]), /not a public script/);
});
