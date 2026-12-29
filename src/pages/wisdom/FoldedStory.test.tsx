import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LONG_STORY_WORDS, useFoldedStory } from './FoldedStory';

const Story: React.FC<{ text: string }> = ({ text }) => {
  const { story, readMore } = useFoldedStory(text, 'the tea');
  return <>{story}{readMore}</>;
};
const words = (count: number, word: string) => Array(count).fill(word).join(' ');

describe('a story on a Wisdom page', () => {
  it('shows a short one whole, in its own paragraphs, with no Read more', () => {
    const { container } = render(<Story text={'The leaf.\n\nThe story.'} />);
    expect(container.querySelectorAll('p')).toHaveLength(2);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('opens a much bigger one on its first paragraph, and the rest on Read more', () => {
    const { container } = render(<Story text={`${words(LONG_STORY_WORDS, 'first')}\n\nthe rest`} />);
    expect(container.querySelectorAll('p')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Read more about the tea' }));
    expect(screen.getByText('the rest')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Read less about the tea' }));
    expect(screen.queryByText('the rest')).toBeNull();
  });
});
