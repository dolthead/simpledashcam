import { useSyncExternalStore } from 'react';

export interface Settings {
  resolution: 'max' | '1080' | '720';
  quality: 'high' | 'standard' | 'saver';
  camera: 'environment' | 'user';
  audio: boolean;
  maxClips: number;
  autoStart: boolean;
  keepAwake: boolean;
  /** Length of each clip. Not shown in the UI; tests shorten it. */
  clipSeconds: number;
}

export const SETTINGS_KEY = 'wdashcam.settings';

const defaults: Settings = {
  resolution: '1080',
  quality: 'standard',
  camera: 'environment',
  audio: false,
  maxClips: 60,
  autoStart: false,
  keepAwake: true,
  clipSeconds: 60,
};

function load(): Settings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return { ...defaults };
  }
}

let current = load();
const listeners = new Set<() => void>();

export const getSettings = () => current;

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(current));
  listeners.forEach((l) => l());
}

export const useSettings = () =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getSettings);

const BITS_PER_PIXEL = { high: 0.12, standard: 0.07, saver: 0.04 };

export function videoBitrate(width: number, height: number, quality: Settings['quality']) {
  const bits = width * height * 30 * BITS_PER_PIXEL[quality];
  return Math.round(Math.min(Math.max(bits, 1_000_000), 40_000_000));
}
