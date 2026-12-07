import { api } from '../../../lib/api';
import {
  fairGuidance, fairImportTitle, fairShots, loadFairDay, saveFairDay, shotFileName,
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
export async function sendFairShots(accountId: string, onProgress: () => void): Promise<void> {
  let day = loadFairDay(accountId);
  if (!day) return;
  const save = (next: FairDay) => { day = next; saveFairDay(accountId, next); onProgress(); };

  if (!day.journeyId) {
    try {
      await api.curateContext.createJourney({ id: day.fairId, name: day.name, started_at: new Date(day.startedAt).toISOString() } as never);
      save({ ...day, journeyId: day.fairId });
    } catch {
      // A retry after the first call landed: the journey is already there.
      const { journeys } = await api.curateContext.listJourneys();
      if (journeys.some(j => j.id === day!.fairId)) save({ ...day, journeyId: day.fairId });
      // Otherwise carry on without one: the journey only groups the imports.
    }
  }

  const shots = await fairShots.list(accountId, day.fairId);
  const counts = new Map<string, number>();
  for (const shot of shots) {
    const key = shot.kind === 'bag' ? `bag-${shot.maker}-${shot.bag}` : `card-${shot.maker}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (shot.sent) continue;
    const importId = await ensureImport(accountId, day!, shot.maker, save);
    try {
      if (shot.kind === 'price') {
        await api.curateImports.addSource(importId, { kind: 'paste', pasted_text: `Bag ${shot.bag} price: ${shot.text}`, idempotency_key: shot.id });
      } else if (shot.blob) {
        const file = new File([shot.blob], shotFileName(shot, counts.get(shot.kind === 'bag' ? `bag-${shot.maker}-${shot.bag}` : `card-${shot.maker}`)!), { type: shot.blob.type || 'image/jpeg' });
        await api.curateImports.uploadEvidence(importId, file, shot.id);
      }
      await fairShots.put({ ...shot, sent: true, error: undefined });
      onProgress();
    } catch (error) {
      await fairShots.put({ ...shot, error: error instanceof Error ? error.message : 'Not sent yet' });
      onProgress();
      throw error;
    }
  }

  // Read each closed maker whose shots are all sent, one at a time.
  const after = await fairShots.list(accountId, day.fairId);
  day = loadFairDay(accountId) ?? day;
  for (const maker of Object.values(day.makers)) {
    if (!maker.closed || !maker.importId || maker.reading !== 'none') continue;
    const mine = after.filter(s => s.maker === maker.n);
    if (!mine.length || mine.some(s => !s.sent)) continue;
    save({ ...day!, makers: { ...day!.makers, [maker.n]: { ...maker, reading: 'asked' } } });
    try {
      await api.curateImports.analyze(maker.importId);
      const latest = loadFairDay(accountId) ?? day!;
      save({ ...latest, makers: { ...latest.makers, [maker.n]: { ...latest.makers[maker.n], reading: 'done' } } });
    } catch {
      const latest = loadFairDay(accountId) ?? day!;
      save({ ...latest, makers: { ...latest.makers, [maker.n]: { ...latest.makers[maker.n], reading: 'failed' } } });
    }
  }
}

async function ensureImport(accountId: string, day: FairDay, maker: number, save: (d: FairDay) => void): Promise<string> {
  const latest = loadFairDay(accountId) ?? day!;
  const known = latest.makers[maker]?.importId;
  if (known) return known;
  const created = await api.curateImports.create({
    title: fairImportTitle(latest.name, maker),
    journey_id: latest.journeyId,
    source_kind: 'paste',
    pasted_text: fairGuidance(latest.name, maker),
    idempotency_key: `fair-${latest.fairId}-maker-${maker}`,
  });
  const importId = created.batch.id;
  const now = loadFairDay(accountId) ?? latest;
  save({ ...now, makers: { ...now.makers, [maker]: { ...(now.makers[maker] ?? { n: maker, closed: false, reading: 'none' }), importId } } });
  return importId;
}

/** Shots on the phone that have not reached Curate yet. */
export const unsent = (shots: FairShot[]) => shots.filter(s => !s.sent).length;
