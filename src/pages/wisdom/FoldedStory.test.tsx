import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LONG_STORY_WORDS, useFoldedStory } from './FoldedStory';

const Story: React.FC<{ text: string }> = ({ text }) => {
  const { story, readMore } = useFoldedStory(text, 'the tea');
  return <>{story}{readMore}</>;
};

describe('a story on a Wisdom page', () => {
  it('shows a short one whole, in its own paragraphs, with no Read more', () => {
    const html = renderToStaticMarkup(<Story text={'The leaf.\n\nThe story.'} />);
    expect(html.match(/<p /g)).toHaveLength(2);
    expect(html).not.toContain('Read more');
  });

  it('opens a much bigger one on its first paragraph, with Read more for the rest', () => {
    const html = renderToStaticMarkup(<Story text={`${Array(LONG_STORY_WORDS).fill('first').join(' ')}\n\nthe rest`} />);
    expect(html.match(/<p /g)).toHaveLength(1);
    expect(html).toContain('Read more about the tea');
    expect(html).not.toContain('the rest');
  });
});
