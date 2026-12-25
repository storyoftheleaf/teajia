#!/usr/bin/env node
// Decides whether .github/workflows/browser-suite.yml runs now.
// Any doubt (a failed lookup, an unknown commit) runs the suite.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const QUIET_MINUTES = 120;
/** The same files the workflow's paths-ignore names. */
export const isProse = path => /^([^/]*\.md|docs\/.*|todo\/.*)$/.test(path);

/**
 * @param event   the workflow's trigger
 * @param attempt GitHub's run attempt; above 1 is somebody re-running it
 * @param last    `{ startedAt }` of the last suite begun on main, or null
 * @param changed files changed on main since that suite's commit, or null when unknown
 */
export function decide({ event, attempt = 1, last, changed, now }) {
  if (event === 'workflow_dispatch') return { run: true, why: 'asked for by hand' };
  // A re-run would otherwise find its own mark, skip every shard and turn green.
  if (attempt > 1) return { run: true, why: 're-run' };
  if (!last) return { run: true, why: 'no earlier run on record' };
  if (changed && !changed.some(path => !isProse(path))) return { run: false, why: 'nothing but prose since the last run' };
  const minutes = (now - Date.parse(last.startedAt)) / 60_000;
  if (minutes < QUIET_MINUTES) return { run: false, why: `the last run began ${Math.round(minutes)} minutes ago; the next one covers this commit` };
  return { run: true, why: changed ? `${changed.length} files changed since the last run` : 'cannot compare with the last run' };
}

/**
 * The newest mark left by this workflow on main. Other workflows' artifacts do
 * not count, nor does a run that was cut off: it proved nothing.
 * @param runOf reads a workflow run by id
 */
export function newestMark(artifacts, runOf) {
  for (const a of artifacts
    .filter(a => a.workflow_run?.head_branch === 'main')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) {
    const run = runOf(a.workflow_run.id);
    if (run.path !== '.github/workflows/browser-suite.yml' || run.conclusion === 'cancelled') continue;
    return { startedAt: a.created_at, sha: a.workflow_run.head_sha, conclusion: run.conclusion, url: run.html_url };
  }
  return null;
}

function main() {
  const { GITHUB_REPOSITORY: repo, GITHUB_EVENT_NAME: event, GITHUB_SHA: sha, GITHUB_OUTPUT, GITHUB_RUN_ATTEMPT, RUNNER_TEMP } = process.env;
  const api = path => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/actions/${path}`], { encoding: 'utf8' }));
  let last = null;
  try {
    last = newestMark(api('artifacts?name=browser-suite-started&per_page=10').artifacts, id => api(`runs/${id}`));
  } catch (error) { console.log(`lookup failed: ${error.message}`); }
  let changed = null;
  try {
    if (last) changed = execFileSync('git', ['-c', 'core.quotepath=off', 'diff', '--no-renames', '--name-only', last.sha, sha], { encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch (error) { console.log(`compare failed: ${error.message}`); }
  const { run, why } = decide({ event, attempt: Number(GITHUB_RUN_ATTEMPT), last, changed, now: Date.now() });
  writeFileSync(join(RUNNER_TEMP, 'browser-suite-started.json'), `${JSON.stringify({ sha })}\n`);
  appendFileSync(GITHUB_OUTPUT, `run=${run}\n`);
  console.log(`browser suite: run=${run} (${why})`);
  // A skipped run is green; it must not read as main being well again.
  if (!run && last?.conclusion === 'failure') console.log(`::warning::The last full browser run on main is still red: ${last.url}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
