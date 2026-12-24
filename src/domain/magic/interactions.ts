/** Element interactions, decided by game logic only. Numbers are provisional. */
export let FRIENDLY_FIRE = true;
export function setFriendlyFire(enabled: boolean) { FRIENDLY_FIRE = enabled; }

export const FIRE_RULES = {
  damagePerSecond: 6,
  burnDurationSeconds: 3,
  surfaceContactRefreshSeconds: 0.25,
  patchDurationSeconds: 4,
  patchRadius: 1.55,
  patchMergePadding: 0.7,
  maximumPatches: 12,
  spreadIntervalSeconds: 1.2,
  spreadRadius: 1.35,
} as const;

export const WATER_RULES = {
  wetDurationSeconds: 4,
  surfaceContactRefreshSeconds: 0.2,
  poolDurationSeconds: 12,
  poolGrowthSeconds: 0.45,
  poolInitialRadiusRatio: 0.58,
  maximumPools: 8,
  wetMovementMultiplier: 0.78,
  knockbackSpeed: 9.5,
  knockbackDurationSeconds: 0.2,
} as const;

export const ICE_RULES = {
  freezeDurationSeconds: 1.8,
  surfaceRefreshSeconds: 0.2,
  surfaceDurationSeconds: 8,
  patchRadius: 1.5,
  maximumPatches: 8,
} as const;

export interface Status {
  wet: number;
  burning: number;
  frozen: number;
  /** Darkness impairment; optional for compatibility with existing status fixtures. */
  blinded?: number;
  /** Light exposure mark; optional for compatibility with existing status fixtures. */
  illuminated?: number;
  /** Temporary armour fracture applied by Metal. */
  armorBroken?: number;
  /** Chaotic disorientation applied by Chaos. */
  chaotic?: number;
  /** One stored direct-hit charge prepared by Arcane. */
  arcaneCharge?: number;
}
export const noStatus = (): Status => ({
  wet: 0, burning: 0, frozen: 0, blinded: 0, illuminated: 0, armorBroken: 0,
  chaotic: 0, arcaneCharge: 0,
});
export interface Surface { x: number; z: number; radius: number; kind: 'water' | 'ice'; life: number }
export const inside = (s: Surface, x: number, z: number) => Math.hypot(s.x - x, s.z - z) <= s.radius;

/** Applies environmental fire/water contact with water taking priority. */
export function refreshSurfaceContact(state: Status, contact: { water: boolean; fire: boolean }) {
  if (contact.water) {
    state.wet = Math.max(state.wet, WATER_RULES.surfaceContactRefreshSeconds);
    state.burning = 0;
    return;
  }
  if (contact.fire && state.wet <= 0) {
    state.burning = Math.max(state.burning, FIRE_RULES.surfaceContactRefreshSeconds);
  }
}

/** Refreshes short freeze contact while a target remains inside an ice surface. */
export function refreshIceSurfaceContact(state: Status, insideIce: boolean) {
  if (!insideIce) return;
  state.wet = 0;
  state.burning = 0;
  state.frozen = Math.max(state.frozen, ICE_RULES.surfaceRefreshSeconds);
}

/** Water wins over fire in a combined cast. Fire meeting a wet target consumes Wet and deals half direct damage. */
export function affect(state: Status, ids: readonly string[]) {
  const has = (id: string) => ids.includes(id);
  let multiplier = has('lightning') && state.wet > 0 ? 2 : 1;
  if (state.frozen > 0 && (has('earth') || has('metal'))) {
    multiplier *= 1.5;
    state.frozen = 0;
  }
  if (has('water')) {
    state.burning = 0;
    state.wet = WATER_RULES.wetDurationSeconds;
  } else if (has('fire')) {
    if (state.frozen > 0) {
      state.frozen = 0;
      state.wet = WATER_RULES.wetDurationSeconds;
    } else if (state.wet > 0) {
      state.wet = 0;
      multiplier *= 0.5;
    } else {
      state.burning = FIRE_RULES.burnDurationSeconds;
    }
  }
  if (has('ice')) {
    state.burning = 0;
    state.wet = 0;
    if (has('fire')) state.frozen = 0;
    else state.frozen = Math.max(state.frozen, ICE_RULES.freezeDurationSeconds);
  }
  return multiplier;
}

export function tick(state: Status, dt: number) {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  const burn = FIRE_RULES.damagePerSecond * Math.min(dt, state.burning);
  const remaining = (value: number) => {
    const next = Math.max(0, value - dt);
    return next <= 1e-9 ? 0 : next;
  };
  state.wet = remaining(state.wet);
  state.burning = remaining(state.burning);
  state.frozen = remaining(state.frozen);
  state.blinded = remaining(state.blinded ?? 0);
  state.illuminated = remaining(state.illuminated ?? 0);
  state.armorBroken = remaining(state.armorBroken ?? 0);
  state.chaotic = remaining(state.chaotic ?? 0);
  state.arcaneCharge = remaining(state.arcaneCharge ?? 0);
  return burn;
}

export function reactSurface(s: Surface, ids: readonly string[]): 'conduct' | 'remove' | null {
  const has = (id: string) => ids.includes(id);
  if (s.kind === 'ice') {
    if (has('fire')) {
      s.kind = 'water';
      return has('lightning') ? 'conduct' : null;
    }
    return has('lightning') ? 'conduct' : null;
  }
  if (has('ice')) {
    s.kind = 'ice';
    return has('lightning') ? 'conduct' : null;
  }
  if (has('fire') && !has('water')) return s.life === Infinity ? null : 'remove';
  return has('lightning') ? 'conduct' : null;
}
