import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Playwright is pinned and uses the clean test server', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.devDependencies?.['@playwright/test'] ?? '', /^\^?\d+\.\d+\.\d+$/);
  // The test server points VITE_API_URL at itself so every API call lands on a
  // Playwright mock. VITE_SHOP_SHOW_PAUSED_TABS=1 keeps the paused Sets
  // shop tab visible so its specs keep running (see Shop.tsx).
  assert.match(
    pkg.scripts['dev:test'],
    /^VITE_API_URL=http:\/\/localhost:7777 (VITE_SHOP_SHOW_PAUSED_TABS=1 )?vite$/,
  );
  assert.match(pkg.scripts['test:mobile'], /^playwright test /);
  assert.doesNotMatch(pkg.scripts['test:mobile'], /\bnpx\b/);
  assert.match(read('playwright.config.ts'), /command: 'npm run dev:test'/);
});

test('maintained Tea Reference receiving suite exercises default and preview modes', () => {
  const pkg = JSON.parse(read('package.json'));
  const command = pkg.scripts['test:tea-reference-receiving'];
  assert.match(command, /vitest run src\/pages\/wisdom\/reference\.test\.tsx src\/wisdom\/reference\/catalogue\.test\.ts src\/wisdom\/receiving\/previewImporter\.test\.ts/);
  assert.match(command, /vitest run --mode tea-reference-preview src\/pages\/wisdom\/reference\.test\.tsx src\/wisdom\/reference\/catalogue\.test\.ts/);
  assert.match(command, /node --test scripts\/tea-reference-capture\/tests\/adapters\.test\.mjs scripts\/tea-reference-website-preview\/tests\/\*\.test\.mjs$/);
});

test('Playwright browser installation and CI execution are documented', () => {
  assert.match(read('README.md'), /npx playwright install chromium/);
  const workflow = read('.github/workflows/playwright.yml');
  assert.match(workflow, /npm run test:mobile/);
  // Every lane installs Chromium through the one cached step, never apt directly:
  // a slow Ubuntu mirror cut mobile-1 off at its 15 minutes (2026-12-04).
  assert.match(workflow, /uses: \.\/\.github\/actions\/install-chromium/);
  assert.doesNotMatch(workflow, /playwright install/);
  const install = read('.github/actions/install-chromium/action.yml');
  assert.match(install, /npx playwright install --with-deps chromium/);
  assert.match(install, /actions\/cache@[0-9a-f]{40}\s+#\s+v\d/);
  assert.match(install, /~\/\.cache\/playwright-apt/);
});

test('action pills are removed and lint Rule 9 blocks regressions', () => {
  assert.doesNotMatch(read('src/admin/views/PlatformAdminView.tsx'), /pill-(primary|destructive)/);
  assert.match(read('scripts/lint-colors.sh'), /check_pattern_ere 'pill-\(primary\|destructive\)'/);
});

test('confirmed dead reference code is absent', () => {
  assert.equal(existsSync(new URL('../src/components/advise/ServiceContent.tsx', import.meta.url)), false);
  const databaseDir = new URL('../src/data/tea-database', import.meta.url);
  assert.equal(existsSync(databaseDir) ? readdirSync(databaseDir).length : 0, 0);
});

test('workbook intake uses patched dependencies and excludes SheetJS', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies?.xlsx, undefined);
  assert.match(pkg.dependencies?.exceljs ?? '', /^\^?4\./);
  assert.match(pkg.devDependencies?.vite ?? '', /^\^?6\.(?:4\.[3-9]|[5-9]\.)/);
  assert.doesNotMatch(read('package-lock.json'), /node_modules\/xlsx/);
  const intake = read('src/admin/views/IntakeWorkspace.tsx');
  assert.doesNotMatch(intake, /accept=[^\n]*\.xls(?:,|")/);
  assert.doesNotMatch(intake, /label="Excel"/);
  assert.doesNotMatch(read('src/vite-env.d.ts'), /VITE_GEMINI_API_KEY/);
  assert.doesNotMatch(read('.env.example'), /VITE_GEMINI_API_KEY/);
});

test('external GitHub Actions are pinned to immutable commits with version comments', () => {
  const workflowDir = new URL('../.github/workflows/', import.meta.url);
  for (const filename of readdirSync(workflowDir).filter((name) => name.endsWith('.yml'))) {
    const workflow = read(`.github/workflows/${filename}`);
    for (const line of workflow.split('\n')) {
      if (!/^\s*-?\s*uses:\s*[^.\/][^\s]*@/.test(line)) continue;
      assert.match(
        line,
        /@[0-9a-f]{40}\s+#\s+v\d+(?:\.\d+(?:\.\d+)?)?\s*$/,
        `${filename}: external action must use a full commit SHA and version comment`,
      );
    }
  }
  const actionsDir = new URL('../.github/actions/', import.meta.url);
  for (const name of existsSync(actionsDir) ? readdirSync(actionsDir) : []) {
    for (const line of read(`.github/actions/${name}/action.yml`).split('\n')) {
      if (!/^\s*-?\s*uses:\s*[^.\/][^\s]*@/.test(line)) continue;
      assert.match(line, /@[0-9a-f]{40}\s+#\s+v\d+(?:\.\d+(?:\.\d+)?)?\s*$/, `${name}: external action must be pinned`);
    }
  }
});

test('a deploy skips the worker suite only for a tree Playwright proved', () => {
  const playwright = read('.github/workflows/playwright.yml');
  const deploy = read('.github/workflows/deploy-worker.yml');
  // The name Playwright records and the name the deploy looks up must agree.
  assert.match(playwright, /name: worker-tests-passed-\$\{\{ needs\.gate\.outputs\.tree \}\}/);
  assert.match(deploy, /tree-mark\.sh worker-tests-passed "\$tree"/);
  // The proof is recorded only after the static lane, the build and every shard passed.
  assert.match(playwright, /test "\$STATIC_RESULT" = success && test "\$BUILD_RESULT" = success && test "\$WORKER_RESULT" = success/);
  // Only a Playwright run in this repository counts as proof.
  assert.match(read('scripts/tree-mark.sh'), /"\.github\/workflows\/playwright\.yml \$GITHUB_REPOSITORY"/);
  // Unproven trees run the whole suite, sharded, before the deploy job.
  assert.match(deploy, /npm run test:worker -- --shard=\$\{\{ matrix\.shard \}\}\/2/);
  assert.match(playwright, /npm run test:worker -- --shard=\$\{\{ matrix\.shard \}\}\/2/);
  // The dry-run build still sits above the migration step.
  assert.ok(deploy.indexOf('wrangler deploy --dry-run') < deploy.indexOf('d1 migrations apply'));
});

test('every worker and browser shard is on the list its command divides by', () => {
  // "--shard=N/4" beside a list of three shards silently skips a quarter of the tests.
  for (const name of ['playwright.yml', 'deploy-worker.yml', 'browser-suite.yml']) {
    const lists = [...read(`.github/workflows/${name}`).matchAll(/shard: \[([\d, ]+)\][\s\S]*?--shard=\$\{\{ matrix\.shard \}\}\/(\d+)/g)];
    assert.ok(lists.length > 0, `${name}: no shard list found`);
    for (const [, list, of] of lists) {
      assert.deepEqual(list.split(',').map(Number), Array.from({ length: Number(of) }, (_, i) => i + 1), name);
    }
  }
});

test('main skips the checks only when both marks for its tree are there', () => {
  const workflow = read('.github/workflows/playwright.yml');
  assert.match(workflow, /if bash scripts\/tree-mark\.sh worker-tests-passed "\$tree" >\/dev\/null &&\s+bash scripts\/tree-mark\.sh mobile-passed "\$tree" >\/dev\/null; then\s+run=false/);
  // Each mark is left only after its suites passed: the phone pages for
  // `mobile`, and the admin journeys in `build`, which `checks` requires.
  const lane = (name, next) => workflow.slice(workflow.indexOf(`\n  ${name}:\n`), workflow.indexOf(`\n  ${next}:\n`));
  const mobile = lane('mobile', 'e2e-changed-select');
  assert.ok(mobile.indexOf('npm run test:mobile') > 0);
  assert.ok(mobile.indexOf('name: mobile-passed-${{ needs.gate.outputs.tree }}') > mobile.indexOf('npm run test:mobile'));
  const build = lane('build', 'worker-tests');
  assert.match(build, /npm run build[\s\S]*npm run test:admin-behavior/);
  assert.doesNotMatch(build, /continue-on-error|if: always/);
  assert.doesNotMatch(mobile, /continue-on-error|if: always/);
});

test('the whole browser suite still runs on main, by merge and by the clock', () => {
  const suite = read('.github/workflows/browser-suite.yml');
  assert.match(suite, /push:\s+branches: \[main\]/);
  assert.match(suite, /schedule:/);
  assert.match(suite, /cancel-in-progress: false/);
  assert.match(suite, /--project="Desktop Chrome" --project="Mobile Chrome"/);
});

test("the owner's PC runs only private, secret-free test jobs", () => {
  const dir = new URL('../.github/workflows/', import.meta.url);
  const onPc = [];
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.yml'))) {
    const [head, body] = read(`.github/workflows/${file}`).split(/^jobs:\n/m);
    const jobs = body.split(/^(?=  [\w-]+:\n)/m);
    for (const job of jobs) {
      const runsOn = job.match(/^    runs-on: (.*)$/m)?.[1];
      if (!runsOn || runsOn === 'ubuntu-latest') continue;
      const where = `${file} ${job.split(':')[0].trim()}`;
      // A public repository must never send work there: a stranger's pull request would run on the PC.
      assert.match(runsOn, /^\$\{\{ github\.event\.repository\.private && vars\.TESTS_ON_PC == 'yes' && 'teajia-pc(-small)?' \|\| 'ubuntu-latest' \}\}$/, where);
      assert.doesNotMatch(job, /secrets\./, `${where}: a job with a secret stays on GitHub`);
      // Without this a job gets the repository's default token, which may write.
      assert.match(head, /^permissions:\n(  [\w-]+: read\n)+/m, `${where}: the workflow's token is read only`);
      onPc.push(where);
    }
  }
  assert.ok(onPc.includes('browser-suite.yml e2e') && onPc.includes('playwright.yml checks-static'));
  // The image holds the system libraries of one Playwright: the one the jobs install.
  const { version } = JSON.parse(read('package-lock.json')).packages['node_modules/playwright-core'];
  assert.ok(read('ops/test-machine/Dockerfile').includes(`playwright@${version} install-deps`), `the Dockerfile names Playwright ${version}`);
});
