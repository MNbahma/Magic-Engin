export type UpgradeId = 'vitality' | 'arcane-flow' | 'focused-casting' | 'swift-dodge' | 'wind-footed';
export interface Upgrade {
  id: UpgradeId;
  title: string;
  description: string;
}
export interface ProgressionModifiers {
  maxHealthBonus: number;
  maxManaBonus: number;
  manaRegenBonus: number;
  spellPowerBonus: number;
  dodgeCooldownMultiplier: number;
  moveSpeedMultiplier: number;
}

const UPGRADES: readonly Upgrade[] = [
  { id: 'vitality', title: 'جان‌سختی', description: 'حداکثر سلامتی ۱۵ واحد افزایش می‌یابد و همان مقدار سلامتی بازیابی می‌شود.' },
  { id: 'arcane-flow', title: 'جریان آرکانی', description: 'حداکثر و مانای فعلی ۲۰ واحد افزایش می‌یابد؛ بازیابی مانا نیز ۲ واحد بر ثانیه بیشتر می‌شود.' },
  { id: 'focused-casting', title: 'تمرکز جادویی', description: 'قدرت طلسم‌ها ۱۲٪ افزایش می‌یابد.' },
  { id: 'swift-dodge', title: 'جاخالی سریع', description: 'زمان بازیابی جاخالی ۱۰٪ کاهش می‌یابد.' },
  { id: 'wind-footed', title: 'گام باد', description: 'سرعت حرکت ۸٪ افزایش می‌یابد.' },
];
const CAPS: Record<UpgradeId, number> = {
  vitality: 3, 'arcane-flow': 3, 'focused-casting': 4, 'swift-dodge': 3, 'wind-footed': 3,
};
const EMPTY: ProgressionModifiers = {
  maxHealthBonus: 0, maxManaBonus: 0, manaRegenBonus: 0, spellPowerBonus: 0,
  dodgeCooldownMultiplier: 1, moveSpeedMultiplier: 1,
};
const DEFAULT_SEED = 0x6d2b79f5;
const REWARD_CHOICES = 3;

function createLevels(): Record<UpgradeId, number> {
  return {
    vitality: 0, 'arcane-flow': 0, 'focused-casting': 0, 'swift-dodge': 0, 'wind-footed': 0,
  };
}

function normaliseSeed(seed: number) {
  const value = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : DEFAULT_SEED;
  return value || DEFAULT_SEED;
}

/**
 * Builds one valid, seeded reward draft per wave.
 * A draft is immutable until one of its offered choices is selected.
 */
export class ProgressionSystem {
  modifiers: ProgressionModifiers = { ...EMPTY };
  private levels = createLevels();
  private randomState: number;
  private activeDraft: UpgradeId[] = [];
  private activeDraftWave = 0;
  private lastOfferedWave = 0;
  private previousDraft: UpgradeId[] = [];

  constructor(seed = DEFAULT_SEED) {
    this.randomState = normaliseSeed(seed);
  }

  offerForWave(wave: number): readonly Upgrade[] {
    if (!Number.isInteger(wave) || wave < 1) return [];
    const level = Math.floor(wave);

    // Repeated calls while the same draft is open return the same choices.
    if (this.activeDraft.length > 0) {
      return this.activeDraftWave === level ? this.resolve(this.activeDraft) : [];
    }
    // A wave can never award a second draft after its first offer was consumed.
    if (level <= this.lastOfferedWave) return [];

    const eligible = (Object.keys(CAPS) as UpgradeId[])
      .filter((id) => this.levels[id] < CAPS[id]);
    this.lastOfferedWave = level;
    if (eligible.length === 0) return [];

    const count = Math.min(REWARD_CHOICES, eligible.length);
    const fresh = eligible.filter((id) => !this.previousDraft.includes(id));
    const pool = fresh.length > 0 ? fresh : eligible;
    const selected: UpgradeId[] = [this.pickWeighted(pool)];

    while (selected.length < count) {
      const remaining = eligible.filter((id) => !selected.includes(id));
      selected.push(this.pickWeighted(remaining));
    }

    this.activeDraft = selected;
    this.activeDraftWave = level;
    return this.resolve(selected);
  }

  /** Only a choice from the currently displayed draft may be selected, once. */
  choose(upgrade: UpgradeId) {
    if (!Object.hasOwn(this.levels, upgrade) || !this.activeDraft.includes(upgrade)) return false;
    if (this.levels[upgrade] >= CAPS[upgrade]) return false;

    this.levels[upgrade] += 1;
    switch (upgrade) {
      case 'vitality':
        this.modifiers.maxHealthBonus += 15;
        break;
      case 'arcane-flow':
        this.modifiers.maxManaBonus += 20;
        this.modifiers.manaRegenBonus += 2;
        break;
      case 'focused-casting':
        this.modifiers.spellPowerBonus += 0.12;
        break;
      case 'swift-dodge':
        this.modifiers.dodgeCooldownMultiplier = Math.max(
          0.65, this.modifiers.dodgeCooldownMultiplier - 0.1,
        );
        break;
      case 'wind-footed':
        this.modifiers.moveSpeedMultiplier = Math.min(1.5, this.modifiers.moveSpeedMultiplier + 0.08);
        break;
    }

    this.previousDraft = [...this.activeDraft];
    this.activeDraft = [];
    this.activeDraftWave = 0;
    return true;
  }

  level(id: UpgradeId) { return this.levels[id]; }

  reset(seed?: number) {
    this.modifiers = { ...EMPTY };
    this.levels = createLevels();
    this.activeDraft = [];
    this.activeDraftWave = 0;
    this.lastOfferedWave = 0;
    this.previousDraft = [];
    this.randomState = seed === undefined
      ? normaliseSeed(this.randomState + 0x9e3779b9)
      : normaliseSeed(seed);
  }

  get selected() {
    return (Object.keys(this.levels) as UpgradeId[]).filter((id) => this.levels[id] > 0);
  }

  private resolve(ids: readonly UpgradeId[]) {
    return ids.map((id) => UPGRADES.find((upgrade) => upgrade.id === id)!).filter(Boolean);
  }

  /** Weighted selection gently favours upgrades the current build has taken less often. */
  private pickWeighted(candidates: readonly UpgradeId[]) {
    const weighted = candidates.map((id) => ({
      id,
      weight: 1 + (1 - this.levels[id] / CAPS[id]) * 0.35,
    }));
    const total = weighted.reduce((sum, item) => sum + item.weight, 0);
    let roll = this.random() * total;
    for (const item of weighted) {
      roll -= item.weight;
      if (roll < 0) return item.id;
    }
    return weighted[weighted.length - 1].id;
  }

  private random() {
    // xorshift32: deterministic for tests, independent of browser/global random APIs.
    let value = this.randomState;
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    this.randomState = value >>> 0 || DEFAULT_SEED;
    return this.randomState / 0x1_0000_0000;
  }
}
