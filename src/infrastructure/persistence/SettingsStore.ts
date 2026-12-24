export type QualityPreset = 'low' | 'medium' | 'high';
export interface GameSettings {
  friendlyFire: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  quality: QualityPreset;
  maxPixelRatio: number;
  showPerformanceStats: boolean;
}
interface SettingsEnvelope { version: 1; settings: GameSettings }
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_SETTINGS: Readonly<GameSettings> = Object.freeze({
  friendlyFire: true,
  masterVolume: 1,
  musicVolume: 0.7,
  sfxVolume: 0.8,
  quality: 'high',
  maxPixelRatio: 1.75,
  showPerformanceStats: false,
});

const KEY = 'runebound.settings.v1';
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function storageOrNull(): StorageLike | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function normalise(input: Partial<GameSettings>): GameSettings {
  const quality = input.quality === 'low' || input.quality === 'medium' || input.quality === 'high'
    ? input.quality : DEFAULT_SETTINGS.quality;
  return {
    friendlyFire: typeof input.friendlyFire === 'boolean' ? input.friendlyFire : DEFAULT_SETTINGS.friendlyFire,
    masterVolume: clamp(Number.isFinite(input.masterVolume) ? Number(input.masterVolume) : 1, 0, 1),
    musicVolume: clamp(Number.isFinite(input.musicVolume) ? Number(input.musicVolume) : 0.7, 0, 1),
    sfxVolume: clamp(Number.isFinite(input.sfxVolume) ? Number(input.sfxVolume) : 0.8, 0, 1),
    quality,
    maxPixelRatio: clamp(Number.isFinite(input.maxPixelRatio) ? Number(input.maxPixelRatio) : 1.75, 0.75, 2),
    showPerformanceStats: typeof input.showPerformanceStats === 'boolean' ? input.showPerformanceStats : false,
  };
}

/** Validated settings with safe browser-storage fallback. */
export class SettingsStore {
  value: GameSettings;
  private storage?: StorageLike;

  constructor(storage: StorageLike | undefined = storageOrNull()) {
    this.storage = storage;
    this.value = this.load();
  }

  update(patch: Partial<GameSettings>) {
    this.value = normalise({ ...this.value, ...patch });
    this.persist();
    return this.value;
  }

  reset() {
    this.value = { ...DEFAULT_SETTINGS };
    this.persist();
    return this.value;
  }

  private load(): GameSettings {
    try {
      const raw = this.storage?.getItem(KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<SettingsEnvelope>;
      if (parsed.version !== 1 || !parsed.settings || typeof parsed.settings !== 'object') {
        return { ...DEFAULT_SETTINGS };
      }
      return normalise(parsed.settings);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private persist() {
    try {
      this.storage?.setItem(KEY, JSON.stringify({ version: 1, settings: this.value } satisfies SettingsEnvelope));
    } catch {
      // Settings remain active for this session when browser storage is unavailable.
    }
  }
}
