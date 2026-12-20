import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stripTypeScriptTypes } from 'node:module';
import { parseDraft, memoryOf, storyToDraft, storyToTs } from '../src/pages/read/conversation/magSend.ts';

// Invented content only. These tests never inspect a vault or contact an API.
const draft = `%%pull: hook%%
> "Clay remembers **the hand.**"

I arrived while the kiln was warm.

## At the bench

%%pull: xl follow%%
> "The bowl holds the light."

"And the glaze holds the colour."

%%on-photo: bowl.jpg · A bowl · aspect=4/5 ink=#111111 accent=#ffffff%%
> "Look at the rim."

%%ending%%

"That is all."

%%saying%%
> "Make it slowly."

I left with an empty cup.`;

const separated = (gap = '\n\n') => draft.replace(/(%%(?:pull:[^\n]+|on-photo:[^\n]+|saying)%%)\n>/g, `$1${gap}>`);

for (const gap of ['\n\n', '\n \t\n\n']) {
  test(`blank-line-separated quote markers preserve the story (${JSON.stringify(gap)})`, () => {
    const previous = parseDraft(draft);
    assert.deepEqual(parseDraft(separated(gap), memoryOf(previous)), previous);
  });
}

test('the contiguous format round trips with its keys and words intact', () => {
  const story = parseDraft(draft);
  assert.deepEqual(parseDraft(storyToDraft(story), memoryOf(story)), story);
});

for (const [name, quote, error] of [
  ['unquoted words', '> Clay remembers.', /must sit in quotation marks/],
  ['unapproved connecting words', '> "==Clay remembers.=="', /not approved yet/],
  ['an em dash', '> "Clay remembers — always."', /em dash/],
  ['a missing quote before a heading', '## Another part', /must sit in quotation marks/],
  ['a plain paragraph in place of a blockquote', '"Clay remembers."', /must sit in quotation marks/],
]) {
  test(`separated markers still refuse ${name}`, () => {
    assert.throws(() => parseDraft(separated().replace('> "Clay remembers **the hand.**"', quote)), error);
  });
}

test('a separated marker does not skip a note to find a later quote', () => {
  const body = separated().replace('> "Clay remembers **the hand.**"', '%%A writer note.%%\n\n> "Clay remembers."');
  assert.throws(() => parseDraft(body), /must sit in quotation marks/);
});

test('an unclosed side is still refused', () => {
  assert.throws(() => parseDraft(draft.replace('"That is all."', '%%side: cup.jpg · A cup%%\n\n"That is all."')), /never closed/);
});

test('the source cannot close a photo side with the glyph marker', () => {
  const crossed = draft.replace('"And the glaze holds the colour."', [
    '"And the glaze holds the colour."',
    '%%side: cup.jpg · A cup%%', '"A sentence beside the cup."', '%%/glyph%%',
  ].join('\n\n'));
  assert.throws(() => parseDraft(crossed), /close.*side|glyph.*side/i);
});

test('a pull continuation cannot take the first quotation of the next part', () => {
  const moved = draft.replace('"And the glaze holds the colour."', '## The next part\n\n"And the glaze holds the colour."');
  assert.throws(() => parseDraft(moved), /follow|continuation/i);
});

test('photographs within a side are refused before words disappear in the renderer', () => {
  const hidden = draft.replace('"And the glaze holds the colour."', [
    '"And the glaze holds the colour."',
    '%%side: cup.jpg · A cup%%',
    '%%photo: tray.jpg · A tray · wide%%',
    '"This caption would be lost."',
    '%%/side%%',
  ].join('\n\n'));
  assert.throws(() => parseDraft(hidden), /side.*words|photo.*side/i);
});

test('a photograph marker keeps the adjacent approved paragraph on each side', () => {
  const source = draft.replace('"And the glaze holds the colour."', [
    '"And the glaze holds the colour."',
    '%%photo: tray.jpg · A tray · wide%%',
    'I lifted the tray with both hands.',
  ].join('\n'));
  const blocks = parseDraft(source).parts[0].blocks;
  assert.equal(blocks[0].follow.text, 'And the glaze holds the colour.');
  assert.equal(blocks[1].kind, 'wide');
  assert.equal(blocks[2].text, 'I lifted the tray with both hands.');
});

test('compact side and glyph notes retain their words and do not absorb the next paragraph', () => {
  const source = draft.replace('"That is all."', [
    '%%side: clay.jpg · A lump of clay%%',
    '"Clay is heavy today."',
    '%%/side%%',
    '%%glyph: 土%%',
    '"Earth needs time."',
    '%%/glyph%%',
    'I put my tools down.',
  ].join('\n'));
  const blocks = parseDraft(source).ending.blocks;
  assert.equal(blocks[0].blocks[0].text, 'Clay is heavy today.');
  assert.equal(blocks[1].blocks[0].text, 'Earth needs time.');
  assert.equal(blocks[2].text, 'I put my tools down.');
});

test('a paragraph between two private writer notes remains public story text', () => {
  const source = draft.replace('"That is all."', [
    '%%Internal pronunciation note.%%',
    'I kept the chipped one.',
    '%%Internal production note.%%',
  ].join('\n'));
  assert.equal(parseDraft(source).ending.blocks[0].text, 'I kept the chipped one.');
});

test('a heading and its first paragraph survive without an empty separating line', () => {
  const source = draft.replace('## At the bench', '## At the bench\nI took my place.');
  const part = parseDraft(source).parts[0];
  assert.equal(part.title, 'At the bench');
  assert.equal(part.blocks[0].text, 'I took my place.');
});

test('a wrapped caption removes every Markdown quote marker and retains the words', () => {
  const source = draft.replace('> "Look at the rim."', '> "Look at the rim.\n> Look at it again."');
  assert.equal(parseDraft(source).parts[0].blocks[1].text, 'Look at the rim. Look at it again.');
});

test('headings and blank lines inside a multiline writer note stay off the page', () => {
  const source = draft.replace('## At the bench', [
    '%%Internal start.',
    '## An internal heading',
    '',
    'Internal instructions for the scan.',
    '%%',
    '',
    '## At the bench',
  ].join('\n'));
  const story = parseDraft(source);
  assert.deepEqual(story.parts.map(part => part.title), ['At the bench']);
  assert.doesNotMatch(JSON.stringify(story), /Internal|internal/);
});

test('Windows line endings keep words, wrapped captions and stable keys', () => {
  const source = draft.replace('> "Look at the rim."', '> "Look at the rim.\n  > Look at it again."');
  const previous = parseDraft(source.replace('  >', '>'));
  assert.deepEqual(parseDraft(source.replaceAll('\n', '\r\n'), memoryOf(previous)), previous);
});

test('a photo and a same-line private comment retain the following adjacent paragraph', () => {
  const source = draft.replace('"That is all."', [
    '%%photo: tray.jpg · A tray · wide%% %%Private photographer reminder.%%',
    'I placed the tray on the sill.',
  ].join('\n'));
  const blocks = parseDraft(source).ending.blocks;
  assert.equal(blocks[0].shot.file, 'tray.jpg');
  assert.equal(blocks[1].text, 'I placed the tray on the sill.');
  assert.doesNotMatch(JSON.stringify(blocks), /photographer reminder/);
});

test('an unfinished private note fails closed without exposing its text in the error', () => {
  for (const space of [' ', '\n', '\n\n']) {
    assert.throws(() => parseDraft(draft + space + '%%Private contributor note.'), error => {
      return error instanceof Error &&
        /missing its closing/.test(error.message) &&
        !error.message.includes('Private contributor note.');
    });
  }
});


test('generated story keeps approved files with the same stem and colliding TypeScript names', async () => {
  const names = ['bench.png', 'bench.jpg', 'tea-set.png', 'tea_set.png', 'teä.plate.png', '__proto__.png'];
  const row = names.map((file, index) => `${file} · Fixture photo ${index + 1}`).join(' | ');
  const input = parseDraft(`I brought an empty notebook.

## A fictional workshop

%%photos: ${row}%%

%%ending%%

%%saying%%
> "All clear."`);
  const generated = storyToTs(input, 'synthetic draft');
  const { story } = await import('data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(generated)));
  assert.deepEqual(story.parts[0].blocks[0].shots.map(shot => shot.file), names);
  assert.deepEqual(story, input);
});
