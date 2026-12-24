import { describe, expect, it } from 'vitest';
import { readSpokenCount } from './spokenCount';

const places = [{ id: 's', name: 'The shop' }, { id: 'h', name: "Adrian's house" }];
const grams = (text: string) => {
  const read = readSpokenCount(text, 'g', places);
  return read.ok ? Object.fromEntries(read.amounts.map(one => [one.placeId ?? 'here', one.amount])) : read.reason;
};

describe('a count read the way it is said', () => {
  it.each([
    ['230 grams', 230], ['230', 230], ['1,230 grams.', 1230], ['There are 357g of this one.', 357],
    ['Two hundred and thirty grams.', 230], ['two thirty', 230], ['a hundred and fifteen grams', 115], ['one thousand four hundred and eighty five', 1485],
    ['1.2 kilos', 1200], ['half a kilo', 500], ['one kilo two hundred', 1200],
    ['Three cakes of 357 grams', 1071], ['3 x 250 grams', 750], ['four tins at 92 grams each', 368],
    ['three cakes, 357 grams each', 1071], ['This one is 115 grams', 115], ['250 and 180 grams', 430], ['1000 plus 485', 1485], ['219 + 300 + 300 g', 819],
    ['The 2007 cake, 357 grams', 357], ['V1 T3 is 462 grams', 462],
    ['230 grams, no wait, 240 grams', 240], ['None left.', 0], ['Zero', 0], ['this one is empty', 0],
  ])('%s', (text, amount) => { expect(grams(text)).toEqual({ here: amount }); });

  it('puts each amount at its place, whichever is said first', () => {
    expect(grams('230 grams in the shop and 140 at the house')).toEqual({ s: 230, h: 140 });
    expect(grams('In the shop 230 grams, and at home 140 grams')).toEqual({ s: 230, h: 140 });
    expect(grams('two bags of 250 grams at the shop')).toEqual({ s: 500 });
  });

  it('reads fractions, and the weight said before how many', () => {
    for (const [text, amount] of [['one and a half kilos', 1500], ['a kilo and a half', 1500], ['a kilo', 1000], ['point five kilos', 500], ['1,5 kg', 1500], ['250g x 3', 750], ['357 grams times 3', 1071]] as const) {
      expect(grams(text)).toEqual({ here: amount });
    }
    expect(grams('230 grams, sorry, one more thing')).toEqual({ here: 230 });
  });

  it('keeps none at its own place', () => {
    expect(grams('none in the shop, 140 at the house')).toEqual({ s: 0, h: 140 });
    expect(grams('230 in the shop and nothing at home')).toEqual({ s: 230, h: 0 });
  });

  it('asks rather than guesses', () => {
    for (const text of ['two cakes and 120 grams', 'three and a half cakes of 357', '357 g, 3 cakes', 'between 200 and 250', 'I drank 5 grams so 225 left', '230 grams, 230 grams']) {
      expect(typeof grams(text)).toBe('string');
    }
    expect(readSpokenCount('one set of six cups', 'unit').ok).toBe(false);
    expect(grams('This is lovely')).toMatch(/No weight heard/);
    expect(grams('two bags')).toMatch(/No weight heard/);
    expect(grams('230 140')).toMatch(/Two numbers/);
  });

  it('counts pieces for teaware', () => {
    expect(readSpokenCount('Six cups', 'unit')).toMatchObject({ ok: true, amounts: [{ amount: 6 }] });
    expect(readSpokenCount('one', 'unit')).toMatchObject({ ok: true, amounts: [{ amount: 1 }] });
    expect(readSpokenCount('2.5', 'unit').ok).toBe(false);
  });

  it('knows a plain count from a story worth keeping', () => {
    expect(readSpokenCount("There's 230 grams in the shop and 140 at the house", 'g', places).talk).toBe(false);
    expect(readSpokenCount('230 grams, this smells like honey and old wood, lovely in autumn', 'g', places).talk).toBe(true);
  });
});
