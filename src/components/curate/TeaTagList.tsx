import React, { useMemo } from 'react';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import { Button } from '../shared/Button';
import { EmptyState } from '../shared/EmptyState';
import { useAdminBack } from '../../admin/hooks/useAdminBack';
import { useCustomers } from '../../admin/hooks/useAdminData';
import { useAddressWithout } from '../../hooks/useStepParam';
import { useAppStore } from '../../lib/store';
import { useTeaCompassStore } from '../../lib/teaCompassStore';
import { printedCode, teaTagShortUrl } from '../../lib/teaTagUrl';
import { teaShortCode } from '../../lib/shortCodes';
import { labelsToPrint, TeaTag, TeaTagPrintRoot, TEA_TAGS_PER_SHEET, type TeaTagLabel } from '../../samples/SampleLabelSheet';
import { useTeaTagList } from './teaTagList';
import type { TeaCompassEntry } from '../TeaCompass/types';

interface ListedTag extends TeaTagLabel { supplier: string }

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A Curate tea as its tag prints it: the QR carries the shop's own V number,
 *  the words show the code as Curate shows it. */
export function tagLabelFor(entry: TeaCompassEntry, suppliers: ReadonlyArray<{ id: string; name?: string; vendorCode?: string; vendorShortCode?: string }>): ListedTag {
  const supplier = suppliers.find(item => item.id === (entry.linkedCustomerId || entry.vendorId || ''));
  return {
    id: entry.id,
    name: entry.name || entry.chineseName || 'Unnamed',
    code: teaShortCode(supplier?.vendorShortCode, entry.vendorTeaNumber, entry.category),
    shownCode: teaShortCode(supplier?.vendorCode, entry.vendorTeaNumber, entry.category),
    supplier: supplier?.name || entry.vendorName || 'Supplier not recorded',
  };
}

/**
 * Tags to print, opened over Stock or the old Curate page by `TagListDoor` (`?tags=1`). Each row
 * is the tea's stacked code, its name and supplier, and how many tags; Clear
 * bottom left, Print bottom right. The sheets themselves are the label
 * sheet's tea tag layout.
 */
const TeaTagList: React.FC = () => {
  const back = useAdminBack(useAddressWithout('tags'));
  const account = useAppStore(state => state.activeAccountId) || 'guest';
  const rows = useTeaTagList(state => state.lists[account]) ?? [];
  const { step, clear } = useTeaTagList.getState();
  const entries = useTeaCompassStore(state => state.entries);
  const { data: suppliers = [] } = useCustomers();
  const listed = useMemo(() => rows.flatMap(row => {
    const entry = entries.find(item => item.id === row.id);
    return entry ? [{ ...tagLabelFor(entry, suppliers), count: row.count }] : [];
  }), [rows, entries, suppliers]);
  const printable = listed.filter(tea => teaTagShortUrl(tea.code));
  const tags = labelsToPrint(printable, new Set(printable.map(tea => tea.id)), Object.fromEntries(printable.map(tea => [tea.id, tea.count])));
  const sheets = Math.max(1, Math.ceil(tags.length / TEA_TAGS_PER_SHEET));

  return (
    <div className="fixed inset-0 z-modal flex flex-col bg-tea-bg text-tea-text" role="dialog" aria-label="Tags to print" data-testid="tea-tag-list">
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-tea-border px-4 py-3">
          <Button variant="plain" type="button" onClick={back} className="tap-target min-h-tap flex items-center gap-1.5 text-tea-text-sec hover:text-tea-text" aria-label="Back">
            <ArrowLeft size={18} aria-hidden="true" />
            <span className="text-ui-12">Back</span>
          </Button>
          <span className="text-ui-16 font-medium text-tea-text">Tags to print</span>
          {tags.length > 0 && <span className="ml-auto text-ui-12 text-tea-text-sec tabular-nums">{plural(tags.length, 'tag')} · {plural(sheets, 'sheet')}</span>}
        </div>
        {listed.length === 0 ? <EmptyState title="No tags to print" subtitle="Add a tea from its details, or from an order." /> : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {printable.length > 0 && <div className="flex flex-wrap items-end gap-3 border-b border-tea-border bg-tea-surface px-4 py-4" data-testid="tea-tag-preview">
              {printable.slice(0, 3).map(tea => <TeaTag key={tea.id} tea={tea} />)}
            </div>}
            <ul>
              {listed.map(tea => {
                const [vendor, piece] = printedCode(tea.shownCode || tea.code || '');
                return (
                  <li key={tea.id} className="flex items-center gap-3 border-b border-tea-border px-4 py-2.5">
                    <span className="flex w-9 shrink-0 flex-col items-end text-ui-10 leading-tight text-tea-text-sec tabular-nums" aria-label={tea.shownCode || 'No code yet'}>
                      {tea.code ? <><span aria-hidden="true">{vendor}</span><span aria-hidden="true">{piece}</span></> : <span aria-hidden="true">No code</span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-ui-16 text-tea-text">{tea.name}</span>
                      <span className="block truncate text-ui-12 text-tea-text-sec">{tea.code ? tea.supplier : `${tea.supplier} · needs a supplier code to print`}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <Button variant="icon" size="sm" type="button" className="tap-target" aria-label={tea.count > 1 ? `One fewer ${tea.name}` : `Take ${tea.name} off the list`} onClick={() => step(account, tea.id, -1)} icon={<Minus size={14} aria-hidden="true" />} />
                      <span className="w-6 text-center text-ui-14 text-tea-text tabular-nums" aria-label={`${tea.count} of ${tea.name}`}>{tea.count}</span>
                      <Button variant="icon" size="sm" type="button" className="tap-target" aria-label={`One more ${tea.name}`} onClick={() => step(account, tea.id, 1)} icon={<Plus size={14} aria-hidden="true" />} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-tea-border px-4 py-3 pb-nav-gap lg:pb-3">
          <Button variant="quiet" type="button" disabled={listed.length === 0} onClick={() => clear(account)}>Clear</Button>
          <Button className="btn-words" variant="primary" type="button" disabled={tags.length === 0} onClick={() => window.print()}>Print {plural(tags.length, 'tag')}</Button>
        </div>
      </div>
      {tags.length > 0 && <TeaTagPrintRoot tags={tags} />}
    </div>
  );
};

export default TeaTagList;
