// The `teas` part of /account/host/:id (Launch 2, slice H6): a tea for the
// table. The host opens the shared tea list (TeaPickDialog): the teas of
// Teajia's shop and of their own Tea Chest, by type, and what they type can
// always be added as written. A name alone is a complete entry.
//
// After a tea is added the host may give one line, "Where it is from", and a
// photograph (opened in the shared photo editor, freeShape). Both may stay
// empty for ever and nothing asks for them. No price, stock or cost here.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../shared/Button';
import { usePhotoEditor } from '../shared/usePhotoEditor';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api } from '../../lib/api';
import { DEFAULT_STORE_SLUG } from '../../lib/publicCartDomain';
import { fetchStoreProducts } from '../../lib/storefrontApi';
import { TeaPickDialog, usePickStep } from '../shared/TeaPickDialog';
import { shopPickTea } from '../shared/shopPickTea';
import type { PickTea } from '../shared/teaPick';
import type {
  HostedTableDetail, HostedTableTea, HostedTableTeaInput, HostedTableTeaSource,
} from '../../lib/hostingApi';
import { hostSmallText, hostTableQueryKey, hostText, type HostTablePartProps } from './hostTableParts';

const FROM_MAX = 200;
const SOURCE_WORDS: Record<HostedTableTeaSource, string | null> = {
  shop: 'From Teajia’s shop',
  chest: 'From your Tea Chest',
  name: null,
};

const inOrder = (teas: HostedTableTea[]) => [...teas].sort((a, b) => (a.brew_order ?? Infinity) - (b.brew_order ?? Infinity));
const sourceOf = (tea: HostedTableTea): HostedTableTeaSource => tea.source ?? 'name';
const asInput = (tea: HostedTableTea): HostedTableTeaInput => ({
  id: tea.id, source: sourceOf(tea), product_id: tea.product_id, name: tea.name ?? '', from: tea.from ?? null, photo_url: tea.photo_url ?? null,
});

export function HostTeaPicker({ tableId, detail }: HostTablePartProps) {
  const queryClient = useQueryClient();
  const teas = inOrder(detail.teas).filter(tea => tea.name);
  const picking = usePickStep('host_tea');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const shop = useQuery({
    queryKey: ['storefront', 'products', DEFAULT_STORE_SLUG],
    queryFn: () => fetchStoreProducts(DEFAULT_STORE_SLUG),
    enabled: picking.open, retry: false,
  });
  const chest = useQuery({ queryKey: ['host-table-chest', tableId], queryFn: () => api.tables.chestTeas(tableId), enabled: picking.open, retry: false });
  const choices = useMemo(() => new Map<string, { source: 'shop' | 'chest'; tea: PickTea }>([
    ...(shop.data ?? []).filter(tea => tea.category === 'tea').map(tea => [tea.id, { source: 'shop', tea: shopPickTea(tea) }] as const),
    ...(chest.data?.matches ?? []).map(tea => [tea.id, { source: 'chest', tea: {
      id: tea.id, name: tea.name, type: tea.type || 'Tea', unit: 'g', left: null, year: tea.year, note: 'Your Tea Chest',
    } }] as const),
  ]), [shop.data, chest.data]);

  const failedSource = shop.isError && chest.isError ? 'the shop and your Tea Chest'
    : shop.isError ? 'the shop' : chest.isError ? 'your Tea Chest' : null;
  const retrySources = () => {
    if (shop.isError) void shop.refetch();
    if (chest.isError) void chest.refetch();
  };

  async function save(next: HostedTableTeaInput[], done: string) {
    setBusy(true);
    setStatus('Saving…');
    try {
      const saved = await api.tables.saveTeas(tableId, next);
      queryClient.setQueryData<HostedTableDetail>(hostTableQueryKey(tableId), old => (old ? { ...old, teas: saved.teas } : old));
      setStatus(done);
      return true;
    } catch (error) {
      setStatus(!picking.open && error instanceof Error && error.message ? error.message : 'Couldn’t save. Try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(tea: HostedTableTeaInput) {
    return save([...teas.map(asInput), tea], `Added ${tea.name}.`);
  }

  const remove = (tea: HostedTableTea) => save(teas.filter(row => row.id !== tea.id).map(asInput), `Took off ${tea.name}.`);
  const change = (tea: HostedTableTea, patch: Partial<HostedTableTeaInput>) =>
    save(teas.map(row => (row.id === tea.id ? { ...asInput(row), ...patch } : asInput(row))), 'Saved.');

  const toggle = (tea: PickTea) => {
    const there = teas.find(row => row.product_id === tea.id);
    const source = choices.get(tea.id)?.source;
    if (busy || !source) return;
    void (there ? remove(there) : add({ source, product_id: tea.id, name: tea.name }));
  };
  return (
    <section aria-labelledby="host-part-teas" data-host-part="teas" className="space-y-4">
      <h2 id="host-part-teas" className={TYPOGRAPHY_CLASSES.h2}>Teas</h2>
      {teas.length === 0
        ? <p className={hostText} data-host-teas-empty>No teas listed. That is fine.</p>
        : (
          <ol className="space-y-3" aria-label="Teas on the table, in pouring order" data-host-teas>
            {teas.map((tea, index) => (
              <TeaRow key={tea.id} tableId={tableId} tea={tea} position={index + 1} busy={busy}
                onRemove={() => void remove(tea)} onChange={patch => change(tea, patch)} />
            ))}
          </ol>
        )}

      <Button type="button" variant="secondary" icon={<Plus size={14} />} disabled={busy} onClick={() => { setStatus(''); picking.show(); }}>Add a tea</Button>
      {picking.open && (
        <TeaPickDialog title="Teas for the table" param="host_tea" onClose={picking.hide} teas={[...choices.values()].map(choice => choice.tea)}
          status={!choices.size && (shop.isPending || chest.isPending) ? 'Loading teas' : null}
          failure={failedSource ? { sentence: `Couldn’t load ${failedSource}.`, onRetry: retrySources } : undefined}
          toggle={{ on: id => teas.some(tea => tea.product_id === id), toggle, busy, feedback: status }}
          typed={(text, clear) => (
            <div className="tea-pick-typed border-b border-tea-border pb-3">
              <Button type="button" variant="secondary" className="btn-words" disabled={busy}
                onClick={() => void add({ source: 'name', name: text.trim() }).then(saved => { if (saved) clear(); })}>
                Add “{text.trim()}” as written
              </Button>
            </div>
          )} />
      )}
      {!picking.open && status && <p className={hostSmallText} role="status">{status}</p>}
    </section>
  );
}

function TeaRow({ tableId, tea, position, busy, onRemove, onChange }: {
  tableId: string; tea: HostedTableTea; position: number; busy: boolean;
  onRemove: () => void; onChange: (patch: Partial<HostedTableTeaInput>) => Promise<boolean>;
}) {
  const [from, setFrom] = useState(tea.from ?? '');
  const [photoStatus, setPhotoStatus] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const { editPhoto, photoEditor } = usePhotoEditor({ freeShape: true, title: 'Frame the photograph' });
  useEffect(() => setFrom(tea.from ?? ''), [tea.from]);
  const source = SOURCE_WORDS[sourceOf(tea)];
  const fromId = `host-tea-from-${tea.id}`;

  async function addPhoto(picked: File | undefined) {
    if (fileRef.current) fileRef.current.value = '';
    const framed = await editPhoto(picked, { freeShape: true });
    if (!framed) return;
    setPhotoStatus('Adding the photograph…');
    try {
      const { url } = await api.tables.uploadTeaPhoto(tableId, framed);
      setPhotoStatus((await onChange({ photo_url: url })) ? '' : 'Could not add the photograph. Try again.');
    } catch {
      setPhotoStatus('Could not add the photograph. Try again.');
    }
  }

  return (
    <li className="space-y-2 rounded border border-tea-border bg-tea-surface p-3" data-host-tea={tea.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className={`${TYPOGRAPHY_CLASSES.body} text-tea-text break-words`}>
            <span className="text-tea-text-sec">{position}. </span>{tea.name}
          </p>
          {source && <p className={hostSmallText}>{source}</p>}
        </div>
        <Button type="button" size="sm" variant="secondary" className="tap-target" disabled={busy} onClick={onRemove}
          aria-label={`Take ${tea.name} off the table`}>Take off</Button>
      </div>
      {tea.photo_url && (
        <img src={tea.photo_url} alt={`Photograph of ${tea.name}`} className="max-h-64 w-auto max-w-full rounded border border-tea-border" loading="lazy" />
      )}
      <div className="space-y-1">
        <label htmlFor={fromId} className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Where it is from</label>
        <input id={fromId} type="text" className="btn-field block min-h-tap w-full min-w-0" maxLength={FROM_MAX}
          value={from} onChange={event => setFrom(event.target.value)}
          onBlur={() => { if (from.trim() !== (tea.from ?? '')) void onChange({ from: from.trim() || null }); }} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept="image/*" className="hidden" data-host-tea-photo-input={tea.id}
          onChange={event => void addPhoto(event.target.files?.[0])} />
        <Button type="button" variant="quiet" size="sm" className="tap-target" disabled={busy} onClick={() => fileRef.current?.click()}>
          {tea.photo_url ? 'Change the photograph' : 'Add a photograph'}
        </Button>
        {tea.photo_url && (
          <Button type="button" variant="quiet" size="sm" className="tap-target" disabled={busy} onClick={() => void onChange({ photo_url: null })}>
            Take the photograph off
          </Button>
        )}
      </div>
      {photoStatus && <p className={hostSmallText} role="status">{photoStatus}</p>}
      {photoEditor}
    </li>
  );
}
