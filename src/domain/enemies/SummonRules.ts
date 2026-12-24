import type { EnemyStats } from './enemyAI';

export const SUMMON_CONFIG = {
  hpAndDamageMultiplier: 0.55,
  movementSpeedMultiplier: 0.85,
  summonLifetimeSeconds: 18,
  corpseLifetimeSeconds: 25,
  maximumCorpses: 12,
  maximumCommandCapacity: 2,
  manaPerCapacity: 18,
  raiseRange: 10,
  aimSelectionRadius: 2.4,
  deathMarchDurationSeconds: 4,
  deathMarchCooldownSeconds: 8,
} as const;

/** Heavy bodies consume both command slots; melee and ranged bodies consume one. */
export function summonCapacity(kind: 'melee' | 'ranged' | 'heavy') {
  return kind === 'heavy' ? 2 : 1;
}

/** Derives a bounded undead profile from the actual wave-scaled enemy that was defeated. */
export function deriveSummonStats(source: EnemyStats): EnemyStats {
  const ratio = SUMMON_CONFIG.hpAndDamageMultiplier;
  return {
    ...source,
    hp: Math.max(1, Math.round(source.hp * ratio)),
    damage: Math.max(1, Math.round(source.damage * ratio)),
    speed: Math.max(0.1, source.speed * SUMMON_CONFIG.movementSpeedMultiplier),
    color: 0x4f8d7b,
    resist: {},
  };
}
