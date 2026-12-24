import { applyHitPointDelta, resolveDamage } from '../../domain/combat/DamageSystem';
import { StatusEffectLedger } from '../../domain/combat/StatusEffectLedger';
import { strike } from '../../domain/enemies/enemyAI';
import type { CombatTarget } from '../combat/CombatTarget';
import { affect, FIRE_RULES, FRIENDLY_FIRE, inside, refreshIceSurfaceContact, refreshSurfaceContact, tick, WATER_RULES, type Surface } from '../../domain/magic/interactions';
import { ARCANE_RULES, CHAOS_RULES, createSpacePull, createWaterKnockback, createWindKnockback, DARKNESS_RULES, EARTH_RULES, LIGHTNING_RULES, LIGHT_RULES, METAL_RULES, SHIELD_RULES, WIND_RULES, WOOD_RULES } from '../../domain/magic/ElementalRules';
import type { Surfaces } from './Surfaces';

export interface TargetSpellEffect {
  damage: number;
  heal: number;
  ids: readonly string[];
}
type Point = { x: number; z: number };

/** Applies spell rules with deterministic status timing and controlled fire spread. */
export class SpellTargetEffects {
  onTargetDamage: (target: CombatTarget, amount: number, defeated: boolean) => void = () => {};
  private readonly timedStatuses = new StatusEffectLedger();
  private readonly burnSpreadTimers = new Map<number, number>();

  constructor(private readonly targets: CombatTarget[]) {}

  applyChannel(origin: Point, direction: Point, length: number, shape: 'beam' | 'cone',
    spell: TargetSpellEffect, power: number, dt: number) {
    const touchedTargets: CombatTarget[] = [];
    const directDamage = spell.damage * power * 1.2 * dt;
    for (const target of this.targets) {
      const dx = target.x - origin.x;
      const dz = target.z - origin.z;
      const distance = Math.hypot(dx, dz);
      const projection = dx * direction.x + dz * direction.z;
      const lateral = Math.abs(dx * direction.z - dz * direction.x);
      const touched = shape === 'beam'
        ? projection >= 0 && projection <= length + 0.65 && lateral <= 0.9
        : projection >= 0 && projection <= length + 0.65 && (distance < 1e-8 || projection / distance > 0.83);
      if (!touched) continue;
      touchedTargets.push(target);
      this.applySpellDamage(target, directDamage, spell.ids);
      if (spell.heal > 0) this.healAlly(target, spell.heal * power * 1.2 * dt);
      if (spell.ids.includes('water')) this.applyWaterImpulse(target, origin, power);
      if (spell.ids.includes('wind')) this.applyWindImpulse(target, origin, power);
      if (spell.ids.includes('space')) this.applySpacePull(target, origin, power);
    }
    this.applyLightningChain(touchedTargets, origin, directDamage, spell.ids);
  }

  applyBurst(at: Point, radius: number, spell: TargetSpellEffect, scale: number, power: number) {
    const touchedTargets: CombatTarget[] = [];
    const directDamage = spell.damage * power * scale;
    for (const target of this.targets) {
      if (Math.hypot(target.x - at.x, target.z - at.z) > radius + 0.5) continue;
      touchedTargets.push(target);
      this.applySpellDamage(target, directDamage, spell.ids);
      if (spell.heal > 0) this.healAlly(target, spell.heal * power * scale);
      if (spell.ids.includes('water')) this.applyWaterImpulse(target, at, power * scale);
      if (spell.ids.includes('wind')) this.applyWindImpulse(target, at, power * scale);
      if (spell.ids.includes('space')) this.applySpacePull(target, at, power * scale);
    }
    this.applyLightningChain(touchedTargets, at, directDamage, spell.ids);
  }

  applyConduct(pool: Surface, spell: TargetSpellEffect, scale: number, power: number) {
    for (const target of this.targets) {
      if (!inside(pool, target.x, target.z)) continue;
      this.applySpellDamage(target, spell.damage * power * scale, spell.ids);
      if (spell.heal > 0) this.healAlly(target, spell.heal * power * scale);
      if (spell.ids.includes('water')) this.applyWaterImpulse(target, pool, power * scale);
      if (spell.ids.includes('wind')) this.applyWindImpulse(target, pool, power * scale);
      if (spell.ids.includes('space')) this.applySpacePull(target, pool, power * scale);
    }
  }

  update(dt: number, surfaces: Surfaces) {
    this.timedStatuses.advance(
      dt,
      (targetId, amount) => {
        const target = this.targets.find((item) => item.id === targetId);
        if (!target || target.hp <= 0 || target.faction !== 'enemy') return false;
        this.damage(target, amount);
        return target.hp > 0;
      },
      (targetId, amount) => {
        const target = this.targets.find((item) => item.id === targetId);
        if (!target || target.hp <= 0 || target.faction !== 'enemy') return false;
        this.damage(target, amount);
        return target.hp > 0;
      },
    );

    for (const target of this.targets) {
      target.barrierTime = Math.max(0, (target.barrierTime ?? 0) - dt);
      if (target.barrierTime <= 0) target.barrier = 0;
      if (target.hp > 0) {
        refreshSurfaceContact(target.status, {
          water: surfaces.wetAt(target.x, target.z),
          fire: surfaces.burningAt(target.x, target.z),
        });
        refreshIceSurfaceContact(target.status, surfaces.iceAt(target.x, target.z));
        if (target.faction === 'enemy' && surfaces.rootingAt?.(target.x, target.z)) {
          target.root = Math.max(target.root, WOOD_RULES.surfaceContactRefreshSeconds);
        }
      }
    }

    this.advanceFireSpread(dt);
    for (const target of this.targets) {
      const burn = tick(target.status, dt);
      if (burn && this.canAffect(target)) this.damage(target, burn);
      const { frozen, burning, wet } = target.status;
      const blinded = (target.status.blinded ?? 0) > 0;
      const illuminated = (target.status.illuminated ?? 0) > 0;
      const decaying = this.timedStatuses.getDecayRemaining(target.id) > 0;
      const armorBroken = (target.status.armorBroken ?? 0) > 0;
      const chaotic = (target.status.chaotic ?? 0) > 0;
      const arcaneCharged = (target.status.arcaneCharge ?? 0) > 0;
      target.body.material.color.set((target.barrierTime ?? 0) > 0 && (target.barrier ?? 0) > 0 ? 0xf2c94c :
        frozen > 0 ? 0xbfeaff : burning > 0 ? 0xff6a2b :
        decaying ? 0x8a7a55 : armorBroken ? 0x9aa7b8 : chaotic ? 0x9b59b6 :
        arcaneCharged ? 0x70c9ff : blinded ? 0x4c3766 : illuminated ? 0xffe7a3 :
        target.stun > 0 ? 0xffe36b : target.root > 0 ? 0xb18a5a :
        wet > 0 ? 0x4d7fc4 : target.color);
      if (target.hp <= 0) this.burnSpreadTimers.delete(target.id);
    }
  }

  reset() {
    this.timedStatuses.clear();
    this.burnSpreadTimers.clear();
    for (const target of this.targets) {
      target.hp = target.max;
      target.status = { wet: 0, burning: 0, frozen: 0, blinded: 0, illuminated: 0, armorBroken: 0, chaotic: 0, arcaneCharge: 0 };
      target.stun = target.root = target.push = target.calm = 0;
      target.barrier = 0;
      target.barrierTime = 0;
      delete target.knockback;
      target.bar.scale.x = 1;
      target.body.material.color.set(target.color);
    }
  }

  /** Grants a non-stacking protective barrier to living undead allies in range. */
  grantAllyBarrier(origin: Point, radius: number, points: number, duration: number) {
    if (![origin.x, origin.z, radius, points, duration].every(Number.isFinite) ||
        radius < 0 || points <= 0 || duration <= 0) return 0;
    let granted = 0;
    for (const target of this.targets) {
      if (target.faction !== 'undead' || target.hp <= 0 ||
          Math.hypot(target.x - origin.x, target.z - origin.z) > radius) continue;
      const current = (target.barrierTime ?? 0) > 0 ? target.barrier ?? 0 : 0;
      target.barrier = Math.min(SHIELD_RULES.maximumBarrierPoints, Math.max(current, points));
      target.barrierTime = Math.max(target.barrierTime ?? 0, duration);
      granted++;
    }
    return granted;
  }

  getBleedingStacks(targetId: number) {
    return this.timedStatuses.getBleedingStacks(targetId);
  }

  getDecayRemaining(targetId: number) {
    return this.timedStatuses.getDecayRemaining(targetId);
  }

  private advanceFireSpread(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const sources = this.targets.filter((target) =>
      target.faction === 'enemy' && target.hp > 0 && target.status.burning > 0 && target.status.wet <= 0);

    for (const source of sources) {
      const elapsed = (this.burnSpreadTimers.get(source.id) ?? 0) + dt;
      if (elapsed < FIRE_RULES.spreadIntervalSeconds) {
        this.burnSpreadTimers.set(source.id, elapsed);
        continue;
      }
      this.burnSpreadTimers.set(source.id, elapsed % FIRE_RULES.spreadIntervalSeconds);
      let nearest: CombatTarget | null = null;
      let nearestDistance = FIRE_RULES.spreadRadius * FIRE_RULES.spreadRadius;
      for (const candidate of this.targets) {
        if (candidate === source || candidate.faction !== 'enemy' || candidate.hp <= 0 ||
            candidate.status.wet > 0 || candidate.status.burning > 0) continue;
        const dx = candidate.x - source.x;
        const dz = candidate.z - source.z;
        const squared = dx * dx + dz * dz;
        if (squared <= nearestDistance) {
          nearest = candidate;
          nearestDistance = squared;
        }
      }
      if (nearest) {
        nearest.status.burning = FIRE_RULES.burnDurationSeconds;
        this.burnSpreadTimers.set(nearest.id, 0);
      }
    }

    for (const targetId of [...this.burnSpreadTimers.keys()]) {
      const target = this.targets.find((item) => item.id === targetId);
      if (!target || target.hp <= 0 || target.status.burning <= 0 || target.status.wet > 0) {
        this.burnSpreadTimers.delete(targetId);
      }
    }
  }

  private applyWaterImpulse(target: CombatTarget, origin: Point, power: number) {
    this.applyImpulse(target, createWaterKnockback(target, origin, power));
  }

  private applyWindImpulse(target: CombatTarget, origin: Point, power: number) {
    if (target.faction !== 'enemy' || target.hp <= 0) return;
    target.push = Math.max(target.push, WIND_RULES.pushDurationSeconds);
    this.applyImpulse(target, createWindKnockback(target, origin, power));
  }

  private applySpacePull(target: CombatTarget, anchor: Point, power: number) {
    if (target.faction !== 'enemy' || target.hp <= 0) return;
    this.applyImpulse(target, createSpacePull(target, anchor, power));
  }

  /** Combines water, wind and spatial-fold forces without unbounded speed growth. */
  private applyImpulse(target: CombatTarget, impulse: ReturnType<typeof createWaterKnockback>) {
    if (target.faction !== 'enemy' || target.hp <= 0 || !impulse) return;
    const previous = target.knockback;
    if (previous && previous.remaining > 0) {
      const x = previous.x * previous.speed + impulse.x * impulse.speed;
      const z = previous.z * previous.speed + impulse.z * impulse.speed;
      const length = Math.hypot(x, z);
      if (length > 1e-5) {
        target.knockback = {
          x: x / length,
          z: z / length,
          speed: Math.min(Math.max(WATER_RULES.knockbackSpeed, WIND_RULES.pushSpeed) * 1.25, length),
          remaining: Math.max(previous.remaining, impulse.remaining),
        };
        return;
      }
    }
    target.knockback = impulse;
  }

  /**
   * A lightning cast jumps from its nearest directly hit enemy to up to two
   * additional hostile enemies. Directly hit targets are excluded from the arc,
   * and each hop can hit a target only once per simulation pulse.
   */
  private applyLightningChain(
    touchedTargets: readonly CombatTarget[],
    origin: Point,
    directDamage: number,
    ids: readonly string[],
  ) {
    if (!ids.includes('lightning') || directDamage <= 0 || !Number.isFinite(directDamage)) return;
    const visited = new Set(touchedTargets.map((target) => target.id));
    const seeds = touchedTargets
      .filter((target) => target.faction === 'enemy' && target.hp > 0)
      .sort((a, b) => {
        const da = (a.x - origin.x) ** 2 + (a.z - origin.z) ** 2;
        const db = (b.x - origin.x) ** 2 + (b.z - origin.z) ** 2;
        return da - db || a.id - b.id;
      });
    let current = seeds[0];
    if (!current) return;

    for (let hop = 0; hop < LIGHTNING_RULES.maximumJumps; hop++) {
      let nearest: CombatTarget | null = null;
      let nearestSquared = LIGHTNING_RULES.chainRange * LIGHTNING_RULES.chainRange;
      for (const candidate of this.targets) {
        if (visited.has(candidate.id) || candidate.faction !== 'enemy' || candidate.hp <= 0) continue;
        const dx = candidate.x - current.x;
        const dz = candidate.z - current.z;
        const squared = dx * dx + dz * dz;
        if (squared < nearestSquared || (squared === nearestSquared && nearest && candidate.id < nearest.id)) {
          nearest = candidate;
          nearestSquared = squared;
        }
      }
      if (!nearest) break;
      visited.add(nearest.id);
      const hopDamage = directDamage * Math.pow(LIGHTNING_RULES.damageFalloff, hop + 1);
      this.applySpellDamage(nearest, hopDamage, ['lightning']);
      current = nearest;
    }
  }

  private healAlly(target: CombatTarget, amount: number) {
    if (target.faction !== 'undead' || target.hp <= 0 || !Number.isFinite(amount) || amount <= 0) return;
    target.hp = applyHitPointDelta(target.hp, target.max, -amount).value;
    target.bar.scale.x = Math.max(0.02, target.hp / target.max);
  }

  private applySpellDamage(target: CombatTarget, amount: number, ids: readonly string[]) {
    if (!this.canAffect(target)) return;
    if (target.faction === 'enemy' && target.hp > 0) {
      if (ids.includes('light')) {
        target.status.illuminated = Math.max(target.status.illuminated ?? 0, LIGHT_RULES.exposedDurationSeconds);
      }
      if (ids.includes('darkness')) {
        target.status.blinded = Math.max(target.status.blinded ?? 0, DARKNESS_RULES.blindDurationSeconds);
      }
    }
    if (target.faction === 'enemy' && target.hp > 0 && ids.includes('chaos')) {
      target.status.chaotic = Math.max(target.status.chaotic ?? 0, CHAOS_RULES.disorientDurationSeconds);
    }
    if (target.faction === 'enemy' && target.hp > 0 && ids.includes('arcane')) {
      target.status.arcaneCharge = Math.max(target.status.arcaneCharge ?? 0, ARCANE_RULES.chargeDurationSeconds);
    }
    const hasArcaneCharge = target.faction === 'enemy' && !ids.includes('arcane') &&
      (target.status.arcaneCharge ?? 0) > 0;
    const arcaneMultiplier = hasArcaneCharge ? ARCANE_RULES.nextSpellDamageMultiplier : 1;
    const modified = amount * affect(target.status, ids) * strike(target, ids) * arcaneMultiplier;
    this.damage(target, modified);
    if (hasArcaneCharge && modified > 0) target.status.arcaneCharge = 0;
    if (target.faction === 'enemy' && target.hp > 0 && modified > 0 && ids.includes('earth')) {
      target.root = Math.max(target.root, EARTH_RULES.staggerSeconds);
    }
    if (target.faction === 'enemy' && target.hp > 0 && modified > 0 && ids.includes('blood')) {
      this.timedStatuses.applyBleeding(target.id);
    }
    if (target.faction === 'enemy' && target.hp > 0 && modified > 0 && ids.includes('decay')) {
      this.timedStatuses.applyDecay(target.id);
    }
    if (target.faction === 'enemy' && target.hp > 0 && modified > 0 && ids.includes('metal')) {
      target.status.armorBroken = Math.max(target.status.armorBroken ?? 0, METAL_RULES.armorBreakDurationSeconds);
    }
  }

  private canAffect(target: CombatTarget) {
    if (target.faction === 'enemy' || target.faction === 'neutral') return true;
    return target.faction === 'undead' && FRIENDLY_FIRE;
  }

  private damage(target: CombatTarget, amount: number) {
    if (!Number.isFinite(amount) || amount <= 0 || target.hp <= 0) return;
    const exposedMultiplier = target.faction === 'enemy' && (target.status.illuminated ?? 0) > 0
      ? LIGHT_RULES.damageTakenMultiplier : 1;
    const armorBreakMultiplier = target.faction === 'enemy' && (target.status.armorBroken ?? 0) > 0
      ? METAL_RULES.damageTakenMultiplier : 1;
    const resolvedAmount = resolveDamage({ amount: amount * exposedMultiplier * armorBreakMultiplier });
    if (resolvedAmount <= 0) return;
    const result = applyHitPointDelta(target.hp, target.max, resolvedAmount);
    target.hp = result.value;
    if (!target.dummy && result.delta > 0) this.onTargetDamage(target, result.delta, result.defeated);
    if (target.hp <= 0) {
      this.timedStatuses.removeTarget(target.id);
      this.burnSpreadTimers.delete(target.id);
      delete target.knockback;
    }
    if (target.hp <= 0 && target.dummy) target.hp = target.max;
    target.bar.scale.x = Math.max(0.02, target.hp / target.max);
  }
}
