/**
 * Clips live in IndexedDB. Metadata and video data are in separate stores so
 * that listing clips never touches the (large) videos, and each write or delete
 * covers both stores in one transaction so they cannot drift apart.
 *
 * The clip being recorded is also written here a chunk at a time, as "pending",
 * so that it survives the app being closed before it can be finished.
 */
export interface ClipMeta {
  id: number;
  startedAt: number;
  durationMs: number;
  size: number;
  mimeType: string;
  width: number;
  height: number;
  locked: boolean;
  thumbnail?: string;
}

export type NewClip = Omit<ClipMeta, 'id'>;

export interface PendingClip extends Omit<NewClip, 'durationMs' | 'size'> {
  key: string;
  /** The page that is recording it. */
  session: string;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | undefined;

function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('wdashcam', 2);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (event.oldVersion < 1) {
        db.createObjectStore('clips', { keyPath: 'id', autoIncrement: true });
        db.createObjectStore('videos');
      }
      db.createObjectStore('pending', { keyPath: 'key' });
      db.createObjectStore('chunks');
    };
    request.onsuccess = () => {
      // Let a newer version of the app upgrade the database.
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function transact<T>(
  mode: IDBTransactionMode,
  work: (
    clips: IDBObjectStore,
    videos: IDBObjectStore,
    pending: IDBObjectStore,
    chunks: IDBObjectStore,
  ) => () => T,
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['clips', 'videos', 'pending', 'chunks'], mode);
    const result = work(
      tx.objectStore('clips'),
      tx.objectStore('videos'),
      tx.objectStore('pending'),
      tx.objectStore('chunks'),
    );
    tx.oncomplete = () => resolve(result());
    tx.onabort = () => reject(tx.error);
  });
}

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export function onClipsChanged(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Newest first. */
export async function listClips(): Promise<ClipMeta[]> {
  const clips = await transact('readonly', (store) => {
    const request = store.getAll();
    return () => request.result as ClipMeta[];
  });
  return clips.sort((a, b) => b.startedAt - a.startedAt);
}

/** Every chunk of one pending clip: keys are [clip key, sequence number]. */
const chunksOf = (key: string) => IDBKeyRange.bound([key, 0], [key, Number.MAX_SAFE_INTEGER]);

/** Adds a finished clip and, in the same transaction, drops its pending copy. */
export async function addClip(meta: NewClip, video: Blob, pendingKey?: string) {
  const id = await transact('readwrite', (clips, videos, pending, chunks) => {
    if (pendingKey) {
      pending.delete(pendingKey);
      chunks.delete(chunksOf(pendingKey));
    }
    const request = clips.add(meta);
    request.onsuccess = () => videos.put(video, request.result);
    return () => request.result as number;
  });
  changed();
  return id;
}

export function addChunk(clip: PendingClip, sequence: number, chunk: Blob) {
  return transact('readwrite', (_, __, pending, chunks) => {
    pending.put(clip);
    chunks.put(chunk, [clip.key, sequence]);
    return () => undefined;
  });
}

export function discardPending(key: string) {
  return transact('readwrite', (_, __, pending, chunks) => {
    pending.delete(key);
    chunks.delete(chunksOf(key));
    return () => undefined;
  });
}

async function listPending() {
  return transact('readonly', (_, __, pending) => {
    const request = pending.getAll();
    return () => request.result as PendingClip[];
  });
}

/** The pages that have left, or are still recording, a pending clip. */
export async function pendingSessions() {
  return [...new Set((await listPending()).map((clip) => clip.session))];
}

/** Turns a page's pending clips into ordinary ones. Only for a page that has stopped recording. */
export async function recoverSession(session: string) {
  for (const { key, session: owner, updatedAt, ...meta } of await listPending()) {
    if (owner !== session) continue;
    const parts = await transact('readonly', (_, __, ___, chunks) => {
      const request = chunks.getAll(chunksOf(key));
      return () => request.result as Blob[];
    });
    // The first chunk can be nothing but the file header, which won't play.
    if (parts.length < 2) {
      await discardPending(key);
      continue;
    }
    const video = new Blob(parts, { type: meta.mimeType });
    await addClip({ ...meta, durationMs: updatedAt - meta.startedAt, size: video.size }, video, key);
  }
}

export function getVideo(id: number) {
  return transact('readonly', (_, videos) => {
    const request = videos.get(id);
    return () => request.result as Blob | undefined;
  });
}

export async function setLocked(id: number, locked: boolean) {
  await transact('readwrite', (clips) => {
    const request = clips.get(id);
    request.onsuccess = () => {
      if (request.result) clips.put({ ...request.result, locked });
    };
    return () => undefined;
  });
  changed();
}

/** Deletes the clips `pick` returns, reading and deleting in one transaction. */
async function removeWhere(pick: (all: ClipMeta[]) => ClipMeta[]) {
  const count = await transact('readwrite', (clips, videos) => {
    let removed = 0;
    const request = clips.getAll();
    request.onsuccess = () => {
      for (const { id } of pick(request.result as ClipMeta[])) {
        clips.delete(id);
        videos.delete(id);
        removed++;
      }
    };
    return () => removed;
  });
  if (count) changed();
  return count;
}

const unlockedOldestFirst = (all: ClipMeta[]) =>
  all.filter((c) => !c.locked).sort((a, b) => a.startedAt - b.startedAt);

export const deleteClip = (id: number) => removeWhere((all) => all.filter((c) => c.id === id));

export const deleteUnlocked = () => removeWhere(unlockedOldestFirst);

export const deleteOldestUnlocked = () => removeWhere((all) => unlockedOldestFirst(all).slice(0, 1));

/** Keeps the newest `max` unlocked clips. Locked clips are kept and don't count. */
export const rotate = (max: number) =>
  removeWhere((all) => {
    const unlocked = unlockedOldestFirst(all);
    return unlocked.slice(0, Math.max(0, unlocked.length - max));
  });
