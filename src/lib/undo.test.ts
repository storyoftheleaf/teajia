import { afterEach, describe, expect, it } from 'vitest';
import { clearUndo, pushUndo, undoLast } from './undo';

describe('undo', () => {
  afterEach(() => clearUndo());

  it('takes the newest step back first', async () => {
    const done: string[] = [];
    pushUndo({ label: 'one', undo: () => { done.push('one'); } });
    pushUndo({ label: 'two', undo: () => { done.push('two'); } });
    expect(await undoLast()).toBe('two');
    expect(await undoLast()).toBe('one');
    expect(await undoLast()).toBeNull();
    expect(done).toEqual(['two', 'one']);
  });

  it('keeps the value from before typing when one field saves twice', async () => {
    let value = 'c';
    pushUndo({ label: 'name', mergeKey: 't1:name', undo: () => { value = 'a'; } });
    pushUndo({ label: 'name', mergeKey: 't1:name', undo: () => { value = 'b'; } });
    await undoLast();
    expect(value).toBe('a');
    expect(await undoLast()).toBeNull();
  });

  it('does not record the saves an undo makes, and forgets a closed screen', async () => {
    pushUndo({ label: 'kept', undo: () => {} });
    pushUndo({ label: 'stock', scope: 'stock', undo: () => { pushUndo({ label: 'echo', undo: () => {} }); } });
    expect(await undoLast()).toBe('stock');
    pushUndo({ label: 'stock again', scope: 'stock', undo: () => {} });
    clearUndo('stock');
    expect(await undoLast()).toBe('kept');
    expect(await undoLast()).toBeNull();
  });
});
