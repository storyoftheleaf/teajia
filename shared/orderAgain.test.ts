import { describe, expect, it } from 'vitest';
import { moreOfTeaMessage, sameOrderMessage } from './orderAgain';

describe('the words that order again', () => {
  it('lists the whole order, tea by weight and teaware by the piece', () => {
    expect(sameOrderMessage('Teajia', 'TJB-00031', [{ name: 'Y562', quantity: 100, unit: 'g' }, { name: 'White Porcelain Cup', quantity: 1, unit: 'unit' }]))
      .toBe("Hi Teajia, I'd like the same as my order TJB-00031:\n- Y562, 100 g\n- White Porcelain Cup, 1 piece");
  });
  it('asks for more of one tea, or whether there is any left', () => {
    const tea = { name: 'Y562', quantity: 50, unit: 'g' } as const;
    expect(moreOfTeaMessage(null, 'TJB-00031', tea, { price: '$14' })).toBe("Hi Teajia, I'd like 50 g more of Y562, $14. I had it on order TJB-00031.");
    expect(moreOfTeaMessage(null, 'TJB-00031', tea, { soldOut: true })).toBe('Hi Teajia, I bought Y562 on order TJB-00031. Do you have more of it?');
  });
});
