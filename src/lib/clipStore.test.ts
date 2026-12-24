import {
  addChunk,
  addClip,
  deleteUnlocked,
  getVideo,
  listClips,
  pendingSessions,
  recoverSession,
  rotate,
  setLocked,
  type PendingClip,
} from './clipStore';

const add = (startedAt: number, locked = false) =>
  addClip(
    { startedAt, durationMs: 1000, size: 1, mimeType: 'video/mp4', width: 2, height: 2, locked },
    new Blob(['x']),
  );
const times = async () => (await listClips()).map((c) => c.startedAt);

beforeEach(async () => {
  for (const c of await listClips()) await setLocked(c.id, false);
  await deleteUnlocked();
});

test('lists newest first', async () => {
  await add(1);
  await add(2);
  expect(await times()).toEqual([2, 1]);
});

test('rotation keeps the newest unlocked clips and every locked one', async () => {
  const oldest = await add(1, true);
  const dropped = await add(2);
  await add(3);
  await add(4);
  await rotate(2);
  expect(await times()).toEqual([4, 3, 1]);
  expect(await getVideo(dropped)).toBeUndefined();
  expect(await getVideo(oldest)).toBeDefined();
});

test('unlocking makes a clip eligible for deletion', async () => {
  const id = await add(1, true);
  await add(2);
  await setLocked(id, false);
  await rotate(1);
  expect(await times()).toEqual([2]);
});

test('recovers an unfinished clip once, for its own page only', async () => {
  const clip: PendingClip = {
    key: 'a-1',
    session: 'a',
    startedAt: 1000,
    updatedAt: 4000,
    mimeType: 'video/mp4',
    width: 2,
    height: 2,
    locked: true,
  };
  await addChunk(clip, 1, new Blob(['x']));
  await addChunk(clip, 2, new Blob(['y']));

  await addChunk({ ...clip, key: 'b-1', session: 'b' }, 1, new Blob(['header only']));
  expect(await pendingSessions()).toEqual(['a', 'b']);

  await recoverSession('a');
  await recoverSession('a');
  expect(await listClips()).toMatchObject([{ startedAt: 1000, durationMs: 3000, locked: true }]);

  await recoverSession('b');
  expect(await listClips()).toHaveLength(1);
  expect(await pendingSessions()).toEqual([]);
});
