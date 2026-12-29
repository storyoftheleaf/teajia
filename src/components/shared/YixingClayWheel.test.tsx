import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { yixingClayById } from '../../wisdom/yixingClays';
import { YixingClayPanel, YixingClayWheel } from './YixingClayWheel';

const draw = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>);
const count = (html: string, part: string) => html.split(part).length - 1;

describe('The Yixing clay wheel', () => {
  it('lights only the named clay’s slices, and none for a possible one', () => {
    const named = draw(<YixingClayPanel teapot={{ clay: yixingClayById('zhu-ni') }} />);
    expect(count(named, 'data-lit=')).toBe(2);
    const possible = draw(<YixingClayPanel teapot={{ possibly: yixingClayById('zhu-ni'), history: 'From this workshop.' }} />);
    expect(count(possible, 'data-lit=') + count(possible, 'data-dim=')).toBe(0);
    expect(possible).toContain('possibly Zhu Ni');
    expect(possible).toContain('From this workshop.');
  });

  it('names every slice link and says which clay is open', () => {
    const links = draw(<YixingClayWheel links lit={yixingClayById('zi-ni')} />).match(/<a [^>]*>/g) ?? [];
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toMatch(/aria-label="[^"]+"/);
    const open = links.filter(link => link.includes('aria-current'));
    expect(open).toHaveLength(1);
    expect(open[0]).toContain('href="/wisdom/yixing-clay?clay=zi-ni"');
  });
});
