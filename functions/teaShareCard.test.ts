import { afterEach, describe, expect, it, vi } from 'vitest';
import { teaCardInputs, teaCardKey } from './teaShareCard';
import { teaCardUrl } from './_middleware';

const ginseng = {
  id: '63d8ba8b',
  type: 'Sheng Puer',
  given_name: 'Ginseng Scent Da Ye Qing',
  product_name: 'Qishi Niandai Shen Xiang Da Ye Qing San Cha',
  chinese_name: '七十年代蔘香大葉青散茶',
  year: '1970s',
  image_url: '/photos/shop-teas/da-ye-qing-loose-1970s-bowl.webp',
  additional_images: ['/photos/shop-teas/da-ye-qing-loose-1970s-leaf.webp'],
};

describe("a tea's link-preview card", () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is drawn from the leaf photo and the framed name', () => {
    expect(teaCardInputs(ginseng)).toEqual({
      title: 'Ginseng Scent Da Ye Qing',
      image: '/photos/shop-teas/da-ye-qing-loose-1970s-leaf.webp',
      plate: { kind: 'Sheng Puer', pinyin: 'Qishi Niandai Shen Xiang Da Ye Qing San Cha', chinese: '七十年代蔘香大葉青散茶', year: '1970s' },
    });
  });

  it('gets a new file name when what is drawn on it changes', () => {
    const key = teaCardKey('63d8ba8b', teaCardInputs(ginseng)!);
    expect(key).toMatch(/^share-cards\/tea\/63d8ba8b-[0-9a-z]+\.jpg$/);
    expect(teaCardKey('63d8ba8b', teaCardInputs(ginseng)!)).toBe(key);
    expect(teaCardKey('63d8ba8b', teaCardInputs({ ...ginseng, year: '1980s' })!)).not.toBe(key);
  });

  it('is named in the preview only once it has been drawn', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })));
    expect(await teaCardUrl(ginseng, 'x', new URL('https://worker.example'))).toMatch(/^https:\/\/www\.teajia\.com\/api\/media\/share-cards\/tea\/63d8ba8b-/);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    expect(await teaCardUrl(ginseng, 'x', new URL('https://worker.example'))).toBeNull();
  });
});

describe('a tea with no photo', () => {
  it('has no card and keeps the site picture', () => {
    expect(teaCardInputs({ ...ginseng, image_url: null, additional_images: [] })).toBeNull();
  });
});
