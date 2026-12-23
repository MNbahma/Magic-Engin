import { WATER_RULES, type Status } from './interactions';

export interface Point2 { x: number; z: number }
export interface KnockbackImpulse { x: number; z: number; speed: number; remaining: number }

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
