/** Element interactions, decided by game logic only. Numbers are provisional. */
export let FRIENDLY_FIRE = true;
export function setFriendlyFire(enabled: boolean) { FRIENDLY_FIRE = enabled; }

export const noStatus = () => ({ wet: 0, burning: 0, frozen: 0 });
export type Status = ReturnType<typeof noStatus>;
export interface Surface { x: number; z: number; radius: number; kind: 'water' | 'ice'; life: number }
export const inside = (s: Surface, x: number, z: number) => Math.hypot(s.x - x, s.z - z) <= s.radius;

/** Changes a target's state and returns its damage multiplier. Status rules have an explicit order. */
export function affect(state: Status, ids: readonly string[]) {
  const has = (id: string) => ids.includes(id);
  let multiplier = has('lightning') && state.wet > 0 ? 2 : 1;

  // Reaction priority: existing freeze is checked first, then water/fire, then ice.
  if (state.frozen > 0 && (has('earth') || has('metal'))) {
    multiplier *= 1.5;
    state.frozen = 0;
  }
  if (has('water')) {
    state.burning = 0;
    state.wet = 4;
  } else if (has('fire')) {
    if (state.frozen > 0) {
      state.frozen = 0;
      state.wet = 4;
    } else if (state.wet > 0) {
      state.wet = 0;
      multiplier *= 0.5;
    } else {
      state.burning = 3;
    }
  }
  if (has('ice')) {
    state.burning = 0;
    if (state.wet > 0) {
      state.wet = 0;
      state.frozen = 3;
    }
  }
  return multiplier;
}

export function tick(state: Status, dt: number) {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  const burn = 6 * Math.min(dt, state.burning);
  state.wet = Math.max(0, state.wet - dt);
  state.burning = Math.max(0, state.burning - dt);
  state.frozen = Math.max(0, state.frozen - dt);
  return burn;
}

export function reactSurface(s: Surface, ids: readonly string[]): 'conduct' | 'remove' | null {
  const has = (id: string) => ids.includes(id);
  if (s.kind === 'ice') { if (has('fire')) s.kind = 'water'; return null; }
  if (has('ice')) { s.kind = 'ice'; return null; }
  if (has('fire') && !has('water')) return s.life === Infinity ? null : 'remove';
  return has('lightning') ? 'conduct' : null;
}
