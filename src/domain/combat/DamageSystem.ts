export interface DamageRequest {
  amount: number;
  multiplier?: number;
  mitigation?: number;
}

/** Resolves a non-negative damage value with a bounded mitigation fraction. */
export function resolveDamage(request: DamageRequest) {
  const { amount } = request;
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const multiplier = Number.isFinite(request.multiplier) ? Math.max(0, request.multiplier ?? 1) : 1;
  const mitigation = Number.isFinite(request.mitigation)
    ? Math.min(1, Math.max(0, request.mitigation ?? 0)) : 0;
  return Math.max(0, amount * multiplier * (1 - mitigation));
}

export interface HitPointResult {
  value: number;
  delta: number;
  defeated: boolean;
}

/** Positive amount damages; negative amount heals. */
export function applyHitPointDelta(current: number, maximum: number, amount: number): HitPointResult {
  const max = Number.isFinite(maximum) ? Math.max(0, maximum) : 0;
  const before = Number.isFinite(current) ? Math.min(max, Math.max(0, current)) : max;
  const delta = Number.isFinite(amount) ? amount : 0;
  const value = Math.min(max, Math.max(0, before - delta));
  return { value, delta: before - value, defeated: before > 0 && value <= 0 };
}

export interface BarrierDamageResult {
  barrier: number;
  absorbed: number;
  remainingDamage: number;
}

/** A temporary barrier absorbs incoming damage before health is reduced. */
export function absorbBarrierDamage(barrier: number, amount: number): BarrierDamageResult {
  const available = Number.isFinite(barrier) ? Math.max(0, barrier) : 0;
  const incoming = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const absorbed = Math.min(available, incoming);
  return {
    barrier: available - absorbed,
    absorbed,
    remainingDamage: incoming - absorbed,
  };
}
