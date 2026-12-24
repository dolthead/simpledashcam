import { useSyncExternalStore } from 'react';
import {
  addChunk,
  addClip,
  deleteOldestUnlocked,
  discardPending,
  pendingSessions,
  recoverSession,
  rotate,
  type PendingClip,
} from './clipStore';
import { getSettings, updateSettings, videoBitrate } from './settings';

export interface RecorderState {
  stream: MediaStream | null;
  recording: boolean;
  clipStartedAt: number;
  lockCurrent: boolean;
  width: number;
  height: number;
  error: string | null;
}

interface Segment {
  recorder: MediaRecorder;
  /** What is written to storage alongside each chunk. */
  clip: PendingClip;
}

// Identifies this page's pending clips. The lock is released by the browser when
// the page goes away, however it goes away.
const session = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const LOCK_PREFIX = 'wdashcam.session.';

// Preferred first. MP4 is what phone photo libraries accept.
const MIME_TYPES = [
  'video/mp4;codecs=avc1.640033',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=h264',
  'video/webm;codecs=vp9',
  'video/webm',
];

const SIZES = {
  // Capped at 4K: asked for more, a phone may offer a 4:3 mode that is too big
  // for H.264 players to decode.
  max: { width: 3840, height: 2160 },
  '1080': { width: 1920, height: 1080 },
  '720': { width: 1280, height: 720 },
};

let state: RecorderState = {
  stream: null,
  recording: false,
  clipStartedAt: 0,
  lockCurrent: false,
  width: 0,
  height: 0,
  error: null,
};
const listeners = new Set<() => void>();

function set(patch: Partial<RecorderState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

let segment: Segment | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let preview: HTMLVideoElement | null = null;
let previewWanted = false;
let resumeOnShow = false;
let wakeLock: WakeLockSentinel | null = null;
const rejectedTypes = new Set<string>();

// Camera operations run one at a time so that fast taps and tab switches can't race.
let queue: Promise<unknown> = Promise.resolve();
function enqueue(work: () => Promise<void> | void) {
  const next = queue.then(work).catch((error) => {
    console.error(error);
    set({ error: describe(error) });
  });
  queue = next;
  return next;
}

function describe(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  if (name === 'NotAllowedError') return 'Camera access was denied. Allow it in your browser or system settings.';
  if (name === 'NotFoundError') return 'No camera was found.';
  return error instanceof Error ? error.message : String(error);
}

async function openCamera() {
  if (state.stream) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera is unavailable. The app must be opened over HTTPS.');
  }
  const { resolution, camera, audio } = getSettings();
  const video: MediaTrackConstraints = {
    facingMode: { ideal: camera },
    width: { ideal: SIZES[resolution].width },
    height: { ideal: SIZES[resolution].height },
    frameRate: { ideal: 30 },
  };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video, audio });
  } catch (error) {
    if (!audio) throw error;
    // A refused microphone shouldn't stop the dash cam.
    stream = await navigator.mediaDevices.getUserMedia({ video });
  }
  const [track] = stream.getVideoTracks();
  track.addEventListener('ended', () => {
    if (state.stream !== stream) return;
    void enqueue(async () => {
      resumeOnShow ||= state.recording;
      await stopRecording();
      closeCamera();
      set({ error: 'The camera was interrupted.' });
    });
  });
  const { width = 0, height = 0 } = track.getSettings();
  set({ stream, width, height, error: null });
}

function closeCamera() {
  state.stream?.getTracks().forEach((t) => t.stop());
  set({ stream: null });
}

function captureThumbnail() {
  if (!preview?.videoWidth) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = Math.round((160 * preview.videoHeight) / preview.videoWidth);
  canvas.getContext('2d')?.drawImage(preview, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.7);
}

async function save({ clip }: Segment, chunks: Blob[]) {
  const video = new Blob(chunks, { type: clip.mimeType });
  if (!video.size) return discardPending(clip.key);
  const meta = {
    startedAt: clip.startedAt,
    durationMs: Date.now() - clip.startedAt,
    size: video.size,
    mimeType: video.type,
    width: clip.width,
    height: clip.height,
    locked: clip.locked,
    thumbnail: clip.thumbnail,
  };
  for (;;) {
    try {
      await addClip(meta, video, clip.key);
      break;
    } catch (error) {
      // Out of space: give up the oldest unlocked clip and try again.
      if ((error as Error)?.name === 'QuotaExceededError' && (await deleteOldestUnlocked())) continue;
      set({ error: 'Could not save a clip. Storage may be full of locked clips.' });
      void enqueue(stopRecording);
      return;
    }
  }
  await rotate(getSettings().maxClips);
}

const pendingSaves = new Set<Promise<void>>();
let segmentCount = 0;

function startSegment(): Segment {
  const stream = state.stream!;
  const { quality } = getSettings();
  const { width = 0, height = 0 } = stream.getVideoTracks()[0].getSettings();
  const mimeType = MIME_TYPES.find((t) => !rejectedTypes.has(t) && MediaRecorder.isTypeSupported(t));
  if (!mimeType) throw new Error('This browser cannot record video from this camera.');

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: videoBitrate(width, height, quality),
    // Chrome holds MP4 data back until the next keyframe, several seconds by
    // default. Frequent keyframes keep the stored backup close to live.
    videoKeyFrameIntervalDuration: 1000,
  } as MediaRecorderOptions);
  const startedAt = Date.now();
  const clip: PendingClip = {
    key: `${session}-${++segmentCount}`,
    session,
    startedAt,
    updatedAt: startedAt,
    mimeType: mimeType.split(';')[0],
    width,
    height,
    locked: false,
  };
  const seg: Segment = { recorder, clip };
  const chunks: Blob[] = [];
  let failed = false;
  let finished: () => void;
  const done = new Promise<void>((resolve) => (finished = resolve));
  pendingSaves.add(done);

  recorder.ondataavailable = (e) => {
    if (!e.data.size) return;
    chunks.push(e.data);
    clip.mimeType = (recorder.mimeType || mimeType).split(';')[0];
    clip.updatedAt = Date.now();
    // Only a backup, so a failure here (such as a full disk) is left for save() to handle.
    addChunk({ ...clip }, chunks.length, e.data).catch((error) => console.warn(error));
  };
  recorder.onerror = () => {
    failed = true;
  };
  recorder.onstop = () => {
    // Still the current segment means the browser stopped it, not us.
    if (segment === seg) {
      // Some browsers accept a format and then fail to encode it; try the next.
      if (failed || Date.now() - startedAt < 1000) rejectedTypes.add(mimeType);
      segment = null;
      void enqueue(() => {
        // A dead camera is handled by its 'ended' listener instead.
        if (state.recording && stream.getVideoTracks()[0].readyState === 'live') beginSegment();
      });
    }
    void save(seg, chunks)
      .catch((error) => set({ error: describe(error) }))
      .finally(() => {
        pendingSaves.delete(done);
        finished();
      });
  };

  try {
    recorder.start(1000);
  } catch {
    pendingSaves.delete(done);
    rejectedTypes.add(mimeType);
    return startSegment();
  }
  setTimeout(() => {
    if (segment === seg) clip.thumbnail = captureThumbnail();
  }, 500);
  return seg;
}

/** Starts the next clip before ending the previous one, to avoid a gap. */
function beginSegment() {
  clearTimeout(timer);
  const previous = segment;
  try {
    segment = startSegment();
  } catch (error) {
    void enqueue(stopRecording);
    throw error;
  }
  if (previous && previous.recorder.state !== 'inactive') previous.recorder.stop();
  set({ recording: true, clipStartedAt: segment.clip.startedAt, lockCurrent: false });
  timer = setTimeout(() => void enqueue(() => {
    if (state.recording) beginSegment();
  }), getSettings().clipSeconds * 1000);
}

async function keepAwake() {
  if (!getSettings().keepAwake || !('wakeLock' in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
  } catch {
    // Refused (e.g. low battery). Recording still works while the screen is on.
  }
}

async function startRecording() {
  if (state.recording) return;
  await openCamera();
  if (typeof MediaRecorder === 'undefined') throw new Error('This browser cannot record video.');
  // Ask the browser not to evict our clips when the device runs low on space.
  void navigator.storage?.persist?.().catch(() => false);
  rejectedTypes.clear();
  set({ error: null });
  beginSegment();
  await keepAwake();
}

async function stopRecording() {
  clearTimeout(timer);
  const last = segment;
  segment = null;
  set({ recording: false, lockCurrent: false });
  if (last && last.recorder.state !== 'inactive') last.recorder.stop();
  await wakeLock?.release().catch(() => undefined);
  wakeLock = null;
  await Promise.all(pendingSaves);
}

export const recorder = {
  getState: () => state,
  start: () => enqueue(startRecording),
  stop: () =>
    enqueue(async () => {
      resumeOnShow = false;
      await stopRecording();
      if (!previewWanted) closeCamera();
    }),
  /**
   * Switches between the rear and front cameras. A recording can't move to
   * another camera, so the current clip is saved and a new one started.
   */
  flip: () =>
    enqueue(async () => {
      const wasRecording = state.recording;
      await stopRecording();
      closeCamera();
      updateSettings({ camera: getSettings().camera === 'user' ? 'environment' : 'user' });
      if (wasRecording) await startRecording();
      else await openCamera();
    }),
  toggleLock() {
    if (!segment) return;
    segment.clip.locked = !segment.clip.locked;
    set({ lockCurrent: segment.clip.locked });
  },
  /** Called as the Record tab is shown and hidden. Recording continues either way. */
  showPreview(wanted: boolean) {
    previewWanted = wanted;
    return enqueue(async () => {
      if (previewWanted) await openCamera();
      else if (!state.recording) closeCamera();
    });
  },
  setPreviewElement(element: HTMLVideoElement | null) {
    preview = element;
  },
  /** Reopens the camera so that changed camera settings apply. */
  reconfigure: () =>
    enqueue(async () => {
      if (state.recording) return;
      closeCamera();
      if (previewWanted) await openCamera();
    }),
};

// Browsers suspend the camera in the background, so save what we have right away
// and pick up again when the app comes back.
document.addEventListener('visibilitychange', () => {
  const hidden = document.visibilityState === 'hidden';
  // The app may be closing: get the latest footage into storage without waiting.
  if (hidden && segment?.recorder.state === 'recording') segment.recorder.requestData();
  void enqueue(async () => {
    if (hidden) {
      resumeOnShow ||= state.recording;
      await stopRecording();
      closeCamera();
    } else if (resumeOnShow) {
      resumeOnShow = false;
      await startRecording();
    } else if (previewWanted) {
      await openCamera();
    }
  });
});

/** Saves whatever was being recorded when the app was last closed. */
async function recoverUnfinished() {
  for (const other of await pendingSessions()) {
    if (other === session) continue;
    const recover = async () => {
      await recoverSession(other);
      await rotate(getSettings().maxClips);
    };
    // Waits for the page that was recording to be gone: straight after a reload
    // it may not be yet, and in another open tab it may still be recording.
    if (navigator.locks) void navigator.locks.request(LOCK_PREFIX + other, recover);
    else await recover();
  }
}

void navigator.locks?.request(LOCK_PREFIX + session, () => new Promise<never>(() => {}));
void recoverUnfinished().catch((error) => console.error(error));

export const useRecorder = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, recorder.getState);
