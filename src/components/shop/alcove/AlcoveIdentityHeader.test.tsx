import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { InventoryItem } from '../../../types';
import { AlcoveIdentityHeader } from './AlcoveIdentityHeader';

const label = (productName: string) => renderToStaticMarkup(
  <AlcoveIdentityHeader item={{ id: 'sample', category: 'tea' } as InventoryItem} variant="plate"
    givenName="Organic Liu Bao Grade 5" productName={productName} pinyin={productName}
    chineseCharacters="有机六堡茶" teaType="Dark" typeColor="" onNavigateSource={() => {}} />,
);

describe('shop label names', () => {
  it('keeps the chosen title and Chinese text when only a comma and case differ', () => {
    const html = label('Organic Liu Bao, grade 5');
    expect(html).toContain('Organic Liu Bao Grade 5');
    expect(html).toContain('有机六堡茶');
    expect(html).not.toContain('plate-pinyin');
  });

  it('preserves a distinct reading of the name', () => {
    expect(label('Yǒujī Liùbǎo Chá')).toContain('Yǒujī Liùbǎo Chá');
  });
});
