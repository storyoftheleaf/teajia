import { api } from '../../../lib/api';
import {
  fairGuidance, fairImportTitle, fairShots, loadFairDay, removalNote, saveFairDay, shotFileName,
  type FairDay, type FairShot,
} from './fairStore';

/**
 * Sends the day's shots into Curate, oldest first, one at a time. Every call
 * is safe to repeat: the journey and the import carry ids made on the phone,
 * a photo carries its own shot id, so a retry after a dropped connection
 * lands on the same record instead of a second one.
 *
 * A maker that is closed and fully sent is handed to the import's analysis,
 * which reads the card and the bags, translates and matches the vendor.
 */
export async function sendFairShots(accountId: string, onProgress: () => void, stillActive: () => boolean): Promise<void> {
  const day = loadFairDay(accountId);
  if (!day || !stillActive()) return;
  // A response can arrive after another photo, a new fair or a shop switch.
  // Only patch the latest copy of the fair that started this round.
  const current = () => {
    const latest = stillActive() && loadFairDay(accountId);
    return latest && latest.fairId === day.fairId ? latest : null;
  };
  const save = (next: FairDay) => { saveFairDay(accountId, next); onProgress(); };

  if (!day.journeyId) {
    let created = false;
    try {
      await api.curateContext.createJourney({ id: day.fairId, name: day.name, started_at: new Date(day.startedAt).toISOString() } as never);
      created = true;
    } catch {
      // A retry after the first call landed: the journey is already there.
      if (!current()) return;
      const { journeys } = await api.curateContext.listJourneys();
      created = journeys.some(j => j.id === day.fairId);
      // Otherwise carry on without one: the journey only groups the imports.
    }
    const latest = current();
    if (!latest) return;
    if (created) save({ ...latest, journeyId: day.fairId });
  }

  // A maker taken out: set its import aside, once.
  for (const maker of Object.values(day.makers)) {
    if (!maker.removed || maker.abandoned || !maker.importId) continue;
    await api.curateImports.abandon(maker.importId);
    const latest = current();
    if (!latest) return;
    save({ ...latest, makers: { ...latest.makers, [maker.n]: { ...latest.makers[maker.n], abandoned: true } } });
  }

  const shots = await fairShots.list(accountId, day.fairId);
  const counts = new Map<string, number>();
  for (const shot of shots) {
    // A price line is not a photo: it must not move the numbers in the photos' file names.
    const key = shot.kind === 'bag' ? `bag-${shot.maker}-${shot.bag}` : shot.kind === 'card' ? `card-${shot.maker}` : '';
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    const latest = current();
    if (!latest) return;
    if (shot.sent || latest.makers[shot.maker]?.removed) continue;
    const importId = await ensureImport(latest, shot.maker, current, save);
    const ready = current();
    if (!importId || !ready) return;
    if (ready.makers[shot.maker]?.removed) continue;
    try {
      let fileName: string | undefined;
      if (shot.kind === 'price' || shot.kind === 'note') {
        const line = shot.kind === 'price' ? `Bag ${shot.bag} price: ${shot.text}` : shot.text ?? '';
        await api.curateImports.addSource(importId, { kind: 'paste', pasted_text: line, idempotency_key: shot.id });
      } else if (shot.blob) {
        fileName = shotFileName(shot, counts.get(key) ?? 1);
        const file = new File([shot.blob], fileName, { type: shot.blob.type || 'image/jpeg' });
        await api.curateImports.uploadEvidence(importId, file, shot.id);
      }
      const sentShot = { ...shot, sent: true, error: undefined, ...(fileName ? { fileName } : {}) };
      if (await fairShots.get(shot.id)) {
        await fairShots.put(sentShot);
      } else {
        // Taken out while it was on its way: it is in Curate now, so keep it hidden and say to leave it out.
        await fairShots.put({ ...sentShot, removed: true });
        await fairShots.put({ id: crypto.randomUUID(), accountId, fairId: shot.fairId, maker: shot.maker, kind: 'note', createdAt: Date.now(), sent: false, text: removalNote(sentShot) });
      }
      onProgress();
    } catch (error) {
      if (await fairShots.get(shot.id)) await fairShots.put({ ...shot, error: error instanceof Error ? error.message : 'Not sent yet' });
      onProgress();
      // No connection: stop and try the whole queue again next round. A shot the
      // server refused is kept and retried, but never holds up the rest of the day.
      if (typeof navigator !== 'undefined' && !navigator.onLine) throw error;
    }
  }

  // Read each closed maker whose shots are all sent, one at a time.
  const after = await fairShots.list(accountId, day.fairId);
  const remaining = current();
  if (!remaining) return;
  for (const key of Object.keys(remaining.makers)) {
    const before = current();
    if (!before) return;
    const maker = before.makers[Number(key)];
    if (!maker?.closed || !maker.importId || maker.removed || (maker.reading !== 'none' && maker.reading !== 'asked')) continue;
    const mine = after.filter(s => s.maker === maker.n);
    if (!mine.length || mine.some(s => !s.sent)) continue;
    const resume = maker.reading === 'asked';
    const askedAt = resume ? maker.askedAt : Date.now();
    let reading: 'done' | 'failed';
    if (resume) {
      // Reload lost the response. Read the import without starting another
      // analysis. Give an unfinished request its original two-minute window.
      const expired = !askedAt || Date.now() - askedAt >= 120_000;
      try {
        const { batch } = await api.curateImports.get(maker.importId);
        if (batch.analysis_state === 'complete' || batch.analysis_state === 'completed') reading = 'done';
        else if (batch.analysis_state === 'failed' || expired) reading = 'failed';
        else continue;
      } catch {
        if (!expired) continue;
        reading = 'failed';
      }
    } else {
      save({ ...before, makers: { ...before.makers, [maker.n]: { ...maker, reading: 'asked', askedAt } } });
      try {
        await api.curateImports.analyze(maker.importId);
        reading = 'done';
      } catch {
        reading = 'failed';
      }
    }
    // A switched-away shop still owns this reply. Only the matching attempt
    // may settle, and current() gates the next maker's network request.
    const latest = loadFairDay(accountId);
    if (latest?.fairId !== day.fairId) return;
    const pending = latest.makers[maker.n];
    if (!pending?.removed && pending?.importId === maker.importId && pending.reading === 'asked' && pending.askedAt === askedAt) {
      saveFairDay(accountId, { ...latest, makers: { ...latest.makers, [maker.n]: { ...pending, reading, askedAt: undefined } } });
      if (stillActive()) onProgress();
    }
  }
}

async function ensureImport(latest: FairDay, maker: number, current: () => FairDay | null, save: (d: FairDay) => void): Promise<string | null> {
  const known = latest.makers[maker]?.importId;
  if (known) return known;
  const created = await api.curateImports.create({
    title: fairImportTitle(latest.name, maker),
    source_kind: 'paste',
    pasted_text: fairGuidance(latest.name, maker),
    idempotency_key: `fair-${latest.fairId}-maker-${maker}`,
  });
  const importId = created.batch.id;
  // The journey is set after the create, never inside it: a replay of the create
  // is matched on its whole body, so a journey that arrived between two tries
  // would make the replay a conflict for good.
  if (!current()) return null;
  if (latest.journeyId) await api.curateImports.setJourney(importId, latest.journeyId);
  const now = current();
  if (!now) return null;
  save({ ...now, makers: { ...now.makers, [maker]: { ...(now.makers[maker] ?? { n: maker, closed: false, reading: 'none' }), importId } } });
  return importId;
}

/** Shots on the phone that have not reached Curate yet. */
export const unsent = (shots: FairShot[]) => shots.filter(s => !s.sent).length;
