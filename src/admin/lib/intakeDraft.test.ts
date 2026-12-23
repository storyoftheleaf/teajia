import { describe, expect, it } from 'vitest';
import { hydrateIntakeItems, intakeStorageKey, readIntakeSnapshot, resumableIntake } from './intakeDraft';
describe('intake draft recovery',()=>{
 it('restores canonical capture facts without treating ordered grams as arrived',()=>{
  const items=hydrateIntakeItems({batch:{id:'draft'},items:[{id:'row',source_id:'source',review_state:'pending',name:'Tea',parsed_data:{type:'Oolong',lineCost:40,currency:'USD',totalQuantityGrams:100,disposition:'in_transit',vendorResolution:{kind:'new',vendorName:'Lin'}}}]} as never);
  expect(items[0]).toMatchObject({id:'row',givenName:'Tea',type:'Oolong',costAmount:40,costCurrency:'USD',quantityPurchased:100,stockGrams:0,vendor:'Lin'});
 });
 it('does not reimport already accepted rows and keeps account recovery keys separate',()=>{
  expect(hydrateIntakeItems({batch:{id:'draft'},items:[{review_state:'accepted'}]} as never)).toEqual([]);
  expect(intakeStorageKey('a','user','draft')).not.toBe(intakeStorageKey('b','user','draft'));
  expect(readIntakeSnapshot({version:1})).toBeNull();
 });
 it('distinguishes an automatic placeholder from spreadsheet work and unfinished follow-ups', () => {
  const state = { version: 1, savedAt: 1, items: [], sources: [], pendingPurchaseRecords: [] };
  const detail = {
    batch: { id: 'intake', title: 'Intake', journey_id: null, visit_id: null, review_state: 'pending' as const,
      analysis_state: 'not_started' as const, intake_state: state },
    items: [], sources: [], groups: [],
  };
  expect(resumableIntake(detail, null)).toBeNull();
  const saved = readIntakeSnapshot({ ...state, savedAt: 2, sources: [{ name: 'harvest.csv' }], items: [{}, {}] });
  expect(resumableIntake(detail, saved)).toEqual({ id: 'intake', name: 'harvest.csv', summary: '2 items' });
  for (const changes of [{ shippingTotal: 30 }, { pendingPurchaseRecords: [{}] }, { stockCommitted: true }, { correctionImportId: 'redo' }]) {
    expect(resumableIntake(detail, readIntakeSnapshot({ ...state, ...changes, savedAt: 2 }))).not.toBeNull();
  }
  expect(resumableIntake({ ...detail, batch: { ...detail.batch, analysis_state: 'failed' } }, null)).not.toBeNull();
 });
});
