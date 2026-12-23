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
  { id: 'vitality', title: 'جان‌سختی', description: 'حداکثر سلامتی ۱۵ واحد افزایش می‌یابد.' },
  { id: 'arcane-flow', title: 'جریان آرکانی', description: 'حداکثر مانا ۲۰ واحد و بازیابی مانا ۲ واحد بر ثانیه بیشتر می‌شود.' },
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

/** Deterministic, bounded upgrade drafts for repeatable runs. */
export class ProgressionSystem {
  modifiers: ProgressionModifiers = { ...EMPTY };
  private levels: Record<UpgradeId, number> = {
    vitality: 0, 'arcane-flow': 0, 'focused-casting': 0, 'swift-dodge': 0, 'wind-footed': 0,
  };

  offerForWave(wave: number): readonly Upgrade[] {
    const start = Math.max(0, Math.floor(wave)) % UPGRADES.length;
    return Array.from({ length: UPGRADES.length }, (_, i) => UPGRADES[(start + i) % UPGRADES.length])
      .filter((upgrade) => this.levels[upgrade.id] < CAPS[upgrade.id]).slice(0, 3);
  }

  choose(upgrade: UpgradeId) {
    if (!(upgrade in this.levels) || this.levels[upgrade] >= CAPS[upgrade]) return false;
    this.levels[upgrade] += 1;
    switch (upgrade) {
      case 'vitality': this.modifiers.maxHealthBonus += 15; break;
      case 'arcane-flow':
        this.modifiers.maxManaBonus += 20;
        this.modifiers.manaRegenBonus += 2;
        break;
      case 'focused-casting': this.modifiers.spellPowerBonus += 0.12; break;
      case 'swift-dodge':
        this.modifiers.dodgeCooldownMultiplier = Math.max(0.65, this.modifiers.dodgeCooldownMultiplier - 0.1);
        break;
      case 'wind-footed': this.modifiers.moveSpeedMultiplier += 0.08; break;
    }
    return true;
  }

  level(id: UpgradeId) { return this.levels[id]; }

  reset() {
    this.modifiers = { ...EMPTY };
    this.levels = { vitality: 0, 'arcane-flow': 0, 'focused-casting': 0, 'swift-dodge': 0, 'wind-footed': 0 };
  }

  get selected() {
    return Object.entries(this.levels).filter(([, level]) => level > 0).map(([id]) => id as UpgradeId);
  }
}
