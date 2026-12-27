import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { oldPieceLine } from '../../../lib/oldPieceWords';
import { OLD_PRESSED_TEAS } from '../../../lib/oldPressedTea';
import { GENERATED_ENTRIES } from '../../../wisdom/reference/generatedEntries';
import { AlcoveComposedEntry } from './AlcoveComposedEntry';

const page = (id: string, form: string, pieceWeightG?: number) => renderToStaticMarkup(
  <AlcoveComposedEntry entry={GENERATED_ENTRIES[id]} claims={[]} pieceLine={oldPieceLine({ id, form, pieceWeightG })} />,
);

describe('the weight line on a really old pressed tea', () => {
  it('says the whole and the half where the piece is weighed, and only that it is approximate where it is not', () => {
    const brick = page('262a3bcf-51b7-4e50-bac0-2f003e2d93c8', 'Brick', 240);
    expect(brick).toContain('A whole brick is about 240 grams, and a half is about 120.');
    expect(brick).toContain('How we sell old bricks and cakes');
    expect(page('4f910dce-bd4c-4a7c-b030-d391ee2f6707', 'Brick')).toContain('its weights are approximate.');
    expect(page('dac9d851-44ca-4789-b561-01bc3dc9a6ae', 'Tuo', 5)).not.toContain('The weight');
  });

  it('has a written page to stand on for every tea it names', () => {
    expect([...OLD_PRESSED_TEAS].filter(id => !GENERATED_ENTRIES[id])).toEqual([]);
  });
});
