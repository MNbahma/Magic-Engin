/** Enemy decision rules without rendering or physics dependencies. */
import { LIGHTNING_RULES, WIND_RULES } from '../magic/ElementalRules';
export type Kind = 'melee' | 'ranged' | 'heavy';
export type State = 'idle' | 'chase' | 'windup' | 'recover' | 'dead';

export interface Brain {
  state: State;
  timer: number;
  /** Stable per-enemy orbit sign prevents every enemy choosing the same side. */
  orbitDirection?: -1 | 1;
}

export interface Reactor {
  resist: Record<string, number>;
  stun: number;
  root: number;
  push: number;
  calm: number;
}

export interface EnemyStats {
  hp: number;
  speed: number;
  range: number;
  windup: number;
  recover: number;
  damage: number;
  scale: number;
  color: number;
  resist: Record<string, number>;
}

export interface ThinkContext {
  /** Undefined means not checked this tick. Ranged enemies only begin/finish shots with line of sight. */
  hasLineOfSight?: boolean;
  /** False places the enemy in a support/hold position instead of starting another attack cycle. */
  canAttack?: boolean;
  /** Cancels an enemy's active wind-up and prevents a new attack from starting. */
  isStunned?: boolean;
}

export interface ThinkAction {
  /** Forward/backward movement along the player axis. */
  move: number;
  /** Lateral movement around the player axis. */
  strafe: number;
  attack: boolean;
}

export const STATS: Record<Kind, EnemyStats> = {
  melee: { hp: 60, speed: 3.6, range: 1.5, windup: 0.4, recover: 0.8, damage: 9, scale: 1, color: 0x8e3b46,
    resist: { fire: 1.5, water: 0.5 } as Record<string, number> },
  ranged: { hp: 45, speed: 2.8, range: 10, windup: 0.7, recover: 1.4, damage: 8, scale: 1, color: 0x5f7a35,
    resist: { lightning: 1.5, darkness: 0.5 } as Record<string, number> },
  heavy: { hp: 220, speed: 1.8, range: 2.3, windup: 1, recover: 1.6, damage: 24, scale: 1.5, color: 0x55606e,
    resist: { lightning: 1.5, metal: 0.5, earth: 0.5 } as Record<string, number> },
};

/**
 * Applies bounded late-run pressure without increasing every stat at the same rate.
 * The first three waves retain their baseline values; all rates are provisional.
 */
export function statsForWave(kind: Kind, wave: number): EnemyStats {
  const level = Math.max(1, Math.floor(Number.isFinite(wave) ? wave : 1));
  const escalation = Math.max(0, level - 3);
  const base = STATS[kind];
  const hpMultiplier = 1 + Math.min(0.6, escalation * 0.06);
  const damageMultiplier = 1 + Math.min(0.3, escalation * 0.03);
  const speedMultiplier = 1 + Math.min(0.1, escalation * 0.01);
  return {
    ...base,
    hp: Math.round(base.hp * hpMultiplier),
    damage: Math.round(base.damage * damageMultiplier * 10) / 10,
    speed: base.speed * speedMultiplier,
  };
}

/**
 * Advances role-specific combat decisions.
 * Melee enemies approach from alternating angles; ranged enemies hold distance and strafe;
 * heavy enemies commit to slow, clearly telegraphed attacks.
 */
export function think(
  brain: Brain,
  kind: Kind,
  distance: number,
  dt: number,
  stats: EnemyStats = STATS[kind],
  context: ThinkContext = {},
): ThinkAction {
  const targetDistance = Number.isFinite(distance) ? Math.max(0, distance) : Number.POSITIVE_INFINITY;
  const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  const orbit = brain.orbitDirection === -1 ? -1 : 1;
  const action: ThinkAction = { move: 0, strafe: 0, attack: false };

  if (brain.state === 'idle') {
    if (targetDistance < 40) brain.state = 'chase';
    else return action;
  }

  if (context.isStunned && brain.state === 'windup') {
    brain.state = 'chase';
    brain.timer = 0;
  }

  if (brain.state === 'windup') {
    const targetEscaped = targetDistance > stats.range + (kind === 'heavy' ? 0.8 : 0.45);
    const shotBlocked = kind === 'ranged' && context.hasLineOfSight === false;
    if (targetEscaped || shotBlocked) {
      brain.state = 'chase';
      brain.timer = 0;
      if (kind === 'ranged') {
        action.move = targetDistance > 7.5 ? 1 : targetDistance < 6.5 ? -1 : 0;
        action.strafe = orbit;
      } else {
        action.move = targetDistance > stats.range ? 1 : 0;
      }
      return action;
    }

    brain.timer = Math.max(0, brain.timer - elapsed);
    if (brain.timer <= 0) {
      action.attack = true;
      brain.state = 'recover';
      brain.timer = stats.recover;
    }
    return action;
  }

  if (brain.state === 'recover') {
    brain.timer = Math.max(0, brain.timer - elapsed);
    if (brain.timer <= 0) {
      brain.state = 'chase';
      brain.timer = 0;
    }

    if (kind === 'ranged') {
      if (targetDistance < 5.5) action.move = -1;
      else if (targetDistance > stats.range) action.move = 1;
      action.strafe = orbit * 0.75;
    } else if (kind === 'melee' && targetDistance < 4) {
      action.strafe = orbit * 0.18;
    }
    return action;
  }

  if (brain.state !== 'chase') return action;

  if (context.canAttack === false) {
    if (kind === 'ranged') {
      if (targetDistance < 7.2) action.move = -1;
      else if (targetDistance > 8.4) action.move = 0.65;
      action.strafe = orbit;
    } else {
      const preferredDistance = kind === 'heavy' ? 4.6 : 3.5;
      if (targetDistance < preferredDistance - 0.35) action.move = -1;
      else if (targetDistance > preferredDistance + 0.4) action.move = 0.65;
      action.strafe = orbit * (kind === 'heavy' ? 0.12 : 0.8);
    }
    return action;
  }

  if (kind === 'ranged') {
    if (targetDistance < 5.5) {
      action.move = -1;
      action.strafe = orbit * 0.3;
    } else if (targetDistance <= stats.range) {
      if (context.hasLineOfSight !== false) {
        brain.state = 'windup';
        brain.timer = stats.windup;
      } else {
        // Keep changing angle when a wall blocks the shot instead of wasting a projectile.
        if (targetDistance > 7.5) action.move = 1;
        else if (targetDistance < 6.5) action.move = -1;
        action.strafe = orbit;
      }
    } else {
      action.move = 1;
    }
    return action;
  }

  if (targetDistance <= stats.range) {
    brain.state = 'windup';
    brain.timer = stats.windup;
  } else {
    action.move = 1;
    if (kind === 'melee' && targetDistance < 4.2) {
      action.strafe = orbit * 0.45;
    }
  }

  return action;
}

/** Element side effects on a body; returns the damage multiplier. */
export function strike(body: Reactor, ids: readonly string[]) {
  if (ids.includes('lightning') && body.calm <= 0) {
    body.stun = LIGHTNING_RULES.stunSeconds;
    body.calm = LIGHTNING_RULES.stunCooldownSeconds;
  }
  if (ids.includes('wood')) body.root = 1.5;
  if (ids.includes('wind')) body.push = WIND_RULES.pushDurationSeconds;
  return ids.reduce((total, id) => total * (body.resist[id] ?? 1), 1);
}
