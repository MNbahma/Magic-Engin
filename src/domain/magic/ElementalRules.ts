import { WATER_RULES, type Status } from './interactions';

export interface Point2 { x: number; z: number }
export interface KnockbackImpulse { x: number; z: number; speed: number; remaining: number }

export const LIGHTNING_RULES = {
  chainRange: 4.25,
  maximumJumps: 2,
  damageFalloff: 0.55,
  stunSeconds: 0.5,
  stunCooldownSeconds: 1.5,
} as const;

export const EARTH_RULES = {
  staggerSeconds: 0.65,
  groundImpactRadius: 2.25,
  groundImpactDamageScale: 0.6,
  wallDurationSeconds: 6,
  maximumWalls: 8,
} as const;

export const WIND_RULES = {
  pushSpeed: 8,
  pushDurationSeconds: 0.28,
} as const;

export const SHIELD_RULES = {
  barrierPoints: 24,
  maximumBarrierPoints: 40,
  durationSeconds: 5,
  allyRadius: 3.5,
} as const;

export const LIGHT_RULES = {
  exposedDurationSeconds: 4.5,
  damageTakenMultiplier: 1.2,
} as const;

export const DARKNESS_RULES = {
  blindDurationSeconds: 3,
  movementMultiplier: 0.75,
  attackDamageMultiplier: 0.6,
} as const;

export const SPACE_RULES = {
  pullSpeed: 6.5,
  pullDurationSeconds: 0.3,
} as const;

export const WOOD_RULES = {
  rootDurationSeconds: 1.5,
  surfaceContactRefreshSeconds: 0.2,
  brambleRadius: 1.8,
  brambleDurationSeconds: 6,
  brambleMergePadding: 0.6,
  maximumBramblePatches: 6,
} as const;

export const METAL_RULES = {
  armorBreakDurationSeconds: 4,
  damageTakenMultiplier: 1.25,
} as const;

export const CHAOS_RULES = {
  disorientDurationSeconds: 4,
  phaseDurationSeconds: 0.75,
} as const;

export const ARCANE_RULES = {
  chargeDurationSeconds: 6,
  nextSpellDamageMultiplier: 1.3,
} as const;

export type ChaosPhase = 'reverse' | 'sidestep' | 'hesitate';

/** Deterministic phase selection keeps Chaos disruptive but reproducible in tests and replays. */
export function chaosPhase(remaining: number, targetId: number): ChaosPhase | null {
  if (!Number.isFinite(remaining) || remaining <= 0 || !Number.isSafeInteger(targetId)) return null;
  const elapsed = Math.max(0, CHAOS_RULES.disorientDurationSeconds - Math.min(
    CHAOS_RULES.disorientDurationSeconds, remaining,
  ));
  const step = Math.floor(elapsed / CHAOS_RULES.phaseDurationSeconds);
  const phase = ((step + Math.abs(targetId % 3)) % 3);
  return phase === 0 ? 'reverse' : phase === 1 ? 'sidestep' : 'hesitate';
}

export interface ChaosAction { move: number; strafe: number; attack: boolean }

/** Mutates a fresh AI action into one of Chaos' three bounded control phases. */
export function distortChaosAction(action: ChaosAction, phase: ChaosPhase | null, orbitDirection: -1 | 1 = 1): ChaosAction {
  if (phase === 'reverse') {
    action.move = -action.move;
    action.strafe *= 0.5;
    action.attack = false;
  } else if (phase === 'sidestep') {
    action.move = 0;
    action.strafe = orbitDirection * 1.2;
    action.attack = false;
  } else if (phase === 'hesitate') {
    action.move *= 0.25;
    action.strafe *= 0.25;
    action.attack = false;
  }
  return action;
}

/** Creates an inward spatial-fold impulse directed toward the cast anchor. */
export function createSpacePull(target: Point2, anchor: Point2, power = 1): KnockbackImpulse | null {
  if (![target.x, target.z, anchor.x, anchor.z, power].every(Number.isFinite) || power <= 0) return null;
  const dx = anchor.x - target.x;
  const dz = anchor.z - target.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-5) return null;
  return {
    x: dx / distance,
    z: dz / distance,
    speed: SPACE_RULES.pullSpeed * Math.min(1.25, power),
    remaining: SPACE_RULES.pullDurationSeconds,
  };
}

/** Darkness slows enemies without freezing or cancelling their actions. */
export function darknessMovementMultiplier(status: Pick<Status, 'blinded'>): number {
  return (status.blinded ?? 0) > 0 ? DARKNESS_RULES.movementMultiplier : 1;
}

/** Darkness weakens outgoing enemy damage while the blind effect is active. */
export function darknessAttackDamageMultiplier(status: Pick<Status, 'blinded'>): number {
  return (status.blinded ?? 0) > 0 ? DARKNESS_RULES.attackDamageMultiplier : 1;
}

export function createWaterKnockback(target: Point2, source: Point2, power = 1): KnockbackImpulse | null {
  if (![target.x, target.z, source.x, source.z, power].every(Number.isFinite) || power <= 0) return null;
  const dx = target.x - source.x;
  const dz = target.z - source.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-5) return null;
  return {
    x: dx / distance,
    z: dz / distance,
    speed: WATER_RULES.knockbackSpeed * Math.min(1.25, power),
    remaining: WATER_RULES.knockbackDurationSeconds,
  };
}

export function wetMovementMultiplier(status: Pick<Status, 'wet'>): number {
  return status.wet > 0 ? WATER_RULES.wetMovementMultiplier : 1;
}


/** Creates a bounded outward gust impulse for wind hits. */
export function createWindKnockback(target: Point2, source: Point2, power = 1): KnockbackImpulse | null {
  if (![target.x, target.z, source.x, source.z, power].every(Number.isFinite) || power <= 0) return null;
  const dx = target.x - source.x;
  const dz = target.z - source.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-5) return null;
  return {
    x: dx / distance,
    z: dz / distance,
    speed: WIND_RULES.pushSpeed * Math.min(1.25, power),
    remaining: WIND_RULES.pushDurationSeconds,
  };
}
