import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Search, Trash2 } from 'lucide-react';
import { api } from '../../../lib/api';
import { Modal } from '../../../components/shared/Modal';
import { useToast } from '../Toast';
import { formTagsFirst, SUPPLIER_WORD, type TagWord } from './tagWords';

// Tidying the tag words, opened from the row over the customer list. Rename
// catches drift (loves: puer vs loves: pu'er); merge joins two words into one;
// delete takes a word off everyone. Each reaches every contact in this shop.

const FIELD = 'w-full border border-tea-border bg-tea-bg px-3 py-2 text-base md:text-ui-13 text-tea-text outline-none placeholder:text-tea-text-dim focus:border-tea-gold/40';
const QUIET = 'tap-target text-ui-12 text-tea-text-sec transition-colors hover:text-tea-text';
const people = (count: number) => `${count} ${count === 1 ? 'person' : 'people'}`;

interface EditTagsProps {
  onClose: () => void;
  /** Reads the list again after a word changed. */
  onChanged: () => Promise<unknown>;
}

export const EditTags: React.FC<EditTagsProps> = ({ onClose, onChanged }) => {
  const { showToast } = useToast();
  // Asked of the shop, not taken from the list behind: a change here also
  // reaches contacts the list leaves out, such as archived ones.
  const [words, setWords] = useState<TagWord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    try { setWords(formTagsFirst(await api.customerTags.listEverywhere())); } catch { setFailed(true); }
  };
  useEffect(() => { void load(); }, []);
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [merging, setMerging] = useState<TagWord | null>(null);
  const [mergeInto, setMergeInto] = useState('');
  const [deleting, setDeleting] = useState<TagWord | null>(null);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (words ?? []).filter(w => w.tag.includes(q));
  }, [words, filter]);

  const to = draft.trim().toLowerCase();
  const into = mergeInto.trim().toLowerCase();
  const joins = !!to && to !== editing && !!words?.some(w => w.tag === to);
  const targets = (words ?? []).filter(w => w.tag !== merging?.tag && w.tag !== SUPPLIER_WORD && w.tag.includes(into));

  const change = async (from: string, next: string, done: string, notDone: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await api.customerTags.rename(from, next);
      await Promise.all([load(), onChanged()]);
      showToast(done, next ? 'success' : 'info');
      return true;
    } catch {
      showToast(notDone, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    if (!editing || !to || to === editing || to === SUPPLIER_WORD) return;
    const done = joins ? `Merged "${editing}" into "${to}".` : `Renamed "${editing}" to "${to}".`;
    if (await change(editing, to, done, 'Could not save the tag.')) setEditing(null);
  };
  const saveMerge = async () => {
    if (!merging || !into || into === merging.tag || into === SUPPLIER_WORD) return;
    if (await change(merging.tag, into, `Merged "${merging.tag}" into "${into}".`, 'Could not merge the tags.')) setMerging(null);
  };
  const saveDelete = async () => {
    if (deleting && await change(deleting.tag, '', `Deleted "${deleting.tag}".`, 'Could not delete the tag.')) setDeleting(null);
  };

  return (
    <>
      <Modal isOpen onClose={onClose} title="Edit tags" variant="sheet" initialFocus="container" className="sm:!max-w-lg">
        <div className="px-6 py-5">
          {words && words.length > 8 && (
            <div className="relative mb-3">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tea-text-dim" />
              <input type="text" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Find a tag" aria-label="Find a tag" className={`${FIELD} pl-9`} />
            </div>
          )}

          {failed ? (
            <div className="flex items-center justify-between py-8 text-ui-13 text-tea-text-sec">
              Could not load the tags.
              <button type="button" onClick={() => void load()} className="btn-secondary">Try again</button>
            </div>
          ) : !words ? (
            <p role="status" className="py-8 text-center text-ui-13 text-tea-text-sec">Loading tags</p>
          ) : shown.length === 0 ? (
            <p className="py-8 text-center text-ui-13 text-tea-text-sec">{words.length ? 'No tag matches.' : 'No tags yet. Add one on a person’s page.'}</p>
          ) : (
            <ul className="divide-y divide-tea-border">
              {shown.map(word => editing === word.tag ? (
                <li key={word.tag} className="flex flex-wrap items-center gap-3 py-2.5">
                  <input
                    type="text"
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') void saveName();
                      // Leaves the name, not the whole sheet.
                      if (e.key === 'Escape') { e.stopPropagation(); setEditing(null); }
                    }}
                    autoFocus
                    maxLength={50}
                    aria-label={`New name for ${word.tag}`}
                    className={`${FIELD} !w-auto min-w-0 flex-1`}
                  />
                  <button type="button" onClick={() => setEditing(null)} className={QUIET}>Cancel</button>
                  <button type="button" onClick={() => void saveName()} disabled={busy || !to || to === word.tag || to === SUPPLIER_WORD} className="btn-primary">{joins ? 'Merge' : 'Save'}</button>
                </li>
              ) : (
                <li key={word.tag} className="flex min-h-11 items-center gap-4 py-1.5">
                  <span className="min-w-0 truncate text-ui-14 text-tea-text">{word.tag}</span>
                  <span className="num shrink-0 text-ui-12 tabular-nums text-tea-text-dim">{word.count}</span>
                  {word.tag === SUPPLIER_WORD ? (
                    <span className="ml-auto text-ui-12 text-tea-text-dim">Marks your suppliers</span>
                  ) : (
                    <span className="ml-auto flex shrink-0 items-center gap-5">
                      <button type="button" onClick={() => { setEditing(word.tag); setDraft(word.tag); }} className={QUIET} aria-label={`Rename ${word.tag}`} title="Rename"><Pencil size={14} /></button>
                      <button type="button" onClick={() => { setMerging(word); setMergeInto(''); }} className={QUIET} aria-label={`Merge ${word.tag} into another tag`}>Merge</button>
                      <button type="button" onClick={() => setDeleting(word)} className={QUIET} aria-label={`Delete ${word.tag}`} title="Delete"><Trash2 size={14} /></button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      <Modal isOpen={!!merging} onClose={() => { if (!busy) setMerging(null); }} title={merging ? `Merge "${merging.tag}" into` : undefined}>
        <div className="px-6 py-5">
          <input type="text" value={mergeInto} onChange={e => setMergeInto(e.target.value)} placeholder="Find or type a tag" aria-label="Merge into" maxLength={50} className={FIELD} />
          <div className="mt-3 max-h-56 overflow-y-auto">
            {targets.map(word => (
              <button key={word.tag} type="button" aria-pressed={into === word.tag} onClick={() => setMergeInto(word.tag)}
                className={`flex min-h-11 w-full items-center gap-3 px-3 text-left text-ui-13 transition-colors hover:bg-tea-accent-sub ${into === word.tag ? 'bg-tea-accent-sub text-tea-text' : 'text-tea-text-sec'}`}>
                {word.tag}<span className="num tabular-nums text-tea-text-dim">{word.count}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-tea-border pt-4">
            <button type="button" onClick={() => setMerging(null)} disabled={busy} className={QUIET}>Cancel</button>
            <button type="button" onClick={() => void saveMerge()} disabled={busy || !into || into === merging?.tag || into === SUPPLIER_WORD} className="btn-primary btn-primary-lg">Merge</button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!deleting} onClose={() => { if (!busy) setDeleting(null); }} title="Delete tag?">
        <div className="px-6 py-5">
          {deleting && <p className="text-ui-13 leading-relaxed text-tea-text-sec">Takes "{deleting.tag}" off {people(deleting.count)}. This cannot be undone.</p>}
          <div className="mt-4 flex items-center justify-between border-t border-tea-border pt-4">
            <button type="button" onClick={() => setDeleting(null)} disabled={busy} className={QUIET}>Cancel</button>
            <button type="button" onClick={() => void saveDelete()} disabled={busy} className="btn-secondary btn-danger">Delete</button>
          </div>
        </div>
      </Modal>
    </>
  );
};
