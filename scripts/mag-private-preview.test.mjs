import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { textKeys } from '../src/pages/read/conversation/magSend.ts';

const sender = fileURLToPath(new URL('./mag-send.mjs', import.meta.url));
const launcher = fileURLToPath(new URL('./mag-preview.mjs', import.meta.url));
const draftPath = 'Workflow/3-Develop/DEV - The Lamp and the Clay.md';
const piece = 'lamp-and-clay-fixture';
const body = `%%photo: cover.png · A lamp at the workbench · cover%%

%%pull: hook%%
> "The lamp stays lit until the clay is cool."

I left the door open so the room could cool.

## At the bench

"The clay keeps a little of the warmth."

%%photo: bench.png · A clay bowl on the bench · wide%%

%%ending%%

%%saying%%
> "Leave the rest for morning."

I turned the lamp off on my way out.`;
const dev = `---\nkind: DEV\n---\nSynthetic metadata.\n---\n${body}\n---\nSynthetic notes.\n`;
const frame = {
  title: ['The Lamp', 'and the Clay'],
  dek: 'A fictional visit to a ceramics workshop.',
  author: 'Rin Example',
  subject: { name: 'Mara Sample', role: 'Ceramicist' },
  credit: ['Words by Rin Example.', 'Synthetic images by Ivo Sample.'],
};
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mag-private-fixture-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const draft = path.join(root, draftPath);
  const approval = path.join(root, 'approval.json');
  const photos = path.join(root, 'photos');
  const output = path.join(root, 'preview.json');
  fs.mkdirSync(path.dirname(draft), { recursive: true });
  fs.mkdirSync(photos);
  fs.writeFileSync(draft, dev);
  fs.writeFileSync(path.join(root, 'frame.json'), JSON.stringify(frame));
  for (const file of ['cover.png', 'bench.png']) fs.writeFileSync(path.join(photos, file), png);

  function approve(overrides = {}, recordOverrides = {}) {
    const hash = createHash('sha256').update(fs.readFileSync(draft)).digest('hex');
    const record = {
      schema: 'ar-create.magazine-send.v1', path: draftPath, piece, hash,
      approvedBy: 'human:adrian', at: '2026-12-07T00:00:00Z', operationId: '00000000-0000-4000-8000-000000000001',
      ...recordOverrides,
    };
    fs.writeFileSync(approval, JSON.stringify({ path: draftPath, hash, approval: record, hold: null, older: 0, ...overrides }));
  }
  approve();
  // Observe the normal sender entry point. A legacy fetch attempt exits even
  // when the sender catches failures.
  const cli = (...args) => [
    '--import', 'data:text/javascript,globalThis.fetch=()=>process.exit(99)',
    sender, 'send', draft, piece, '--preview', root, '--approval', approval, ...args,
  ];
  function run(...args) {
    const result = spawnSync(process.execPath, cli(...args), { encoding: 'utf8', timeout: 5_000 });
    assert.ifError(result.error);
    assert.notEqual(result.status, 99, 'private sender attempted a network request');
    return result;
  }
  return { root, draft, approval, photos, output, approve, run, cli };
}

function withStagingHook(source) {
  return 'data:text/javascript,' + encodeURIComponent(`
    import fs from 'node:fs';
    import path from 'node:path';
    const write = fs.writeFileSync;
    fs.writeFileSync = (file, bytes, options) => {
      write(file, bytes, options);
      if (typeof file === 'string' && path.basename(file).startsWith('.preview.json.') &&
          Buffer.isBuffer(bytes) && bytes.length > 100) { ${source} }
    };
  `);
}

test('check is offline and read-only; send preserves content and replay is a no-op', (t) => {
  const { root, output, run } = fixture(t);
  const check = run('--check');
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /Check only/);
  assert.equal(fs.existsSync(output), false);

  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const bytes = fs.readFileSync(output);
  const original = JSON.parse(bytes);
  assert.equal(original.story.hook, 'The lamp stays lit until the clay is cool.');
  assert.equal(original.story.intro, 'I left the door open so the room could cool.');
  assert.equal(original.story.closing, 'I turned the lamp off on my way out.');
  assert.equal(original.story.portrait.file, 'cover.png');
  assert.equal(original.story.portrait.alt, 'A lamp at the workbench');
  assert.deepEqual(original.frame, frame);
  assert.deepEqual(original.photos, { 'bench.png': png.toString('base64'), 'cover.png': png.toString('base64') });
  assert.equal([...textKeys(original.story).values()].length, 1);
  assert.equal(fs.statSync(output).mode & 0o777, 0o600);
  const inode = fs.statSync(output).ino;
  const replay = run();
  assert.equal(replay.status, 0, replay.stderr);
  assert.match(replay.stdout, /already current/);
  assert.equal(fs.statSync(output).ino, inode);
  assert.deepEqual(fs.readFileSync(output), bytes);
  assert.deepEqual(fs.readdirSync(root).filter((file) => file.endsWith('.tmp')), []);
});

test('the sender keeps separate photo slots when approved files share a stem', (t) => {
  const { draft, photos, output, approve, run } = fixture(t);
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const original = JSON.parse(fs.readFileSync(output)).story;
  const originalShot = original.parts[0].blocks.find(block => block.kind === 'wide').shot;
  const firstPhoto = 'bench.png · The clay bowl, from above';
  const addedPhoto = 'bench.jpg · The same bench after closing';
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  fs.writeFileSync(path.join(photos, 'bench.jpg'), jpeg);
  const revision = (row) => dev.replace('%%photo: bench.png · A clay bowl on the bench · wide%%', `%%photos: ${row}%%`);

  const sendRow = (row) => {
    fs.writeFileSync(draft, revision(row));
    approve();
    const send = run();
    assert.equal(send.status, 0, send.stderr);
    const snapshot = JSON.parse(fs.readFileSync(output));
    const shots = snapshot.story.parts[0].blocks.find(block => block.kind === 'photos').shots;
    return { snapshot, shots };
  };

  const { snapshot, shots } = sendRow(`${addedPhoto} | ${firstPhoto}`);
  const [addition, retained] = shots;
  assert.equal(retained.slot, originalShot.slot);
  assert.notEqual(addition.slot, retained.slot, 'different approved files share a photo edit slot');
  assert.deepEqual(shots.map(shot => [shot.file, shot.alt]), [
    ['bench.jpg', 'The same bench after closing'], ['bench.png', 'The clay bowl, from above'],
  ]);
  assert.equal(snapshot.photos['bench.jpg'], jpeg.toString('base64'));
  assert.equal(snapshot.photos['bench.png'], png.toString('base64'));
  assert.deepEqual(sendRow(`${firstPhoto} | ${addedPhoto}`).shots, [retained, addition]);
});

test('refuses duplicate single-value layout markers instead of dropping approved content', (t) => {
  const { draft, output, approve, run } = fixture(t);
  assert.equal(run().status, 0);
  const prior = fs.readFileSync(output);
  const inode = fs.statSync(output).ino;
  const cover = '%%photo: cover.png · A lamp at the workbench · cover%%';
  const cases = [
    ['cover', dev.replace(cover, cover + '\n\n%%photo: cover.png · A different description · cover%%')],
    ['hook', dev.replace('I left the door open', '%%pull: hook%%\n> "A different hook."\n\nI left the door open')],
    ['opener', dev.replace('## At the bench', '## At the bench\n\n' +
      '%%photo: bench.png · First opening description · opener%%\n\n' +
      '%%photo: bench.png · Second opening description · opener%%')],
    ['ending', dev.replace('I turned the lamp off on my way out.', '%%ending%%\n\n%%saying%%\n> "A different ending."')],
  ];
  for (const [marker, draftText] of cases) {
    fs.writeFileSync(draft, draftText);
    approve();
    for (const options of [['--check'], []]) {
      const refused = run(...options);
      assert.equal(refused.status, 1, `${marker} must not replace the earlier approved field`);
      assert.match(refused.stderr, new RegExp(`only one.*${marker}`, 'i'));
      assert.deepEqual(fs.readFileSync(output), prior);
      assert.equal(fs.statSync(output).ino, inode);
    }
  }
});

test('rejects stale text, held consent, and another piece without touching the current preview', (t) => {
  const { draft, output, approve, run } = fixture(t);
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const bytes = fs.readFileSync(output);
  fs.writeFileSync(draft, dev.replace('keeps a little', 'keeps none'));
  for (const args of [[], ['--check']]) {
    const stale = run(...args);
    assert.equal(stale.status, 1);
    assert.match(stale.stderr, /approval.*does not match/);
    assert.deepEqual(fs.readFileSync(output), bytes);
  }
  for (const [response, record] of [
    [{ hold: { summary: 'Consent pending.' } }, {}],
    [{ approval: null }, {}],
    [{}, { piece: 'another-piece' }],
    [{}, { path: 'Workflow/3-Develop/DEV - Another draft.md' }],
    [{}, { approvedBy: 'agent:codex' }],
  ]) {
    approve(response, record);
    assert.equal(run().status, 1);
    assert.deepEqual(fs.readFileSync(output), bytes);
  }
});

test('a failed approved run preserves the last snapshot and a corrected run keeps the old edit key', (t) => {
  const { draft, photos, output, approve, run } = fixture(t);
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const bytes = fs.readFileSync(output);
  const previous = JSON.parse(bytes);
  fs.writeFileSync(draft, dev.replace('"The clay keeps', '"The room is cooler."\n\n"The clay keeps'));
  approve();
  fs.unlinkSync(path.join(photos, 'bench.png'));
  const failed = run();
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /Missing: bench.png/);
  assert.deepEqual(fs.readFileSync(output), bytes);

  fs.writeFileSync(path.join(photos, 'bench.png'), png);
  const recovered = run();
  assert.equal(recovered.status, 0, recovered.stderr);
  const next = JSON.parse(fs.readFileSync(output));
  assert.notEqual(next.hash, previous.hash);
  const keys = textKeys(next.story);
  for (const [id, text] of textKeys(previous.story)) assert.equal(keys.get(id), text);
  assert.equal(keys.size, 2);
});

test('a queued writer cannot pass a writer at promotion, and retry works after interruption', { timeout: 10_000 }, async (t) => {
  const { root, draft, output, approve, cli, run } = fixture(t);
  assert.equal(run().status, 0);
  const original = fs.readFileSync(output);
  fs.writeFileSync(draft, dev.replace('keeps a little', 'still holds some'));
  approve();

  const pause = withStagingHook(`
    fs.writeSync(1, 'staged\\n');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 8_000);
  `);
  const waiting = spawn(process.execPath, ['--import', pause, ...cli()], { stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = once(waiting, 'exit');
  t.after(() => { if (waiting.exitCode === null) waiting.kill('SIGKILL'); });
  await Promise.race([
    once(waiting.stdout, 'data').then(([data]) => assert.match(String(data), /staged/)),
    exited.then(([code]) => assert.fail(`Writer exited before staging (${code}).`)),
  ]);
  fs.writeFileSync(draft, dev.replace('keeps a little', 'has a trace'));
  approve();
  const blocked = run();
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /another preview write/i);
  assert.deepEqual(fs.readFileSync(output), original);

  waiting.kill('SIGKILL');
  await exited;
  const recovered = run();
  assert.equal(recovered.status, 0, recovered.stderr);
  assert.match(fs.readFileSync(output, 'utf8'), /has a trace/);
  assert.deepEqual(fs.readdirSync(root).filter((file) => file.endsWith('.tmp')), []);
});

test('a consent update while a candidate is being staged leaves the last snapshot intact', (t) => {
  const { draft, approval, output, approve, cli, run } = fixture(t);
  assert.equal(run().status, 0);
  const original = fs.readFileSync(output);
  fs.writeFileSync(draft, dev.replace('keeps a little', 'still holds some'));
  approve();
  const hold = withStagingHook(`
    const receipt = JSON.parse(fs.readFileSync(${JSON.stringify(approval)}, 'utf8'));
    receipt.hold = { summary: 'Consent is held.' };
    write(${JSON.stringify(approval)}, JSON.stringify(receipt));
  `);
  const refused = spawnSync(process.execPath, ['--import', hold, ...cli()], { encoding: 'utf8', timeout: 5_000 });
  assert.equal(refused.status, 1, refused.stdout);
  assert.match(refused.stderr, /approval|consent/i);
  assert.deepEqual(fs.readFileSync(output), original);
});

test('three successive approved editions cannot recycle the key of a removed passage', (t) => {
  const { draft, output, approve, run } = fixture(t);
  assert.equal(run().status, 0);
  const original = JSON.parse(fs.readFileSync(output));
  const [removedKey] = textKeys(original.story).keys();
  assert.ok(removedKey);

  fs.writeFileSync(draft, dev.replace('"The clay keeps a little of the warmth."\n\n', ''));
  approve();
  assert.equal(run().status, 0);
  assert.equal(textKeys(JSON.parse(fs.readFileSync(output)).story).has(removedKey), false);

  fs.writeFileSync(draft, dev.replace('The clay keeps a little of the warmth.', 'The wind brought rain from the valley.'));
  approve();
  assert.equal(run().status, 0);
  const third = JSON.parse(fs.readFileSync(output));
  const thirdKeys = textKeys(third.story);
  assert.equal(thirdKeys.size, 1);
  assert.equal(thirdKeys.has(removedKey), false, 'an old edit would override the new words');
  assert.match(run().stdout, /already current/);

});

// This case includes a cold Vite build of the actual reader, before the server can report a port.
test('the running private viewer honors a newer local hold for an older snapshot', { timeout: 300_000 }, async (t) => {
  const { root, draft, approval, photos, output, approve, run } = fixture(t);
  const declared = 'café.png';
  const diskName = declared.normalize('NFD');
  const photoUrl = '/photos/' + encodeURIComponent(declared);
  fs.renameSync(path.join(photos, 'cover.png'), path.join(photos, diskName));
  const approvedDev = dev.replace('cover.png', declared);
  fs.writeFileSync(draft, approvedDev);
  approve();
  const sent = run();
  assert.equal(sent.status, 0, sent.stderr);
  // Older private snapshots did not record the filename of their receipt.
  const saved = JSON.parse(fs.readFileSync(output));
  delete saved.approvalFile;
  fs.writeFileSync(output, JSON.stringify(saved));
  const bytes = fs.readFileSync(output);

  const viewer = spawn(process.execPath, [launcher, root], {
    env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exited = once(viewer, 'exit');
  t.after(async () => {
    if (viewer.exitCode === null) viewer.kill('SIGTERM');
    await exited;
  });
  const errors = [];
  viewer.stderr.on('data', (data) => errors.push(String(data)));
  let address;
  await Promise.race([
    (async () => {
      let printed = '';
      for await (const chunk of viewer.stdout) {
        printed += String(chunk);
        address = printed.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
        if (address) break;
      }
    })(),
    exited.then(([code]) => assert.fail(`Viewer exited (${code}): ${errors.join('')}`)),
  ]);
  assert.ok(address);
  const get = (resource) => fetch(address + resource, { signal: AbortSignal.timeout(3_000) });
  const editionA = await get('/edition.json');
  assert.equal(editionA.status, 200);
  const rendered = await editionA.text();
  assert.equal(JSON.parse(rendered).story.portrait.file, declared);
  const served = await get(photoUrl);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await served.arrayBuffer()), png);
  assert.equal((await get('/photos/' + encodeURIComponent(diskName))).status, 404);

  // An unapproved B can remain in the workspace while A is still reviewed.
  fs.writeFileSync(draft, approvedDev.replace('keeps a little', 'has a trace'));
  approve({ approval: null });
  assert.equal(await (await get('/edition.json')).text(), rendered);

  approve({ approval: null, hold: { summary: 'Consent changed.' } });
  for (const resource of ['/edition.json', photoUrl]) {
    const refused = await get(resource);
    assert.equal(refused.status, 403, resource);
    assert.match(refused.headers.get('cache-control'), /no-store/);
    assert.equal(await refused.text(), '');
  }
  assert.deepEqual(fs.readFileSync(output), bytes);
  fs.unlinkSync(approval);
  assert.equal((await get('/edition.json')).status, 403);
});

test('an approved typeset edition needs no photos directory', (t) => {
  const { draft, photos, output, approve, run } = fixture(t);
  fs.writeFileSync(draft, dev.replace(/^%%photo:.*?%%\n\n/gm, ''));
  fs.rmSync(photos, { recursive: true });
  approve();

  const preview = run();
  assert.equal(preview.status, 0, preview.stderr);
  const snapshot = JSON.parse(fs.readFileSync(output));
  assert.equal(snapshot.story.portrait, undefined);
  assert.deepEqual(snapshot.photos, {});
  assert.match(preview.stdout, /0 photos/);
});

test('approved compact layout and multiline notes retain the public words in a private preview', (t) => {
  const { draft, output, approve, run } = fixture(t);
  const markedUp = dev.replace('## At the bench', [
    '%%Fixture note.',
    '## Private note title',
    '',
    'Fixture-only comments.',
    '%%',
    '',
    '## At the bench',
  ].join('\n')).replace(
    '"The clay keeps a little of the warmth."\n\n%%photo: bench.png · A clay bowl on the bench · wide%%',
    '"The clay keeps a little of the warmth."\n%%photo: bench.png · A clay bowl on the bench · wide%% %%Private crop reminder.%%\nI slid the bowl toward the light.',
  );
  fs.writeFileSync(draft, markedUp.replaceAll('\n', '\r\n'));
  approve();
  const check = run('--check');
  assert.equal(check.status, 0, check.stderr);
  assert.equal(fs.existsSync(output), false);
  const send = run();
  assert.equal(send.status, 0, send.stderr);
  const snapshot = fs.readFileSync(output, 'utf8');
  assert.doesNotMatch(snapshot, /Private note title|Fixture-only comments/);
  const { story, photos } = JSON.parse(snapshot);
  const [part] = story.parts;
  assert.equal(part.title, 'At the bench');
  assert.equal(part.blocks[0].text, 'The clay keeps a little of the warmth.');
  assert.equal(part.blocks[1].shot.file, 'bench.png');
  assert.equal(part.blocks[2].text, 'I slid the bowl toward the light.');
  assert.equal(photos['bench.png'], png.toString('base64'));
  assert.match(run().stdout, /already current/);
  fs.writeFileSync(draft, markedUp.replace('I turned the lamp off on my way out.', 'I turned the lamp off on my way out. %%Unfinished private note.'));
  approve();
  const refused = run();
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /missing its closing/);
  assert.doesNotMatch(refused.stderr, /Unfinished private note/);
  assert.equal(fs.readFileSync(output, 'utf8'), snapshot);
});

test('the approved private copy keeps its declared photo name when disk uses equivalent Unicode', (t) => {
  const { draft, photos, output, approve, run } = fixture(t);
  const declared = 'café.png';
  const diskName = declared.normalize('NFD');
  fs.renameSync(path.join(photos, 'cover.png'), path.join(photos, diskName));
  assert.ok(fs.readdirSync(photos).includes(diskName));
  assert.notEqual(diskName, declared);
  fs.writeFileSync(draft, dev.replace('cover.png', declared));
  approve();

  const check = run('--check');
  assert.equal(check.status, 0, check.stderr);
  assert.equal(fs.existsSync(output), false);
  const sent = run();
  assert.equal(sent.status, 0, sent.stderr);
  const bytes = fs.readFileSync(output);
  const parsed = JSON.parse(bytes);
  assert.equal(parsed.story.portrait.file, declared);
  assert.equal(parsed.photos[declared], png.toString('base64'));
  assert.deepEqual(Object.keys(parsed.photos).sort(), ['bench.png', declared]);

  const repeated = run();
  assert.equal(repeated.status, 0, repeated.stderr);
  assert.match(repeated.stdout, /already current/);
  assert.deepEqual(fs.readFileSync(output), bytes);
});

test('equivalent but ambiguous photo placements preserve the approved private copy', (t) => {
  const { draft, photos, output, approve, run } = fixture(t);
  const declared = 'café.png';
  const alias = declared.normalize('NFD');
  fs.renameSync(path.join(photos, 'cover.png'), path.join(photos, alias));
  const approved = dev.replace('cover.png', declared);
  fs.writeFileSync(draft, approved);
  approve();
  const sent = run();
  assert.equal(sent.status, 0, sent.stderr);
  const before = fs.readFileSync(output);

  fs.writeFileSync(draft, approved.replace('%%ending%%', `%%photo: ${alias} · Another placement · wide%%\n\n%%ending%%`));
  approve();
  for (const args of [['--check'], []]) {
    const refused = run(...args);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /Ambiguous photo filename in draft placements/);
    assert.deepEqual(fs.readFileSync(output), before);
  }
});

test('an approved manuscript with unplaced text before frontmatter preserves the previous preview', (t) => {
  const { draft, output, approve, run } = fixture(t);
  const original = run();
  assert.equal(original.status, 0, original.stderr);
  const previous = fs.readFileSync(output);
  const unplaced = 'A fictional paragraph above the first fence.';
  fs.writeFileSync(draft, unplaced + '\n\n' + dev);
  approve();

  for (const args of [['--check'], []]) {
    const refused = run(...args);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /before the frontmatter/);
    assert.doesNotMatch(refused.stderr, /fictional paragraph/);
    assert.deepEqual(fs.readFileSync(output), previous);
  }
});

test('the key for a repeated passage follows the remaining titled part', (t) => {
  const { draft, output, approve, run } = fixture(t);
  const line = 'We waited for the same light.';
  const beforeBench = `## By the door\n\n"${line}"\n\n`;
  const repeated = dev.replace('## At the bench', beforeBench + `## At the bench\n\n"${line}"`);
  const save = text => {
    fs.writeFileSync(draft, text);
    approve();
    const sent = run();
    assert.equal(sent.status, 0, sent.stderr);
    return JSON.parse(fs.readFileSync(output));
  };
  const first = save(repeated);
  const [doorKey, benchKey] = first.story.parts.map(part => part.blocks[0].id);
  assert.notEqual(doorKey, benchKey);
  const retained = save(repeated.replace(beforeBench, ''));
  assert.equal(retained.story.parts[0].title, 'At the bench');
  assert.equal(retained.story.parts[0].blocks[0].id, benchKey, 'the surviving part must keep its own edit key');
  assert.ok(retained.retiredEditKeys.includes(doorKey));
  const returned = save(repeated);
  assert.equal(returned.story.parts[1].blocks[0].id, benchKey);
  assert.notEqual(returned.story.parts[0].blocks[0].id, doorKey);
  assert.match(run().stdout, /already current/);
});

test('removing an indistinguishable repeated line cannot transfer either old edit', (t) => {
  const { draft, output, approve, run } = fixture(t);
  const words = '"The clay keeps a little of the warmth."';
  fs.writeFileSync(draft, dev.replace(words, words + '\n\n' + words));
  approve();
  assert.equal(run().status, 0);
  const old = JSON.parse(fs.readFileSync(output));
  const keys = old.story.parts[0].blocks.slice(0, 2).map(block => block.id);
  assert.equal(new Set(keys).size, 2);
  fs.writeFileSync(draft, dev);
  approve();
  assert.equal(run().status, 0);
  const next = JSON.parse(fs.readFileSync(output));
  assert.ok(keys.every(key => next.retiredEditKeys.includes(key)));
  assert.ok(!keys.includes(next.story.parts[0].blocks[0].id));
});

test('canonically equivalent manuscript words keep their key without rewriting the approved bytes', (t) => {
  const { draft, output, approve, run } = fixture(t);
  const original = 'Café.';
  const equivalent = original.normalize('NFD');
  const edition = dev.replace('The clay keeps a little of the warmth.', original);
  fs.writeFileSync(draft, edition);
  approve();
  assert.equal(run().status, 0);
  const oldBlock = JSON.parse(fs.readFileSync(output)).story.parts[0].blocks[0];
  fs.writeFileSync(draft, edition.replace(original, equivalent));
  approve();
  assert.equal(run().status, 0);
  const nextBlock = JSON.parse(fs.readFileSync(output)).story.parts[0].blocks[0];
  assert.equal(nextBlock.text, equivalent);
  assert.equal(nextBlock.id, oldBlock.id);
});
