// Everything the person chooses, saved on this device.
// If sign-in arrives later (possibly shared with Saorsa), these same values
// can be synced to the account; nothing here depends on it.

export type SceneId = 'forest' | 'misty' | 'ocean' | 'meadow' | 'lake' | 'black';
export type SoundId = 'forest' | 'ocean' | 'birdsong' | 'wind' | 'silence';
export type BellId = 'bowl' | 'chime' | 'birdsong' | 'none';

export interface Settings {
  durationSec: number;
  scene: SceneId;
  sound: SoundId;
  volume: number; // 0..1
  startBell: BellId;
  endBell: BellId;
  intervalBells: number[]; // seconds into the session
  hideTime: boolean; // show only the progress line during a session
}

export const DEFAULTS: Settings = {
  durationSec: 20 * 60,
  scene: 'forest',
  sound: 'birdsong',
  volume: 0.6,
  startBell: 'bowl',
  endBell: 'chime',
  intervalBells: [],
  hideTime: false,
};

const KEY = 'calm.settings.v1';
const WELCOMED = 'calm.welcomed.v1';

function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

export function loadSettings(): Settings {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const s = { ...DEFAULTS, ...JSON.parse(raw) } as Settings;
    s.intervalBells = Array.isArray(s.intervalBells) ? s.intervalBells.filter(n => Number.isFinite(n)) : [];
    return s;
  } catch { return { ...DEFAULTS }; }
}

export function saveSettings(s: Settings): void {
  try { storage()?.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: keep in memory */ }
}

export function hasBeenWelcomed(): boolean {
  try { return storage()?.getItem(WELCOMED) === '1'; } catch { return true; }
}
export function markWelcomed(): void {
  try { storage()?.setItem(WELCOMED, '1'); } catch { /* ignore */ }
}

export const SCENES: { id: SceneId; label: string }[] = [
  { id: 'forest', label: 'Forest' },
  { id: 'misty', label: 'Misty forest' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'meadow', label: 'Meadow' },
  { id: 'lake', label: 'Lake at dusk' },
  { id: 'black', label: 'Black' },
];
export const SOUNDS: { id: SoundId; label: string }[] = [
  { id: 'forest', label: 'Forest' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'birdsong', label: 'Birdsong' },
  { id: 'wind', label: 'Light wind' },
  { id: 'silence', label: 'Silence' },
];
export const BELLS: { id: BellId; label: string }[] = [
  { id: 'bowl', label: 'Singing bowl' },
  { id: 'chime', label: 'Soft chime' },
  { id: 'birdsong', label: 'Birdsong' },
  { id: 'none', label: 'None' },
];

export const label = <T extends string>(list: { id: T; label: string }[], id: T) =>
  list.find(x => x.id === id)?.label ?? id;

/** [hours, minutes, seconds] */
export function parts(sec: number): [number, number, number] {
  const s = Math.max(0, Math.round(sec));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
}
/** 12:00, or 1:05:00 for an hour or more */
export function fmt(sec: number): string {
  const [h, m, s] = parts(sec);
  const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
