import { afterEach, describe, expect, it } from 'vitest';
import worker from '../src/index';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';

const base = '/api/admin/yixing';
const account = 'acc_teajia_bali';
const prefix = 'owner-review/' + account + '/yixing/v1/';
const hash = 'a'.repeat(64);
const board = { version: 1, ownerUserId: 'personal-owner', pots: [{ id: 'pots-04', name: 'Private pot' }, { id: 'pots-02' }],
  reference: { entries: [{ id: 'shape-hexagonal', kind: 'shape' }, { id: 'clay-zini', kind: 'clay' }, { id: 'clay-zhuni', kind: 'clay' }] } };
const initial = { clay: '', color: '', shape: '', note: '', revision: 0 };
const databases: SqliteD1[] = [];

function setup() {
  const db = new SqliteD1('schema');
  databases.push(db);
  for (const [userId, role, platformRole] of [
    ['personal-owner', 'owner', 'platform_owner'], ['second-owner', 'owner', 'platform_admin'],
    ['staff', 'staff', null], ['other-platform-owner', 'staff', 'platform_owner'],
  ] as const) seedIdentity(db, { accountId: account, userId, role, platformRole });
  seedIdentity(db, { accountId: 'other-shop', userId: 'other-owner', role: 'owner' });
  const objects = new Map<string, string | ArrayBuffer>([[prefix + 'board.json', JSON.stringify(board)],
    [prefix + 'media/' + hash + '.jpg', 'private photo']]);
  const metadata = new Map<string, R2PutOptions>();
  const failedPuts = new Set<string>();
  const etag = (key: string) => {
    const value = objects.get(key);
    return typeof value === 'string' ? value : value && Buffer.from(value).toString('base64');
  };
  const bucket = {
    head: async (key: string) => objects.has(key) ? { etag: etag(key), ...metadata.get(key) } : null,
    get: async (key: string) => {
      const value = objects.get(key);
      return value === undefined ? null : {
        etag: etag(key), ...metadata.get(key), body: new Response(value).body,
        json: async () => JSON.parse(value as string),
      };
    },
    put: async (key: string, value: string | ArrayBuffer, options: R2PutOptions) => {
      if (failedPuts.has(key)) throw new Error('Storage temporarily unavailable');
      const match = options.onlyIf as R2Conditional;
      if (objects.has(key) ? match.etagMatches !== etag(key) : match.etagDoesNotMatch !== '*') return null;
      objects.set(key, value);
      metadata.set(key, options);
      return { etag: etag(key) };
    },
  };
  async function call(path: string, user: string | null = 'personal-owner', method = 'GET', body?: unknown, shop = account) {
    const headers = new Headers({ 'Content-Type': 'application/json', 'X-Teajia-Account': shop });
    if (user) headers.set('Authorization', 'Bearer ' + await signedToken('test-only', {
      sub: user, email: user + '@test.dev', name: user, active_account_id: shop,
    }));
    return worker.fetch(new Request('https://www.teajia.com' + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    }), { JWT_SECRET: 'test-only', DB: db as any, ATLAS_BUCKET: bucket as any, APP_URL: 'https://www.teajia.com' } as any);
  }
  return { call, objects, db, failedPuts };
}

afterEach(() => { while (databases.length) databases.pop()!.close(); });

describe('personal Yixing pot review', () => {
  it('admits only the individually bound platform owner when their Bali membership is staff', async () => {
    const { call, db } = setup();
    db.sqlite.prepare("UPDATE account_members SET role = 'staff' WHERE user_id = ?").run('personal-owner');
    expect((await call(base)).status).toBe(200);
    expect((await call(base, 'other-platform-owner')).status).toBe(403);
    db.sqlite.prepare("UPDATE users SET platform_role = NULL WHERE id = ?").run('personal-owner');
    expect((await call(base)).status).toBe(403);
  });
  it('requires the named person and active Bali owner membership, including for image bytes and edits', async () => {
    const { call, objects, db } = setup();
    for (const [user, shop, status] of [[null, account, 401], ['second-owner', account, 403], ['staff', account, 403],
      ['other-owner', 'other-shop', 403], ['personal-owner', 'other-shop', 403]] as const) {
      for (const [path, method] of [[base, 'GET'], [base, 'HEAD'], [base + '/media/' + hash + '.jpg', 'GET'],
        [base + '/media/' + hash + '.jpg', 'HEAD'], [base + '/pots/pots-04', 'PUT']]) {
        const response = await call(path, user, method, method === 'PUT' ? initial : undefined, shop);
        expect(response.status).toBe(status);
        expect(response.headers.get('Cache-Control')).toContain('no-store');
      }
    }
    const photo = await call(base + '/media/' + hash + '.jpg');
    expect(photo.headers.get('Content-Type')).toBe('image/jpeg');
    expect(await photo.text()).toBe('private photo');
    expect((await (await call(base + '/media/' + hash + '.jpg', 'personal-owner', 'HEAD')).text())).toBe('');
    expect((await call('/api/atlas/' + prefix + 'media/' + hash + '.jpg')).status).toBe(404);
    expect((await call('/api/media/' + prefix + 'media/' + hash + '.jpg')).status).not.toBe(200);
    db.sqlite.prepare("UPDATE account_members SET status = 'suspended' WHERE user_id = 'personal-owner'").run();
    expect((await call(base)).status).toBe(403);
    expect(objects.size).toBe(2);
  });

  it('returns reviewed copy and a short clay list only for the linked private Stock row', async () => {
    const { call, db, objects } = setup();
    const id = '31700000-0000-4000-8000-000000000002';
    const other = '31700000-0000-4000-8000-000000000003';
    const insert = db.sqlite.prepare(
      "INSERT INTO products (id, account_id, product_name, type, status, is_public, shown_in_shop) VALUES (?, ?, 'Pot', 'Teaware', 'Draft', 0, 0)"
    );
    insert.run(id, account);
    insert.run(other, account);
    objects.set(prefix + 'stock-draft-links.json', JSON.stringify({ [id]: 'pots-02' }));
    objects.set(prefix + 'board.json', JSON.stringify({
      ...board,
      pots: [{
        id: 'pots-02',
        listing: { description: 'Reviewed description.', form: 'Reviewed form', mark: 'Reviewed mark' },
        comparisonIds: ['clay-hongni', 'clay-zini'],
        clayLead: { label: 'Possible Hongni', note: 'Warm clay. Zhuni is another possibility.' },
      }],
      reference: { entries: [
        { id: 'clay-hongni', kind: 'clay', name: 'Hongni · 红泥' },
        { id: 'clay-zini', kind: 'clay', name: 'Zini · 紫泥' },
        { id: 'clay-zhuni', kind: 'clay', name: 'Zhuni · 朱泥' },
      ] },
    }));
    const path = base + '/draft/' + id;
    const response = await call(path);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(await response.json()).toEqual({
      description: 'Reviewed description.', form: 'Reviewed form', mark: 'Reviewed mark',
      clayChoices: ['Hongni', 'Zhuni'], clayReason: 'Warm clay. Zhuni is another possibility.',
    });
    expect(await (await call(base + '/draft/' + other)).json()).toBeNull();
    expect((await call(path, null)).status).toBe(401);
    expect((await call(path, 'second-owner')).status).toBe(403);
    db.sqlite.prepare("UPDATE products SET status = 'Active', is_public = 1, shown_in_shop = 1 WHERE id = ?").run(id);
    expect(await (await call(path)).json()).toBeNull();
  });

  it('projects only approved board fields and persists independent, revision-checked choices', async () => {
    const { call } = setup();
    expect(await (await call(base)).json()).toEqual({ pots: board.pots, reference: board.reference, version: 1, decisions: {} });
    const put = (id: string, data: typeof initial) => call(base + '/pots/' + id, 'personal-owner', 'PUT', data);
    expect((await put('pots-33', initial)).status).toBe(404);
    expect((await put('pots-04', { ...initial, clay: 'shape-hexagonal' })).status).toBe(400);
    const shape = { ...initial, shape: 'shape-hexagonal', note: 'Six faces' };
    const saves = await Promise.all([put('pots-04', shape), put('pots-04', shape), put('pots-02', { ...initial, clay: 'clay-zini' })]);
    expect(saves.map(s => s.status).sort()).toEqual([200, 200, 409]);
    expect(await (await put('pots-04', { ...initial, revision: 1 })).json()).toEqual({ ...initial, revision: 2 });
    const readback = await (await call(base)).json() as { decisions: Record<string, typeof initial> };
    expect(readback.decisions['pots-04']).toEqual({ ...initial, revision: 2 });
    expect(readback.decisions['pots-02'].clay).toBe('clay-zini');
  });

  it('atomically accepts selected photo replacements, leaves exceptions pending, and makes retries write-free', async () => {
    const { call, objects, failedPuts } = setup();
    const before = { role: 'Front view', sha256: hash, originalSha256: 'b'.repeat(64) };
    const underside = { ...before, role: 'Base / stamp' };
    const after = { ...before, sha256: 'c'.repeat(64) };
    const nextUnderside = { ...underside, sha256: 'd'.repeat(64), originalSha256: 'e'.repeat(64) };
    const priorBoard = JSON.stringify({ ...board, pots: [
      { ...board.pots[0], photos: [before] }, { id: 'pots-33', photos: [underside] },
    ] });
    const id = '0'.repeat(64);
    const state = prefix + 'photo-batches/gallery.json';
    const proposal = prefix + 'photo-batches/proposal.json';
    const routine = { potId: 'pots-04', slot: 0 };
    const exception = { potId: 'pots-33', slot: 0 };
    const changes = [
      { ...routine, before, after },
      { ...exception, before: underside, after: nextUnderside, needsReview: true },
    ];
    const path = base + '/photo-batch';
    objects.set(prefix + 'board.json', priorBoard);
    objects.set(proposal, JSON.stringify({ id, changes }));
    objects.set(prefix + 'media/' + after.sha256 + '.jpg', 'corrected private photo');
    objects.set(prefix + 'media/' + nextUnderside.sha256 + '.jpg', 'other corrected private photo');
    const save = (selections: typeof routine[], batchId = id) => call(path, 'personal-owner', 'PUT', { id: batchId, selections });
    expect((await call(path, null)).status).toBe(401);
    expect((await call(path, 'second-owner')).status).toBe(403);
    expect((await call(path, 'staff', 'PUT', { id, selections: [routine] })).status).toBe(403);
    expect(await (await call(path)).json()).toEqual({ id, changes });
    expect((await save([routine, routine])).status).toBe(400);
    expect((await save([routine], 'f'.repeat(64))).status).toBe(409);
    expect((await save([routine, exception])).status).toBe(503);
    expect(objects.has(state)).toBe(false);
    const decision = { ...initial, shape: 'shape-hexagonal', note: 'Keep this decision' };
    expect((await call(base + '/pots/pots-04', 'personal-owner', 'PUT', decision)).status).toBe(200);
    expect(await (await save([routine])).json()).toEqual({ applied: 1 });
    failedPuts.add(state);
    expect(await (await save([routine])).json()).toEqual({ applied: 0 });
    failedPuts.delete(state);
    expect(objects.get(prefix + 'board.json')).toBe(priorBoard);
    expect(await (await call(path)).json()).toEqual({ id, changes: [changes[1]] });
    const result = await (await call(base)).json() as { pots: { photos: (typeof before)[] }[]; decisions: Record<string, typeof initial> };
    expect(result.pots.map(pot => pot.photos)).toEqual([[after], [underside]]);
    expect(result.decisions['pots-04']).toEqual({ ...decision, revision: 1 });
    objects.set(prefix + 'media/' + nextUnderside.originalSha256 + '.jpg', 'private source');
    expect(await (await save([exception])).json()).toEqual({ applied: 1 });
    expect(await (await call(path)).json()).toEqual({ id, changes: [] });
    expect(await (await save([routine, exception])).json()).toEqual({ applied: 0 });
  });

  it('accepts only distinct known clay rejections compatible with the confirmed clay', async () => {
    const { call } = setup();
    const path = base + '/pots/pots-04';
    for (const rejectedClays of [null, 'clay-zhuni', [42], ['unknown'], ['shape-hexagonal'], ['clay-zhuni', 'clay-zhuni'],
      ['clay-zini', 'clay-zhuni', 'unknown'], ['clay-zini']]) {
      expect((await call(path, 'personal-owner', 'PUT', { ...initial, clay: 'clay-zini', rejectedClays })).status).toBe(400);
    }
    expect(await (await call(base)).json()).toMatchObject({ decisions: {} });
    const valid = { ...initial, clay: 'clay-zini', rejectedClays: ['clay-zhuni'] };
    expect(await (await call(path, 'personal-owner', 'PUT', valid)).json()).toEqual({ ...valid, revision: 1 });
  });

  it('keeps private rejections per pot across legacy saves until confirmed or explicitly cleared', async () => {
    const { call } = setup();
    const put = (id: string, data: unknown) => call(base + '/pots/' + id, 'personal-owner', 'PUT', data);
    const rejectedClays = ['clay-zhuni', 'clay-zini'];
    const saves = await Promise.all([
      put('pots-04', { ...initial, rejectedClays }),
      put('pots-02', { ...initial, rejectedClays: ['clay-zini'] }),
    ]);
    expect(saves.map(s => s.status)).toEqual([200, 200]);
    const shape = { ...initial, revision: 1, shape: 'shape-hexagonal' };
    expect(await (await put('pots-04', shape)).json()).toEqual({ ...shape, revision: 2, rejectedClays });
    expect((await put('pots-04', { ...shape, rejectedClays: [] })).status).toBe(409);
    const confirm = { ...shape, revision: 2, clay: 'clay-zhuni' };
    expect(await (await put('pots-04', confirm)).json()).toEqual({ ...confirm, revision: 3, rejectedClays: ['clay-zini'] });
    const clear = { ...confirm, revision: 3, rejectedClays: [] };
    expect((await put('pots-04', clear)).status).toBe(200);
    expect(await (await call(base)).json()).toMatchObject({ decisions: {
      'pots-04': { ...clear, revision: 4 },
      'pots-02': { rejectedClays: ['clay-zini'], revision: 1 },
    } });
  });
});

const shapes = base + '/shapes';
const shapePrefix = 'owner-review/' + account + '/yixing/shapes/v1/';
const shapeBase = {
  schemaVersion: 1, libraryVersion: 'test-library', forms: [{
    id: 'liufang', chinese: '六方壶', pinyin: 'liùfāng hú', silhouette: 'Faceted or geometric',
    exemplar: { asset: 'assets/old-reference.jpg', imageUrl: 'https://museum.example/old-reference.jpg',
      title: 'Museum six-sided pot', recordUrl: 'https://museum.example/objects/six' },
  }],
};
const jpeg = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAFAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAgP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCfAJJ//9k=';
const example = {
  mode: 'example', formId: 'liufang', title: 'Source teapot', credit: 'Test museum',
  recordUrl: 'https://museum.example/objects/one', imageUrl: 'https://museum.example/photos/one.jpg',
  sourceType: 'Museum or exhibition', tradition: 'Yixing', notes: 'Six faces', photo: jpeg,
};

function shapeSetup() {
  const env = setup();
  env.objects.set(shapePrefix + 'library.json', JSON.stringify(shapeBase));
  env.objects.set(shapePrefix + 'media/old-reference.jpg', 'catalogue reference photo');
  return env;
}

function anotherPhoto(density: number) {
  const bytes = Buffer.from(jpeg, 'base64');
  bytes[15] = density; // JFIF pixel density. Every fixture remains a JPEG.
  return bytes.toString('base64');
}

describe('private Yixing shape library', () => {
  it('keeps the library, media and writes behind the exact owner guard', async () => {
    const { call } = shapeSetup();
    for (const [user, status] of [[null, 401], ['second-owner', 403], ['other-platform-owner', 403]] as const) {
      for (const [path, method] of [[shapes, 'GET'], [shapes, 'HEAD'], [shapes, 'POST'],
        [shapes + '/media/old-reference.jpg', 'GET'], [shapes + '/media/old-reference.jpg', 'HEAD']]) {
        const response = await call(path, user, method, method === 'POST' ? example : undefined);
        expect(response.status).toBe(status);
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
      }
    }
    expect(await (await call(shapes)).json()).toEqual(shapeBase);
    const head = await call(shapes, 'personal-owner', 'HEAD');
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
    const media = shapes + '/media/old-reference.jpg';
    const photo = await call(media);
    expect(photo.headers.get('Content-Type')).toBe('image/jpeg');
    expect(photo.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await photo.text()).toBe('catalogue reference photo');
    expect(await (await call(media, 'personal-owner', 'HEAD')).text()).toBe('');
    expect((await call(shapes + '/media/%2Fetc.jpg')).status).toBe(404);
    expect((await call('/api/atlas/' + shapePrefix + 'media/old-reference.jpg')).status).toBe(404);
    expect((await call('/api/media/' + shapePrefix + 'media/old-reference.jpg')).status).not.toBe(200);
  });

  it('adds a new form and an exemplar to the merged library with pending source review', async () => {
    const { call, objects } = shapeSetup();
    const form = {
      ...example, mode: 'form', chinese: '新方壶', pinyin: 'xīn fāng hú', silhouette: 'Faceted or geometric',
      profile: 'Upright square', notes: 'A source-backed comparison',
    };
    const saved = await call(shapes, 'personal-owner', 'POST', form);
    expect(saved.status).toBe(201);
    const { formId, asset } = await saved.json() as { formId: string; asset: string };
    expect(formId).toBe('xin-fang');
    expect(asset).toMatch(/^assets\/owner-[a-f0-9]{24}\.jpg$/);
    const media = shapes + '/media/' + asset.split('/')[1];
    expect(Buffer.from(await (await call(media)).arrayBuffer())).toEqual(Buffer.from(jpeg, 'base64'));
    expect((await call(media, null)).status).toBe(401);
    expect((await call(shapes, 'personal-owner', 'POST', {
      ...example, formId, title: 'Second example', imageUrl: 'https://museum.example/photos/two.jpg', photo: anotherPhoto(2),
    })).status).toBe(201);
    const merged = await (await call(shapes)).json() as any;
    expect(merged.forms[1]).toMatchObject({
      id: formId, chinese: '新方壶', features: { profile: 'Upright square', foot: 'Open' },
      exemplar: { asset, reviewStatus: 'Owner addition awaiting source review' },
      additionalExemplars: [{ title: 'Second example', reviewStatus: 'Owner addition awaiting source review' }],
    });
    const reserved = await call(shapes, 'personal-owner', 'POST', {
      ...form, chinese: '另一方壶', pinyin: 'add', imageUrl: 'https://museum.example/photos/three.jpg', photo: anotherPhoto(3),
    });
    expect(reserved.status).toBe(201);
    expect(await reserved.json()).toMatchObject({ formId: expect.stringMatching(/^add-[a-f0-9]{8}$/) });
    expect(JSON.parse(objects.get(shapePrefix + 'library.json') as string)).toEqual(shapeBase);
  });

  it('rejects invalid submissions and handles simultaneous duplicates without replacing an addition', async () => {
    const { call } = shapeSetup();
    const post = (overrides: object) => call(shapes, 'personal-owner', 'POST', { ...example, ...overrides });
    for (const change of [
      { photo: '/9j//9k=' }, { recordUrl: 'https://user:secret@museum.example/one' },
      { imageUrl: 'http://museum.example/one.jpg' }, { formId: 'missing' }, { sourceType: 'Unknown source' },
    ]) expect((await post(change)).status).toBe(400);
    expect((await post({ photo: 'a'.repeat(2_100_000) })).status).toBe(413);
    expect((await post({ imageUrl: shapeBase.forms[0].exemplar.imageUrl })).status).toBe(409);
    expect((await post({
      mode: 'form', chinese: '六方壺', pinyin: 'liù fāng hú', silhouette: 'Faceted or geometric',
    })).status).toBe(409);
    const saves = await Promise.all([post({}), post({ title: 'Overlapping retry' }),
      post({ imageUrl: 'https://museum.example/photos/two.jpg', photo: anotherPhoto(3) })]);
    expect(saves.map(response => response.status).sort()).toEqual([201, 201, 409]);
    expect((await post({ imageUrl: 'https://museum.example/photos/alternate.jpg' })).status).toBe(409);
    const merged = await (await call(shapes)).json() as any;
    expect(merged.forms[0].additionalExemplars).toHaveLength(2);
  });

  it('keeps a staged JPEG out of reads until a failed append can be retried', async () => {
    const { call, failedPuts, objects } = shapeSetup();
    const additionsKey = shapePrefix + 'additions.json';
    failedPuts.add(additionsKey);
    expect((await call(shapes, 'personal-owner', 'POST', example)).status).toBe(503);
    expect(await (await call(shapes)).json()).toEqual(shapeBase);
    const staged = [...objects.keys()].find(key => key.startsWith(shapePrefix + 'media/owner-'));
    expect(staged).toBeDefined();
    const media = shapes + '/media/' + staged!.split('/').pop();
    expect((await call(media)).status).toBe(404);
    failedPuts.delete(additionsKey);
    expect((await call(shapes, 'personal-owner', 'POST', example)).status).toBe(201);
    expect((await call(media)).status).toBe(200);
  });
});

describe('shape evidence verdicts for an individual pot', () => {
  const potPath = base + '/pots/pots-04';
  const verdictPath = potPath + '/shape-verdict';
  const match = { formId: 'liufang', asset: shapeBase.forms[0].exemplar.asset };
  const evidence = { ...match, chinese: '六方壶', pinyin: 'liùfāng hú',
    title: 'Museum six-sided pot', recordUrl: 'https://museum.example/objects/six' };

  it('pins source evidence behind the exact owner guard and preserves independent review fields', async () => {
    const { call, objects } = shapeSetup();
    const input = { ...match, action: 'confirm', revision: 1, chinese: 'Forged label', title: 'Forged title' };
    for (const [user, status] of [[null, 401], ['second-owner', 403], ['other-platform-owner', 403], ['staff', 403]] as const) {
      const denied = await call(verdictPath, user, 'PUT', input);
      expect(denied.status).toBe(status);
      expect(denied.headers.get('Cache-Control')).toContain('no-store');
    }
    const stored = { ...initial, clay: 'clay-zini', shape: 'shape-hexagonal', note: 'A private note', rejectedClays: ['clay-zhuni'] };
    const forged = { ...stored, confirmedShape: { ...evidence, title: 'Forged title' }, rejectedShapes: { liufang: evidence } };
    expect(await (await call(potPath, 'personal-owner', 'PUT', forged)).json()).toEqual({ ...stored, revision: 1 });
    const result = await call(verdictPath, 'personal-owner', 'PUT', input);
    expect(result.status).toBe(200);
    expect(result.headers.get('Cache-Control')).toContain('no-store');
    expect(await result.json()).toEqual({ ...stored, revision: 2, confirmedShape: { ...evidence, verdict: 'confirmed' } });
    expect((await call(verdictPath, 'personal-owner', 'PUT', input)).status).toBe(409);
    expect((await call(potPath, 'personal-owner', 'PUT', { ...stored, revision: 1 })).status).toBe(409);
    const changed = { ...stored, revision: 2, note: 'Updated independently', confirmedShape: null, rejectedShapes: {} };
    expect(await (await call(potPath, 'personal-owner', 'PUT', changed)).json()).toEqual({
      ...stored, note: changed.note, revision: 3, confirmedShape: { ...evidence, verdict: 'confirmed' },
    });

    // The saved title and label come from the moment of review.
    const original = shapeBase.forms[0];
    objects.set(shapePrefix + 'library.json', JSON.stringify({ ...shapeBase, forms: [{
      ...original, chinese: '六方新名', exemplar: { ...original.exemplar, title: 'Renamed source' },
    }] }));
    expect(await (await call(base)).json()).toMatchObject({
      decisions: { 'pots-04': { revision: 3, confirmedShape: { ...evidence, verdict: 'confirmed' } } },
    });
    const other = await (await call(base)).json() as { decisions: Record<string, unknown> };
    expect(other.decisions['pots-02']).toBeUndefined();
  });

  it('verifies additions and exact exemplar membership, and withdraws a retired source without touching another form', async () => {
    const { call, objects } = shapeSetup();
    const added = await call(shapes, 'personal-owner', 'POST', {
      ...example, mode: 'form', chinese: '新方壶', pinyin: 'xīn fāng hú', silhouette: 'Faceted or geometric',
    });
    expect(added.status).toBe(201);
    const contributed = await added.json() as { formId: string; asset: string };
    const put = (data: unknown, path = verdictPath) => call(path, 'personal-owner', 'PUT', data);
    expect((await put({ ...match, action: 'confirm', revision: 0 }, base + '/pots/pots-99/shape-verdict')).status).toBe(404);
    expect((await put({ ...match, asset: contributed.asset, action: 'confirm', revision: 0 })).status).toBe(400);
    expect((await put({ ...match, action: 'pick', revision: 0 })).status).toBe(400);
    expect(await (await put({ ...match, action: 'reject', revision: 0 })).json()).toEqual({
      ...initial, revision: 1, rejectedShapes: { liufang: { ...evidence, verdict: 'rejected' } },
    });
    expect(await (await put({ ...match, action: 'confirm', revision: 1 })).json()).toEqual({
      ...initial, revision: 2, confirmedShape: { ...evidence, verdict: 'confirmed' },
    });
    expect(await (await put({ ...contributed, action: 'confirm', revision: 2 })).json()).toMatchObject({
      revision: 3, confirmedShape: { ...contributed, verdict: 'confirmed', title: example.title, recordUrl: example.recordUrl },
    });
    expect(await (await put({ ...match, action: 'reject', revision: 3 })).json()).toMatchObject({
      revision: 4, confirmedShape: { ...contributed, verdict: 'confirmed' }, rejectedShapes: { liufang: { ...evidence, verdict: 'rejected' } },
    });
    const opposite = await (await put({ ...contributed, action: 'reject', revision: 4 })).json();
    expect(opposite).not.toHaveProperty('confirmedShape');
    expect(opposite).toMatchObject({ revision: 5, rejectedShapes: {
      liufang: { verdict: 'rejected' }, [contributed.formId]: { verdict: 'rejected' },
    } });

    objects.delete(shapePrefix + 'additions.json');
    expect(await (await put({ ...contributed, action: 'withdraw', revision: 5 })).json()).toEqual({
      ...initial, revision: 6, rejectedShapes: { liufang: { ...evidence, verdict: 'rejected' } },
    });
    expect(await (await put({ ...match, action: 'withdraw', revision: 6 })).json()).toEqual({ ...initial, revision: 7 });
    expect(await (await call(base)).json()).toMatchObject({ decisions: { 'pots-04': { ...initial, revision: 7 } } });
  });

  it('allows one shape or ordinary save when both use the same revision', async () => {
    const { call } = shapeSetup();
    const saves = await Promise.all([
      call(verdictPath, 'personal-owner', 'PUT', { ...match, action: 'confirm', revision: 0 }),
      call(potPath, 'personal-owner', 'PUT', { ...initial, note: 'Concurrent note' }),
    ]);
    expect(saves.map(response => response.status).sort()).toEqual([200, 409]);
  });
});
