/**
 * Fair capture keeps every shot on the phone first (IndexedDB), so a fair's
 * weak Wi-Fi never stops the camera. The sender (`fairSender.ts`) moves the
 * shots into Curate imports when it can: one import per maker, the card and
 * the bags as its evidence, then the import's own analysis reads them.
 *
 * The plan of the day (which maker is open, the next bag number, each maker's
 * import) is small and lives in localStorage, keyed by account.
 */

/** A note is a line for the analysis, such as "leave out this photo". */
export type FairShotKind = 'card' | 'bag' | 'price' | 'note';

export interface FairShot {
  id: string;
  accountId: string;
  fairId: string;
  maker: number;
  kind: FairShotKind;
  /** The code written on the bag this shot is (bag) or is about (price): a kind letter and its number, "D4". */
  bag?: string;
  blob?: Blob;
  text?: string;
  createdAt: number;
  sent: boolean;
  /** The last reason a send failed, kept so the list can say "will retry". */
  error?: string;
  /** The file name the photo was sent under, so a removal can name it. */
  fileName?: string;
  /** Taken out after it was sent: hidden here, and a note tells the analysis to leave it out. */
  removed?: boolean;
}

export interface FairMaker {
  n: number;
  importId?: string;
  closed: boolean;
  /** none: not asked; asked: analysis requested; done / failed: its answer. */
  reading: 'none' | 'asked' | 'done' | 'failed';
  /** Which analysis is still waiting for its answer, including across reloads. */
  askedAt?: number;
  /** The whole maker taken out; its import is set aside once the phone can reach Curate. */
  removed?: boolean;
  abandoned?: boolean;
}

/** The kinds a bag can be marked with, letter first (Fable, 2026-12-07). O, I, L, S, Z,
 *  B, Q, C and V are left out: handwritten they read as 0, 1, 5, 2, 8, 0, G and U. */
export const FAIR_KINDS: { letter: string; word: string; covers: string }[] = [
  { letter: 'G', word: 'Green', covers: 'green tea' },
  { letter: 'W', word: 'White', covers: 'white tea' },
  { letter: 'Y', word: 'Yellow', covers: 'yellow tea' },
  { letter: 'R', word: 'Red', covers: 'red tea (hong cha)' },
  { letter: 'H', word: 'Dark', covers: 'hei cha: Liu Bao, Fu brick, Anhua' },
  { letter: 'J', word: 'Scented', covers: 'jasmine and other flower-scented tea' },
  { letter: 'D', word: 'Dan Cong', covers: 'Dan Cong' },
  { letter: 'K', word: 'Rock', covers: 'Wuyi rock tea (yancha)' },
  { letter: 'U', word: 'Oolong', covers: 'every other oolong' },
  { letter: 'P', word: 'Sheng', covers: 'raw puer' },
  { letter: 'F', word: 'Shou', covers: 'ripe puer' },
  { letter: 'X', word: 'Not sure', covers: 'not sure, or anything else' },
];
export const fairKindWord = (letter: string) => FAIR_KINDS.find(k => k.letter === letter)?.word ?? '';

export interface FairDay {
  fairId: string;
  name: string;
  journeyId?: string;
  maker: number;
  /** The kind chosen for the next bag; it stays until changed. */
  kind: string;
  /** The next number for each kind. It runs on from fair to fair, so a code is never given twice. */
  next: Record<string, number>;
  makers: Record<number, FairMaker>;
  startedAt: number;
}

const DATABASE_NAME = 'teajia-fair-capture';
const STORE = 'shots';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('This phone cannot keep photos right now.'));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error ?? request.error);
      tx.onabort = () => reject(tx.error ?? new Error('Saving on the phone was stopped.'));
    });
  } finally {
    db.close();
  }
}

// Some WebKit storage modes accept bytes but reject Blob values. Keep the same
// key and record, and turn bytes back into a Blob before display or upload.
type StoredShot = Omit<FairShot, 'blob'> & { blob?: Blob | ArrayBuffer; blobType?: string };

function readShot({ blob, blobType, ...fields }: StoredShot): FairShot {
  if (blob instanceof ArrayBuffer) return { ...fields, blob: new Blob([blob], { type: blobType }) };
  return blob ? { ...fields, blob } : fields;
}

export const fairShots = {
  async put(shot: FairShot): Promise<void> {
    try {
      await withStore('readwrite', store => store.put(shot));
    } catch (error) {
      if (!shot.blob || !(error instanceof DOMException)
        || (error.name !== 'DataCloneError' && !(error.name === 'UnknownError' && /blob|file/i.test(error.message)))) throw error;
      const stored: StoredShot = { ...shot, blob: await shot.blob.arrayBuffer(), blobType: shot.blob.type };
      await withStore('readwrite', store => store.put(stored));
    }
  },
  delete: (id: string) => withStore('readwrite', store => store.delete(id)).then(() => undefined),
  async get(id: string): Promise<FairShot | undefined> {
    const row = await withStore<StoredShot | undefined>('readonly', store => store.get(id));
    return row && readShot(row);
  },
  async list(accountId: string, fairId: string): Promise<FairShot[]> {
    const all = await withStore<StoredShot[]>('readonly', store => store.getAll());
    return all.filter(s => s.accountId === accountId && s.fairId === fairId).map(readShot).sort((a, b) => a.createdAt - b.createdAt);
  },
};

const dayKey = (accountId: string) => `teajia.fair.${accountId}`;

export function todayFairName(now = new Date()): string {
  return `Tea fair ${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export function newFairDay(now = Date.now(), previous?: FairDay | null): FairDay {
  return { fairId: crypto.randomUUID(), name: todayFairName(new Date(now)), maker: 1, kind: previous?.kind ?? 'X', next: { ...(previous?.next ?? {}) }, makers: { 1: { n: 1, closed: false, reading: 'none' } }, startedAt: now };
}

/** The code the next bag of this kind gets: "D4". */
export const nextCode = (day: FairDay, kind = day.kind) => `${kind}${day.next[kind] ?? 1}`;

/** Gives the next code of the chosen kind and moves that kind's count on. */
export function takeCode(day: FairDay): { code: string; day: FairDay } {
  const n = day.next[day.kind] ?? 1;
  return { code: `${day.kind}${n}`, day: { ...day, next: { ...day.next, [day.kind]: n + 1 } } };
}

export function loadFairDay(accountId: string): FairDay | null {
  try {
    const raw = localStorage.getItem(dayKey(accountId));
    if (!raw) return null;
    const day = JSON.parse(raw) as FairDay;
    return { ...day, kind: day.kind ?? 'X', next: day.next ?? {} };
  } catch {
    return null;
  }
}

export function saveFairDay(accountId: string, day: FairDay) {
  localStorage.setItem(dayKey(accountId), JSON.stringify(day));
}

/** Closes the open maker and opens the next one. A maker with nothing shot is
 *  reused rather than skipped, so the numbers stay without gaps. */
export function nextMaker(day: FairDay, hasShots: (maker: number) => boolean): FairDay {
  if (!hasShots(day.maker)) return day;
  const n = day.maker + 1;
  return {
    ...day,
    maker: n,
    makers: { ...day.makers, [day.maker]: { ...day.makers[day.maker], closed: true }, [n]: { n, closed: false, reading: 'none' } },
  };
}

/** What the import's analysis is told about one maker's photos. */
export function fairGuidance(dayName: string, maker: number): string {
  return [
    `${dayName}, maker ${maker}. Free tea samples handed to us at a tea fair by ONE maker.`,
    'Photos named card-*.jpg are this maker\'s business card, WeChat QR code or WeChat screenshot: read the maker\'s name, company, phone, WeChat id and place from them and use them for the vendor (one vendor for every bag).',
    'Photos named bag-CODE-*.jpg are sample bag CODE, for example bag-D4-1.jpg is bag D4 (the code is also handwritten on the bag). Each bag code is ONE tea. Several photos of the same code are the same tea.',
    `The code's letter is the kind Adrian guessed at the stand: ${FAIR_KINDS.map(k => `${k.letter} ${k.covers}`).join('; ')}. Trust the bag over the letter if they differ, but never change the code.`,
    'Adrian finds each sample by its handwritten code for good: begin every tea\'s notes with "Fair bag D4" (its code) and never drop or change that code.',
    'Every tea is a received sample: inventory purpose sample, acquired, never bought, no weight needed.',
    'Translate every Chinese name into plain English and keep the Chinese name as written. Write down every word on the bag (place, year, season, grade, cultivar, process).',
    'Lines like "Bag D4 price: ..." are the price the maker asked for that bag, in yuan unless said otherwise.',
  ].join('\n');
}

export function fairImportTitle(dayName: string, maker: number): string {
  return `${dayName} · maker ${maker}`;
}

export function shotFileName(shot: FairShot, index: number): string {
  return shot.kind === 'bag' ? `bag-${shot.bag}-${index}.jpg` : `card-${index}.jpg`;
}

/** The bag codes a maker's shots hold in the order given, a run of one kind
 *  collapsed: "K1–K3, D1". */
export function bagRange(shots: FairShot[]): string {
  const codes = [...new Set(shots.filter(s => s.kind === 'bag' && s.bag).map(s => s.bag!))];
  if (!codes.length) return 'No bags yet';
  const parts: string[] = [];
  let i = 0;
  while (i < codes.length) {
    const [, letter, num] = /^([A-Z]+)(\d+)$/.exec(codes[i]) ?? [, codes[i], ''];
    let j = i;
    while (j + 1 < codes.length && codes[j + 1] === `${letter}${Number(num) + (j + 1 - i)}`) j++;
    parts.push(j > i ? `${codes[i]}–${codes[j]}` : codes[i]);
    i = j + 1;
  }
  return parts.join(', ');
}

/** What the analysis is told when a shot already sent is taken out. */
export function removalNote(shot: FairShot): string {
  if (shot.kind === 'price') return `Ignore the line "Bag ${shot.bag} price: ${shot.text}": Adrian took it out as a mistake.`;
  return `Leave out the photo ${shot.fileName ?? (shot.kind === 'card' ? 'of the card' : `of bag ${shot.bag}`)}: Adrian took it out as a mistake. It is not evidence for any tea or for the maker.`;
}

/** The shots still showing: not taken out, nor any shot of a maker taken out. */
export const shownShots = (shots: FairShot[], day: FairDay) =>
  shots.filter(s => !s.removed && s.kind !== 'note' && !day.makers[s.maker]?.removed);
