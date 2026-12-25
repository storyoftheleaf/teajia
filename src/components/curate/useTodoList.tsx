import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type CurateTodo } from '../../lib/api';
import { Button } from '../shared/Button';
import { AGENT_KEYS, errorText } from './AgentInbox';

/** Open to-dos with Done, Undo and a way to add one, drawn by Curate's Waiting
 *  and by Stock's Needs you. Done keeps the row where it is with Undo, so a
 *  mistaken tap is one more tap away from right. */
export function useTodoList(todos: readonly CurateTodo[]) {
  const queryClient = useQueryClient();
  const [ticked, setTicked] = useState<Map<string, CurateTodo>>(new Map());
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: AGENT_KEYS.todos });
  const done = useMutation({
    mutationFn: (todo: CurateTodo) => api.compass.todoDone(todo.id),
    onMutate: (todo) => setTicked(prev => new Map(prev).set(todo.id, todo)),
    onError: (_e, todo) => setTicked(prev => { const next = new Map(prev); next.delete(todo.id); return next; }),
    onSettled: refresh,
  });
  const undo = useMutation({
    mutationFn: (todo: CurateTodo) => api.compass.todoUndo(todo.id),
    onSuccess: (_r, todo) => setTicked(prev => { const next = new Map(prev); next.delete(todo.id); return next; }),
    onSettled: refresh,
  });
  const add = useMutation({
    mutationFn: (value: string) => api.compass.addTodo({ text: value }),
    onSuccess: () => { setText(''); setAdding(false); void refresh(); },
  });
  const failure = done.error ?? undo.error ?? add.error;
  const addLine = <>
    {adding ? (
      <form className="flex flex-wrap items-center gap-2 py-2" onSubmit={(event) => { event.preventDefault(); const value = text.trim(); if (value) add.mutate(value); }}>
        <input autoFocus value={text} onChange={(event) => setText(event.target.value)} onBlur={() => { if (!text.trim()) setAdding(false); }}
          placeholder="Ask Wang about the 2018…" aria-label="Add a to-do" enterKeyHint="done"
          className="min-h-tap min-w-0 flex-1 border-0 border-b border-tea-border bg-transparent text-ui-14 text-tea-text outline-none focus:border-tea-gold placeholder:text-tea-text-dim" />
        <Button variant="secondary" size="sm" type="submit" className="tap-target" disabled={add.isPending}>Add</Button>
      </form>
    ) : (
      <button type="button" onClick={() => setAdding(true)} className="tap-target min-h-tap text-left text-ui-13 text-tea-text-sec" data-testid="library-waiting-add-todo">+ A to-do</button>
    )}
    {failure ? <p className="text-ui-12 text-tea-error">{errorText(failure)}</p> : null}
  </>;
  return {
    /** The open ones and those ticked on this visit, oldest first. */
    rows: [...todos.filter(todo => !ticked.has(todo.id)), ...ticked.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    isDone: (todo: CurateTodo) => ticked.has(todo.id),
    done: done.mutate, undo: undo.mutate, undoing: undo.isPending, addLine,
  };
}
