import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../../../lib/api';
import { sendFairShots } from './fairSender';
import { fairShots, loadFairDay, newFairDay, saveFairDay, takeCode, type FairDay } from './fairStore';

vi.mock('../../../lib/api', () => ({ api: { curateImports: { analyze: vi.fn(), get: vi.fn() } } }));

const shop = 'first';
const other = 'second';
const result: Awaited<ReturnType<typeof api.curateImports.get>> = {
  batch: { id: 'a', title: 'Tea fair', review_state: 'reviewing', journey_id: 'journey', visit_id: null, analysis_state: 'complete' },
  sources: [], items: [], groups: [],
};
function seed(reading: 'none' | 'asked' = 'none') {
  const day: FairDay = {
    ...newFairDay(), journeyId: 'journey', kind: 'W', maker: 3,
    makers: {
      1: { n: 1, closed: true, importId: 'a', reading },
      2: { n: 2, closed: true, importId: 'b', reading: 'none' },
      3: { n: 3, closed: false, reading: 'none' },
    },
  };
  saveFairDay(shop, day);
  vi.spyOn(fairShots, 'list').mockResolvedValue([1, 2].map(maker => ({
    id: String(maker), accountId: shop, fairId: day.fairId, maker, kind: 'card', createdAt: 1, sent: true,
  })));
  vi.mocked(api.curateImports.analyze).mockResolvedValue({ ...result, batch: { ...result.batch, id: 'b' } });
}

beforeEach(() => {
  const local = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => local.get(key) ?? null,
    setItem: (key: string, text: string) => local.set(key, text),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it('keeps a delayed analysis with its original fair and stops before sending the next maker under another shop', async () => {
  seed();
  const second = newFairDay();
  saveFairDay(other, second);
  let active = shop;
  let respond!: () => void;
  vi.mocked(api.curateImports.analyze).mockImplementationOnce(() => new Promise(resolve => {
    respond = () => resolve(result);
  }));
  const sending = sendFairShots(shop, () => {}, () => active === shop);
  await vi.waitFor(() => expect(loadFairDay(shop)?.makers[1].reading).toBe('asked'));
  saveFairDay(shop, takeCode(loadFairDay(shop)!).day);
  active = other;
  respond();
  await sending;
  expect(loadFairDay(shop)).toMatchObject({ next: { W: 2 }, makers: { 1: { reading: 'done' }, 2: { reading: 'none' } } });
  expect(loadFairDay(other)).toEqual(second);
  expect(api.curateImports.analyze).toHaveBeenCalledTimes(1);
});

it('checks an interrupted reading after reload without asking for a second analysis', async () => {
  seed('asked');
  vi.mocked(api.curateImports.get).mockResolvedValueOnce(result);
  await sendFairShots(shop, () => {}, () => true);
  expect(loadFairDay(shop)?.makers[1].reading).toBe('done');
  expect(api.curateImports.analyze).toHaveBeenCalledWith('b');
  expect(api.curateImports.analyze).toHaveBeenCalledTimes(1);
});

it('gives an interrupted analysis time to finish, then makes a stalled one retryable without resubmitting', async () => {
  seed('asked');
  const day = loadFairDay(shop)!;
  day.makers[1].askedAt = Date.now();
  day.makers[2].reading = 'done';
  saveFairDay(shop, day);
  vi.mocked(api.curateImports.get).mockResolvedValue({
    ...result, batch: { ...result.batch, analysis_state: 'analyzing' },
  });
  await sendFairShots(shop, () => {}, () => true);
  expect(loadFairDay(shop)?.makers[1].reading).toBe('asked');
  day.makers[1].askedAt -= 180_000;
  saveFairDay(shop, day);
  await sendFairShots(shop, () => {}, () => true);
  expect(loadFairDay(shop)?.makers[1].reading).toBe('failed');
  expect(api.curateImports.analyze).not.toHaveBeenCalled();
});

it.each(['removal', 'new fair', 'a newer request', 'a different import'])('ignores an old reply after %s', async change => {
  seed();
  let expected!: FairDay;
  vi.mocked(api.curateImports.analyze).mockImplementationOnce(async () => {
    expected = change === 'new fair' ? newFairDay() : loadFairDay(shop)!;
    if (change === 'removal') expected.makers[1].removed = true;
    if (change === 'a newer request') expected.makers[1].askedAt! += 1;
    if (change === 'a different import') expected.makers[1].importId = 'replacement';
    saveFairDay(shop, expected);
    return result;
  });
  await sendFairShots(shop, () => {}, () => true);
  expect(loadFairDay(shop)?.makers[1]).toEqual(expected.makers[1]);
  expect(loadFairDay(shop)?.fairId).toBe(expected.fairId);
});
