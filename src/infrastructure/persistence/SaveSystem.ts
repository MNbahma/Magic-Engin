import type { StorageLike } from './SettingsStore';

export interface PlayerProfile {
  version: 1;
  bestWave: number;
  totalRuns: number;
  totalEnemiesDefeated: number;
  unlockedUpgrades: string[];
}

const KEY = 'runebound.profile.v1';
const EMPTY: PlayerProfile = {
  version: 1, bestWave: 0, totalRuns: 0, totalEnemiesDefeated: 0, unlockedUpgrades: [],
};
function defaultStorage(): StorageLike | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage; } catch { return undefined; }
}

/** Versioned save data. Invalid or old data safely falls back to a clean profile. */
export class SaveSystem {
  profile: PlayerProfile;
  constructor(private storage: StorageLike | undefined = defaultStorage()) {
    this.profile = this.load();
  }

  recordRun(wave: number, defeated: number) {
    this.profile.totalRuns += 1;
    this.profile.bestWave = Math.max(this.profile.bestWave, Math.max(0, Math.floor(Number.isFinite(wave) ? wave : 0)));
    this.profile.totalEnemiesDefeated += Math.max(0, Math.floor(Number.isFinite(defeated) ? defeated : 0));
    this.persist();
  }

  unlock(id: string) {
    if (id && !this.profile.unlockedUpgrades.includes(id)) {
      this.profile.unlockedUpgrades.push(id);
      this.persist();
    }
  }

  reset() {
    this.profile = { ...EMPTY, unlockedUpgrades: [] };
    this.persist();
  }

  private load(): PlayerProfile {
    try {
      const raw = this.storage?.getItem(KEY);
      if (!raw) return { ...EMPTY, unlockedUpgrades: [] };
      const data = JSON.parse(raw) as Partial<PlayerProfile>;
      if (data.version !== 1 || !Number.isFinite(data.bestWave) ||
          !Number.isFinite(data.totalRuns) || !Number.isFinite(data.totalEnemiesDefeated) ||
          !Array.isArray(data.unlockedUpgrades)) return { ...EMPTY, unlockedUpgrades: [] };
      return {
        version: 1,
        bestWave: Math.max(0, Math.floor(data.bestWave!)),
        totalRuns: Math.max(0, Math.floor(data.totalRuns!)),
        totalEnemiesDefeated: Math.max(0, Math.floor(data.totalEnemiesDefeated!)),
        unlockedUpgrades: data.unlockedUpgrades.filter((id): id is string => typeof id === 'string').slice(0, 100),
      };
    } catch {
      return { ...EMPTY, unlockedUpgrades: [] };
    }
  }

  private persist() {
    try { this.storage?.setItem(KEY, JSON.stringify(this.profile)); } catch {
      // In-memory progress remains available for the current run.
    }
  }
}
