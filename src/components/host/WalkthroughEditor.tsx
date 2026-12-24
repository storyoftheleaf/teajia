// The `way` part of /account/host/:id (Launch 2, slice H8:
// https://github.com/storyoftheleaf/teajia/blob/4eb502f99c40509176472e9fede440243d23e3ef/todo/plans/guests-and-tea-masters-launch-2-run.md, "Sol, H8").
//
// The host walks the way to their house once, a photograph and one line at
// each point that matters, and reuses it for every table there. Each
// photograph opens in the shared photo editor first (WayStepPhoto, through
// usePhotoEditor with freeShape) and is uploaded under venue-guide/, so it is
// served private. Who sees the way is decided by the worker, not here: a guest
// the host said yes to, until the session ends (sessionWalkthrough.ts).
import { useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ImagePlus, Navigation, Trash2 } from 'lucide-react';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
import { api } from '../../lib/api';
import { PART_QUERY, partView } from '../../lib/closedPart';
import { LoadFailed } from '../shared/LoadFailed';
import type { HostedTableWayAnswer, HostedTableWayInput, HostedWayPlace, YourTablePlace } from '../../lib/hostingApi';
import type { VenueGuide, VenueGuideStep } from '../../types/events';
import { Button } from '../shared/Button';
import { WayStepPhoto } from '../events/WayStepPhoto';
import { WayStepFilm } from '../events/WayStepFilm';
import { usePhotoEditor } from '../shared/usePhotoEditor';
import { hostSmallText, hostText, type HostTablePartProps } from './hostTableParts';

const STEP_MAX = 280;
const NOTE_MAX = 500;
const MAX_STEPS = 20;

interface Draft {
  steps: VenueGuideStep[];
  /** One key per step, for this page only. */
  keys: string[];
  /** The picture of the tea space; empty when there is none. */
  space_image_url: string;
  parking_notes: string;
  arrival_notes: string;
  lost_phone: string;
  /** Kept as it was: the shop's form can set it, this editor does not ask. */
  transit_notes: string;
  address: string;
  map_link: string;
}

let keySeed = 0;
const newKey = () => `step-${++keySeed}`;

const wayQueryKey = (id: string) => ['host-table-way', id] as const;

function draftFrom(guide: VenueGuide | null, address: string | null, mapLink: string | null): Draft {
  const steps = (guide?.steps ?? []).map(step => ({ description: step.description ?? '', image_url: step.image_url, video_url: step.video_url }));
  return {
    steps,
    keys: steps.map(newKey),
    space_image_url: guide?.space_image_url ?? '',
    parking_notes: guide?.parking_notes ?? '',
    arrival_notes: guide?.arrival_notes ?? '',
    lost_phone: guide?.lost_phone ?? '',
    transit_notes: guide?.transit_notes ?? '',
    address: address ?? '',
    map_link: mapLink ?? '',
  };
}

function inputFrom(draft: Draft): HostedTableWayInput {
  const steps = draft.steps
    .map(step => ({
      description: step.description.trim(),
      ...(step.image_url ? { image_url: step.image_url } : {}),
      ...(step.video_url ? { video_url: step.video_url } : {}),
    }))
    .filter(step => step.description || step.image_url || step.video_url);
  const guide: VenueGuide = { steps };
  if (draft.space_image_url) guide.space_image_url = draft.space_image_url;
  for (const field of ['parking_notes', 'arrival_notes', 'lost_phone', 'transit_notes'] as const) {
    const line = draft[field].trim();
    if (line) guide[field] = line;
  }
  const empty = !steps.length && !guide.space_image_url && !guide.parking_notes && !guide.arrival_notes && !guide.lost_phone && !guide.transit_notes;
  return { address: draft.address.trim() || null, map_link: draft.map_link.trim() || null, venue_guide: empty ? null : guide };
}

const NO_WAY = { address: null, map_link: null, venue_guide: null, place_id: null };
/** An answer with every part present, whatever the server left out. */
function wayAnswer(answer: Partial<HostedTableWayAnswer> | null | undefined): HostedTableWayAnswer {
  return { way: { ...NO_WAY, ...(answer?.way ?? {}) }, places: Array.isArray(answer?.places) ? answer.places : [] };
}

const hasSteps = (place: HostedWayPlace) => Boolean(place.venue_guide?.steps?.length);

/**
 * The place just kept, offered as the host's table on the same screen
 * (review W2-5): only when they have no table yet and this table has an area
 * to tell people. Null when there is nothing to offer.
 */
export function wayTableOffer(keptPlaceId: string | null, places: ReadonlyArray<YourTablePlace> | undefined, tableArea: string | null | undefined):
  { place: YourTablePlace; area: string } | null {
  const area = (tableArea ?? '').trim();
  if (!keptPlaceId || !area || !places?.length || places.some(place => place.is_table)) return null;
  const place = places.find(candidate => candidate.id === keptPlaceId);
  return place ? { place, area } : null;
}

export function WalkthroughEditor({ tableId, detail }: HostTablePartProps) {
  const way = useQuery({ queryKey: wayQueryKey(tableId), queryFn: async () => wayAnswer(await api.tables.way(tableId)), ...PART_QUERY });
  const view = partView(way);
  return (
    <section aria-labelledby="host-part-way" data-host-part="way" className="space-y-5">
      <h2 id="host-part-way" className={TYPOGRAPHY_CLASSES.h2}>The way in</h2>
      <p className={hostText}>Guests see this only after your yes, and only until the session ends. A guest can still take a screenshot.</p>
      {way.isPending && <p className={hostSmallText} role="status">Opening the way in…</p>}
      {view.state === 'failed' && <LoadFailed sentence="Could not open the way in just now." onRetry={view.retry} />}
      {way.data && <WayForm tableId={tableId} answer={way.data} tableArea={detail?.table?.area_hint ?? null} />}
    </section>
  );
}

function WayForm({ tableId, answer, tableArea }: { tableId: string; answer: HostedTableWayAnswer; tableArea: string | null }) {
  const queryClient = useQueryClient();
  const ids = useId();
  const picker = useRef<HTMLInputElement>(null);
  const { editPhotos, photoEditor } = usePhotoEditor({ freeShape: true, title: 'Photograph for a new step', confirmLabel: 'Use photograph' });
  const [adding, setAdding] = useState(false);
  const [uploads, setUploads] = useState(0);
  async function trackUpload(request: Promise<{ url: string }>) {
    setUploads(count => count + 1);
    try {
      return (await request).url;
    } finally {
      setUploads(count => count - 1);
    }
  }
  const [keptPlaceId, setKeptPlaceId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(answer.way.venue_guide, answer.way.address, answer.way.map_link));
  // A response confirms the submitted way. The host can keep editing while it travels.
  const editRevision = useRef(0);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const currentPlace = answer.places.find(place => place.id === answer.way.place_id);
  const [editedPlaceName, setPlaceName] = useState<string | null>(null);
  const placeName = editedPlaceName ?? currentPlace?.name ?? '';
  const reusable = answer.places.filter(hasSteps);

  function change(next: Partial<Draft> | ((previous: Draft) => Partial<Draft>)) {
    editRevision.current += 1;
    setDraft(previous => ({ ...previous, ...(typeof next === 'function' ? next(previous) : next) }));
    setDirty(true);
    setNotice(null);
  }
  // Steps are changed by their own key, so a photograph that finishes
  // uploading after the steps were moved still lands on its own step.
  function changeStep(key: string, next: Partial<VenueGuideStep>) {
    change(previous => ({ steps: previous.steps.map((step, i) => (previous.keys[i] === key ? { ...step, ...next } : step)) }));
  }
  function moveStep(index: number, by: -1 | 1) {
    change(previous => {
      const steps = [...previous.steps];
      const keys = [...previous.keys];
      steps.splice(index + by, 0, ...steps.splice(index, 1));
      keys.splice(index + by, 0, ...keys.splice(index, 1));
      return { steps, keys };
    });
  }
  function removeStep(index: number) {
    change(previous => ({ steps: previous.steps.filter((_, i) => i !== index), keys: previous.keys.filter((_, i) => i !== index) }));
  }
  function addStep() {
    change(previous => ({ steps: [...previous.steps, { description: '' }], keys: [...previous.keys, newKey()] }));
  }
  // One or several photographs, each framed in the shared editor, each made
  // its own step (review W2-4): pick, then "Use photograph" on each.
  async function addPhotoSteps(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_STEPS - draft.steps.length;
    const framed = (await editPhotos(Array.from(files))).slice(0, Math.max(0, room));
    if (!framed.length) return;
    setAdding(true);
    try {
      for (const file of framed) {
        const url = (await api.tables.uploadWayPhoto(tableId, file)).url;
        change(previous => ({ steps: [...previous.steps, { description: '', image_url: url }], keys: [...previous.keys, newKey()] }));
      }
    } catch (failure) {
      setNotice(failure instanceof Error && failure.message ? failure.message : 'A photograph did not upload. Try again.');
    } finally {
      setAdding(false);
    }
  }

  const save = useMutation({
    mutationFn: async ({ way }: { way: Draft; copiedFrom?: string }) => wayAnswer(await api.tables.saveWay(tableId, inputFrom(way))),
    onMutate: () => editRevision.current,
    onSuccess: (saved, { way, copiedFrom }, revision) => {
      queryClient.setQueryData(wayQueryKey(tableId), saved);
      if (editRevision.current !== revision) return;
      // An editor or upload can still be open on a step. Keep its key, including
      // when the server omits a blank step whose photograph has not arrived yet.
      const normalized = draftFrom(saved.way.venue_guide, saved.way.address, saved.way.map_link);
      if (normalized.steps.length === way.steps.length) setDraft({ ...normalized, keys: way.keys });
      setDirty(false);
      setNotice(copiedFrom ? `Using the way to ${copiedFrom} for this table.` : 'Saved.');
    },
    onError: (_, { copiedFrom }, revision) => {
      if (copiedFrom && editRevision.current === revision) setNotice(`Copied in the way to ${copiedFrom}. Save to use it for this table.`);
    },
  });
  const keep = useMutation({
    mutationFn: async (name: string) => {
      if (dirty) await api.tables.saveWay(tableId, inputFrom(draft));
      await api.tables.keepWay(tableId, name);
      return wayAnswer(await api.tables.way(tableId));
    },
    onMutate: () => editRevision.current,
    onSuccess: (saved, name, revision) => {
      queryClient.setQueryData(wayQueryKey(tableId), saved);
      setKeptPlaceId(saved.way.place_id ?? null);
      if (editRevision.current !== revision) return;
      setDirty(false);
      setNotice(`Kept as ${name} for next time.`);
    },
  });

  // The host's places, to offer the place just kept as their table (review
  // W2-5). Closed with its switch, nothing is offered.
  const yourTable = useQuery({ queryKey: ['your-table', 'way', tableId], queryFn: () => api.hosting.yourTable(), enabled: Boolean(keptPlaceId), ...PART_QUERY });
  const offer = partView(yourTable).state === 'closed' ? null : wayTableOffer(keptPlaceId, yourTable.data?.places, tableArea);
  const makeTable = useMutation({
    mutationFn: (choice: { place_id: string; area_hint: string }) => api.hosting.chooseYourTable(choice),
    retry: false,
    onSuccess: next => {
      queryClient.setQueryData(['your-table', 'way', tableId], next);
      void queryClient.invalidateQueries({ queryKey: ['your-table'] });
      const chosen = next.places.find(place => place.is_table);
      setNotice(`${chosen?.name ?? 'This place'} is your tea space. People see only “${chosen?.area_hint ?? ''}”.`);
    },
  });

  // "Use the way to X" is the host's yes to copying it, so it saves on that tap (review W2-4).
  function copyWayFrom(place: HostedWayPlace) {
    const next = draftFrom(place.venue_guide, place.address, place.map_link);
    change(next);
    setPlaceName(place.name);
    save.mutate({ way: next, copiedFrom: place.name });
  }

  const failure = (save.error ?? keep.error ?? makeTable.error) as Error | null;
  const busy = save.isPending || keep.isPending || adding || uploads > 0;
  const mapsHref = draft.map_link.trim() || (draft.address.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(draft.address.trim())}` : '');

  return (
    <div className="space-y-6">
      {reusable.length > 0 && (
        <div className="space-y-2" data-way-reuse>
          <h3 className={TYPOGRAPHY_CLASSES.h3}>A way you kept</h3>
          <div className="flex flex-wrap gap-2">
            {reusable.map(place => (
              <Button key={place.id} type="button" size="sm" variant="secondary" className="tap-target btn-words" disabled={busy} onClick={() => copyWayFrom(place)}>
                Use the way to {place.name}
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <h3 className={TYPOGRAPHY_CLASSES.h3}>The tea space</h3>
        <WayStepPhoto step={0} of="the tea space" imageUrl={draft.space_image_url || undefined}
          upload={file => trackUpload(api.tables.uploadWayPhoto(tableId, file))}
          onChange={url => change(() => ({ space_image_url: url }))} />
        <h3 className={TYPOGRAPHY_CLASSES.h3}>Steps</h3>
        {draft.steps.length === 0 && (
          <p className={hostSmallText}>No steps yet. Add one for each point where a guest might wonder which way to go.</p>
        )}
        <ol className="space-y-4">
          {draft.steps.map((step, index) => {
            const n = index + 1;
            const key = draft.keys[index];
            const lineId = `${ids}-${key}`;
            return (
              <li key={key} className="space-y-2 rounded border border-tea-border bg-tea-surface p-3" data-way-step={n}>
                <label htmlFor={lineId} className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Step {n}</label>
                <input id={lineId} type="text" className="btn-field block w-full min-w-0" maxLength={STEP_MAX}
                  value={step.description} placeholder="The blue gate after the warung"
                  onChange={event => changeStep(key, { description: event.target.value })} />
                <WayStepPhoto step={n} imageUrl={step.image_url}
                  upload={file => trackUpload(api.tables.uploadWayPhoto(tableId, file))}
                  onChange={url => changeStep(key, { image_url: url || undefined })} />
                <WayStepFilm step={n} filmUrl={step.video_url}
                  upload={file => trackUpload(api.tables.uploadWayFilm(tableId, file))}
                  onChange={url => changeStep(key, { video_url: url || undefined })} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="icon" className="tap-target" aria-label={`Move step ${n} up`}
                    disabled={index === 0} onClick={() => moveStep(index, -1)} icon={<ArrowUp size={16} aria-hidden />} />
                  <Button type="button" variant="icon" className="tap-target" aria-label={`Move step ${n} down`}
                    disabled={index === draft.steps.length - 1} onClick={() => moveStep(index, 1)} icon={<ArrowDown size={16} aria-hidden />} />
                  <Button type="button" variant="icon" className="tap-target" aria-label={`Remove step ${n}`}
                    onClick={() => removeStep(index)} icon={<Trash2 size={16} aria-hidden />} />
                </div>
              </li>
            );
          })}
        </ol>
        {draft.steps.length < MAX_STEPS && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="secondary" className="tap-target"
              onClick={addStep}>
              Add a step
            </Button>
            <Button type="button" size="sm" variant="secondary" className="tap-target" disabled={busy} loading={adding}
              icon={<ImagePlus size={14} aria-hidden />} onClick={() => picker.current?.click()}>
              Add photographs
            </Button>
          </div>
        )}
        {/* Picked here, each framed in the shared editor, uploaded only after. */}
        <input ref={picker} type="file" accept="image/*" multiple hidden data-testid="way-photos-picker"
          onChange={event => { const files = event.target.files; void addPhotoSteps(files).finally(() => { event.target.value = ''; }); }} />
        {photoEditor}
      </div>

      <div className="space-y-3">
        <h3 className={TYPOGRAPHY_CLASSES.h3}>If it helps</h3>
        {([
          ['parking_notes', 'Where to park', 'Scooters by the wall'],
          ['arrival_notes', 'What to bring or wear', 'Something warm for the evening'],
          ['lost_phone', 'A number to call if lost', '+62 812 0000 0000'],
        ] as const).map(([field, label, placeholder]) => (
          <div key={field} className="space-y-1">
            <label htmlFor={`${ids}-${field}`} className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>{label}</label>
            <input id={`${ids}-${field}`} type={field === 'lost_phone' ? 'tel' : 'text'} className="btn-field block w-full min-w-0"
              maxLength={NOTE_MAX} placeholder={placeholder} value={draft[field]}
              onChange={event => change({ [field]: event.target.value } as Partial<Draft>)} />
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <h3 className={TYPOGRAPHY_CLASSES.h3}>The address</h3>
        <p className={hostSmallText}>Shown only to guests you have said yes to</p>
        <div className="space-y-1">
          <label htmlFor={`${ids}-address`} className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Address</label>
          <input id={`${ids}-address`} type="text" className="btn-field block w-full min-w-0" maxLength={300}
            value={draft.address} onChange={event => change({ address: event.target.value })} />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${ids}-map`} className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Map link</label>
          <input id={`${ids}-map`} type="url" inputMode="url" className="btn-field block w-full min-w-0" maxLength={1000}
            placeholder="https://maps.app.goo.gl/…" value={draft.map_link} onChange={event => change({ map_link: event.target.value })} />
        </div>
        {mapsHref && (
          <a className="btn-quiet btn-sm tap-target" href={mapsHref} target="_blank" rel="noopener noreferrer">
            <Navigation size={14} aria-hidden /> Check it on a map
          </a>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {!busy && notice && <p className={`${hostSmallText} mr-auto`} role="status">{notice}</p>}
        <Button type="button" className="tap-target" disabled={busy || !dirty} loading={save.isPending}
          aria-label="Save the way in" aria-busy={save.isPending} onClick={() => save.mutate({ way: draft })}>
          Save the way in
        </Button>
      </div>
      {failure && <p className={hostSmallText} role="alert">{failure.message || 'Could not save. Try again.'}</p>}

      <div className="space-y-2 border-t border-tea-border pt-4" data-way-keep>
        <h3 className={TYPOGRAPHY_CLASSES.h3}>Keep this for next time</h3>
        <p className={hostSmallText}>Name the place, and the next table there can use this way in.</p>
        <label htmlFor={`${ids}-place`} className={`${TYPOGRAPHY_CLASSES.label} text-tea-text-sec`}>Place name</label>
        <div className="flex flex-wrap items-center gap-2">
          <input id={`${ids}-place`} type="text" className="btn-field block min-w-0 flex-1" maxLength={120}
            placeholder="Home" value={placeName} onChange={event => setPlaceName(event.target.value)} />
          <Button type="button" variant="secondary" className="tap-target" loading={keep.isPending}
            disabled={busy || !placeName.trim() || !draft.steps.some(step => step.description.trim() || step.image_url || step.video_url)}
            onClick={() => keep.mutate(placeName.trim())}>
            Keep this for next time
          </Button>
        </div>
        {offer && (
          <div className="flex flex-wrap items-center gap-2" data-way-make-table>
            <p className={`${hostSmallText} min-w-0 flex-1`}>Make {offer.place.name} your table? People would see only “{offer.area}”, never the address or the way in.</p>
            <Button type="button" className="tap-target" loading={makeTable.isPending} disabled={makeTable.isPending}
              onClick={() => makeTable.mutate({ place_id: offer.place.id, area_hint: offer.area })}>
              Make this your tea space
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
