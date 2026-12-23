import { describe, expect, it } from 'vitest';
import { SqliteD1, seedIdentity, signedToken } from './helpers/sqliteD1';
import worker from '../src/index';
import { prepareCompassSampleWrite, prepareSampleLifecycleSync } from '../src/curateSampleBridge';
import { curateIntakeTools } from '../src/mcpTools/curateIntake';
const scope = { accountId: 'a', userId: 'owner' };
function setup(shape: 'schema' | 'migrations' = 'schema') {
  const db = new SqliteD1(shape);
  seedIdentity(db, { accountId: 'a', userId: 'owner' });
  seedIdentity(db, { accountId: 'b', userId: 'other' });
  db.sqlite.prepare("INSERT INTO customers (id, account_id, name, tags) VALUES ('vendor','a','Vendor','[\"vendor\"]')").run();
  return db;
}
const entry = (id = 'tea') => ({ id, account_id: 'a', user_id: 'owner', name: id, vendor_id: 'vendor', vendor_name: 'Vendor', sample_state: 'requested', photos: '["https://media.teajia.co/tea.jpg"]' });
function insert(db: SqliteD1, e = entry()) { db.sqlite.prepare('INSERT INTO tea_compass_entries (id,account_id,user_id,name,vendor_id,sample_state) VALUES (?,?,?,?,?,?)').run(e.id,e.account_id,e.user_id,e.name,e.vendor_id,e.sample_state); }
const readSample = (db: SqliteD1) => db.sqlite.prepare('SELECT * FROM tea_samples ORDER BY id').get() as any;
async function bridge(db: SqliteD1, e = entry(), input: Record<string, any> = {}) {
  const out = await prepareCompassSampleWrite(db as any, scope, e, { entryId: e.id, ...input });
  db.batch(out.statements as any); return out;
}
describe('Curate sample bridge on stored SQL', () => {
  it.each([
    ['customer-gifted', undefined, null],
    ['event', 'vendor', 0],
    ['panel', 'vendor', 9.375],
  ] as const)('keeps a Quick Add tea and its one portion in the selected %s batch across saves', async (purpose, vendor, grams) => {
    const db = setup('migrations');
    try {
      const token = await signedToken('test-secret', { sub: 'owner', email: 'owner@test.dev', active_account_id: 'a' });
      async function post(path: string, body: unknown, expectedStatus = 200) {
        const response = await worker.fetch(new Request('https://worker.test/api/' + path, {
          method: 'POST', body: JSON.stringify(body),
          headers: { Authorization: `Bearer ${token}`, 'X-Teajia-Account': 'a', 'Content-Type': 'application/json' },
        }), { DB: db as any, JWT_SECRET: 'test-secret' } as any);
        const result = await response.json();
        expect(response.status, JSON.stringify(result)).toBe(expectedStatus);
        return result;
      }
      await post('admin/sample-sets', { id: 'batch', purpose, source_id: vendor }, 201);
      const tea = { id: 'tea', name: 'Oolong', vendor_id: vendor, sample_state: 'received', sample_set_id: 'batch' };
      await post('compass/sync', { entries: [tea] });
      const portion = readSample(db);
      expect(portion).toMatchObject({ set_id: 'batch', compass_entry_id: 'tea', grams_known: 0 });
      const link = { set_id: 'batch', compass_entry_id: 'tea', status: 'untasted' };
      await post('admin/samples', { ...link, id: 'browser', grams: grams ?? undefined }, 201);
      expect(await post('admin/samples', { ...link, id: 'retry' }, 201))
        .toMatchObject({ id: portion.id, set_id: 'batch', grams, grams_known: grams !== null });
      await post('compass/sync', { entries: [tea] });
      await post('compass/sync', { entries: [{ id: 'tea', name: 'Spring Oolong' }] });
      expect(db.sqlite.prepare('SELECT id,purpose FROM tea_sample_sets').all()).toEqual([{ id: 'batch', purpose }]);
      expect(db.sqlite.prepare('SELECT sample_set_id FROM tea_compass_entries').get()).toEqual({ sample_set_id: 'batch' });
      expect(db.sqlite.prepare('SELECT id,set_id,name,CASE WHEN grams_known THEN grams END AS weight FROM tea_samples').all())
        .toEqual([{ id: portion.id, set_id: 'batch', name: 'Spring Oolong', weight: grams }]);
      expect(db.sqlite.prepare("SELECT DISTINCT entity_type,entity_id FROM curate_mutation_records WHERE account_id='a' ORDER BY entity_type").all())
        .toEqual([
          { entity_type: 'sample', entity_id: portion.id },
          { entity_type: 'sample_set', entity_id: 'batch' },
          { entity_type: 'tea', entity_id: 'tea' },
        ]);
    } finally { db.close(); }
  });
  it('does not move an existing sourcing portion into a different operational batch', async () => {
    const db = setup(); insert(db);
    await bridge(db, entry(), { state: 'received', grams: 17 });
    const before = readSample(db);
    db.exec("INSERT INTO tea_sample_sets (id, account_id, source_id, purpose) VALUES ('panel', 'a', 'vendor', 'panel')");
    await expect(bridge(db, entry(), { preferredSetId: 'panel', state: 'received', grams: 0 })).rejects.toThrow(/set|batch/i);
    expect(db.sqlite.prepare('SELECT * FROM tea_samples').all()).toEqual([before]);
  });
  it('updates only the saved portion and refuses ambiguous or archived links without falling back to sourcing', async () => {
    const db = setup(); insert(db);
    await bridge(db, entry(), { state: 'received', grams: 17 });
    const sourcing = readSample(db);
    db.exec(`INSERT INTO tea_sample_sets (id, account_id, source_id, purpose) VALUES ('panel', 'a', 'vendor', 'panel');
      INSERT INTO tea_samples (id, account_id, user_id, source_id, compass_entry_id, set_id, grams, status)
        VALUES ('portion', 'a', 'owner', 'vendor', 'tea', 'panel', 2, 'favorite');
      UPDATE tea_compass_entries SET sample_set_id = 'panel' WHERE id = 'tea'`);
    await expect(bridge(db, entry(), { preferredSampleId: sourcing.id, grams: 0 })).rejects.toThrow(/link/);
    const write = await bridge(db, entry(), { preferredSampleId: 'local', grams: 3.5 });
    expect(write).toMatchObject({ setId: 'panel', sampleId: 'portion' });
    expect(db.sqlite.prepare("SELECT grams,status FROM tea_samples WHERE id='portion'").get()).toEqual({ grams: 3.5, status: 'favorite' });
    db.exec(`INSERT INTO tea_samples (id, account_id, user_id, source_id, compass_entry_id, set_id)
      VALUES ('ambiguous', 'a', 'owner', 'vendor', 'tea', 'panel')`);
    await expect(bridge(db, entry(), { grams: 12 })).rejects.toThrow(/portion/);
    db.exec("UPDATE tea_samples SET archived_at = 'yesterday' WHERE set_id = 'panel'");
    await expect(bridge(db, entry(), { grams: 12 })).rejects.toThrow(/portion/);
    expect(db.sqlite.prepare('SELECT * FROM tea_samples WHERE archived_at IS NULL').all()).toEqual([sourcing]);
  });
  it('rejects foreign, archived, vendor-mismatched and non-Quick Add batches on new teas', async () => {
    const db = setup();
    db.exec(`INSERT INTO tea_sample_sets (id, account_id, source_id, purpose, archived) VALUES
      ('foreign', 'b', 'vendor', 'panel', 0), ('closed', 'a', 'vendor', 'event', 1),
      ('mismatch', 'a', NULL, 'customer-gifted', 0), ('request', 'a', 'vendor', 'customer-request', 0),
      ('unknown', 'a', 'vendor', 'anything', 0)`);
    for (const preferredSetId of ['foreign', 'closed', 'mismatch', 'request', 'unknown']) {
      await expect(bridge(db, entry(), { preferredSetId, state: 'received' })).rejects.toThrow(/account\/vendor/);
    }
    expect(readSample(db)).toBeUndefined();
  });
  it.each(['schema','migrations'] as const)('creates linked portions on %s with vendor and explicit zero grams while source photos stay private', async shape => {
    const db = setup(shape); insert(db); await bridge(db, entry(), { state: 'received', grams: 0 });
    expect(readSample(db)).toMatchObject({ compass_entry_id: 'tea', source_id: 'vendor', status: 'received', grams: 0, photos: '[]' });
    expect(db.sqlite.prepare("SELECT sample_state,sample_set_id FROM tea_compass_entries WHERE id='tea'").get()).toMatchObject({ sample_state: 'received', sample_set_id: readSample(db).set_id });
  });
  it('simultaneously prepared writes and retries create one sample and vendor batch', async () => {
    const db = setup(); insert(db);
    const writes = await Promise.all([1,2,3].map(() => prepareCompassSampleWrite(db as any, scope, entry(), { entryId: 'tea' })));
    for (const w of writes) db.batch(w.statements as any);
    await bridge(db); insert(db,entry('tea2')); await bridge(db,entry('tea2'));
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM tea_samples').get()).toMatchObject({ n: 2 });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM tea_sample_sets').get()).toMatchObject({ n: 1 });
    expect(readSample(db).grams).toBe(10);
  });
  it('preserves received/tasted and richer shelf choices on repeated sample markers', async () => {
    const db = setup(); insert(db); await bridge(db,entry(),{state:'received',grams:15}); await bridge(db);
    expect(readSample(db)).toMatchObject({status:'received',grams:15});
    db.sqlite.prepare("UPDATE tea_samples SET status='favorite'").run();
    await bridge(db,entry(),{state:'tasted'});
    expect(readSample(db).status).toBe('favorite');
    expect(db.sqlite.prepare("SELECT sample_state FROM tea_compass_entries WHERE id='tea'").get()).toMatchObject({sample_state:'tasted'});
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM tea_sample_tastings').get()).toMatchObject({n:0});
  });
  it('creates a new generation after archive without modifying history', async () => {
    const db=setup(); insert(db); const first=await bridge(db);
    db.sqlite.prepare('UPDATE tea_sample_sets SET archived=1 WHERE id=?').run(first.setId);
    const second=await bridge(db); expect(second.setId).not.toBe(first.setId); expect(second.sampleId).not.toBe(first.sampleId);
    await bridge(db); expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM tea_samples').get()).toMatchObject({n:2});
  });
  it('rejects foreign owner, vendor, product and set links and invalid grams', async () => {
    const db=setup(); insert(db);
    await expect(prepareCompassSampleWrite(db as any,{...scope,userId:'other'},entry(),{entryId:'tea'})).rejects.toThrow(/owner/);
    await expect(bridge(db,{...entry(),vendor_id:'missing'})).rejects.toThrow(/vendor/);
    await expect(bridge(db,{...entry(),draft_product_id:'missing'} as any)).rejects.toThrow(/product/);
    await expect(bridge(db,entry(),{preferredSetId:'missing'})).rejects.toThrow(/set/);
    await expect(bridge(db,entry(),{grams:NaN})).rejects.toThrow(/grams/);
  });
  it.each([true, false])('unrelated unassigned archives leave generated IDs unchanged (known vendor: %s)', async knownVendor => {
    const db = setup();
    const target = knownVendor ? entry() : { ...entry(), vendor_id: null, vendor_name: null };
    insert(db, target as any);
    const before = await prepareCompassSampleWrite(db as any, scope, target, { entryId: target.id });
    db.sqlite.prepare("INSERT INTO tea_sample_sets (id, account_id, source_id, archived) VALUES ('curate-set-unrelated', 'a', NULL, 1)").run();
    db.sqlite.prepare("INSERT INTO tea_samples (id, account_id, set_id, compass_entry_id) VALUES ('unrelated-sample', 'a', 'curate-set-unrelated', 'unrelated-tea')").run();
    const after = await prepareCompassSampleWrite(db as any, scope, target, { entryId: target.id });
    expect(after.setId).toBe(before.setId);
    expect(after.sampleId).toBe(before.sampleId);
  });
  it('an unassigned tea gets a new generation only after its own batch is archived', async () => {
    const db = setup();
    const target = { ...entry(), vendor_id: null, vendor_name: null };
    insert(db, target as any);
    const first = await bridge(db, target as any);
    db.sqlite.prepare('UPDATE tea_sample_sets SET archived = 1 WHERE id = ?').run(first.setId);
    const next = await bridge(db, target as any);
    expect(next.setId).not.toBe(first.setId);
    expect(next.sampleId).not.toBe(first.sampleId);
  });
  it.each(['set', 'sample', 'entry'] as const)('fails closed on a generated %s identity occupied by a foreign row', async kind => {
    const db = setup();
    insert(db);
    const original = await bridge(db);
    if (kind === 'set') db.sqlite.prepare('UPDATE tea_sample_sets SET account_id = ? WHERE id = ?').run('b', original.setId);
    if (kind === 'sample') db.sqlite.prepare('UPDATE tea_samples SET account_id = ? WHERE id = ?').run('b', original.sampleId);
    if (kind === 'entry') {
      insert(db, entry('other-tea'));
      db.sqlite.prepare('UPDATE tea_samples SET compass_entry_id = ? WHERE id = ?').run('other-tea', original.sampleId);
    }
    await expect(bridge(db)).rejects.toThrow(/identity conflicts/);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM tea_samples').get()).toMatchObject({ n: 1 });
  });
  it('refuses preferred sets for a different vendor or an unassigned vendor', async () => {
    const db = setup();
    insert(db);
    db.sqlite.prepare("INSERT INTO tea_sample_sets (id, account_id, source_id) VALUES ('wrong', 'a', 'another-vendor'), ('unassigned', 'a', NULL)").run();
    for (const preferredSetId of ['wrong', 'unassigned']) {
      await expect(bridge(db, entry(), { preferredSetId })).rejects.toThrow(/account\/vendor/);
    }
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM tea_samples').get()).toMatchObject({ n: 0 });
  });
  it('executes shelf relink and state sync in one batch without crossing account boundaries', async () => {
    const db=setup(); insert(db); insert(db,entry('tea2')); await bridge(db); const sample=readSample(db);
    const sync=await prepareSampleLifecycleSync(db as any,'a',{sampleId:sample.id,status:'received'});
    db.batch([db.prepare('UPDATE tea_samples SET compass_entry_id=?,status=? WHERE id=?').bind('tea2','received',sample.id),...sync] as any);
    expect(db.sqlite.prepare("SELECT sample_state FROM tea_compass_entries WHERE id='tea2'").get()).toMatchObject({sample_state:'received'});
    await expect(prepareSampleLifecycleSync(db as any,'b',{sampleId:sample.id,status:'tasted'})).rejects.toThrow(/account/);
  });
});
describe('agent inputs stay previewed and confirmed', () => {
  const auth={...scope,userEmail:'owner@test.dev',tokenId:'token',creatorTier:'account_owner'} as any;
  async function confirm(db: SqliteD1, name:string,args:any) {
    const handler=curateIntakeTools.handlers[name]; const preview=await handler({DB:db} as any,auth,args) as any;
    await handler({DB:db} as any,auth,{...args,confirm:preview.confirmation_token}); return preview;
  }
  it('previews unmeasured default grams and writes photos with explicit append/replace semantics', async () => {
    const db=setup(); const preview=await confirm(db,'curate_add_tea',{name:'tea',sample_state:'received',vendor_id:'vendor',photos:['https://media.teajia.co/one.jpg']});
    expect(JSON.stringify(preview)).toContain('not measured'); const tea=db.sqlite.prepare('SELECT id FROM tea_compass_entries').get() as any;
    await confirm(db,'curate_update_tea',{tea_id:tea.id,photos:['https://media.teajia.co/two.jpg'],sample_grams:0});
    const source = () => db.sqlite.prepare('SELECT photos FROM tea_compass_entries WHERE id=?').get(tea.id) as { photos: string };
    expect(JSON.parse(source().photos)).toHaveLength(2);
    expect(readSample(db)).toMatchObject({ grams: 0, photos: '[]' });
    await confirm(db,'curate_update_tea',{tea_id:tea.id,photos:[],photos_mode:'replace'});
    expect(source().photos).toBe('[]');
  });
  it('refuses non-hosted photos before issuing a mutation', async () => {
    const db=setup(); await expect(curateIntakeTools.handlers.curate_add_tea({DB:db} as any,auth,{name:'tea',photos:['data:image/png;base64,x']})).rejects.toThrow(/HTTPS/);
  });
});
