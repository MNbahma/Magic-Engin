import { applyHitPointDelta, resolveDamage } from '../../domain/combat/DamageSystem';
import { StatusEffectLedger } from '../../domain/combat/StatusEffectLedger';
import { strike } from '../../domain/enemies/enemyAI';
import type { CombatTarget } from '../combat/CombatTarget';
import { affect, FRIENDLY_FIRE, inside, tick, type Surface } from '../../domain/magic/interactions';
import type { Surfaces } from './Surfaces';

export interface TargetSpellEffect {
  damage: number;
  heal: number;
  ids: readonly string[];
}

type Point = { x: number; z: number };

/**
 * Applies spell rules to combat targets.
 * Status timing is deterministic and independent of the renderer's frame rate.
 */
export class SpellTargetEffects {
  onTargetDamage: (target: CombatTarget, amount: number, defeated: boolean) => void = () => {};
  private readonly timedStatuses = new StatusEffectLedger();

  constructor(private readonly targets: CombatTarget[]) {}

  applyChannel(
    origin: Point,
    direction: Point,
    length: number,
    shape: 'beam' | 'cone',
    spell: TargetSpellEffect,
    power: number,
    dt: number,
  ) {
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
      this.applySpellDamage(target, spell.damage * power * 1.2 * dt, spell.ids);
    }
  }

  applyBurst(at: Point, radius: number, spell: TargetSpellEffect, scale: number, power: number) {
    for (const target of this.targets) {
      if (Math.hypot(target.x - at.x, target.z - at.z) > radius + 0.5) continue;
      this.applySpellDamage(target, spell.damage * power * scale, spell.ids);
    }
  }

  applyConduct(pool: Surface, spell: TargetSpellEffect, scale: number, power: number) {
    for (const target of this.targets) {
      if (inside(pool, target.x, target.z)) {
        this.applySpellDamage(target, spell.damage * power * scale, spell.ids);
      }
    }
  }

  update(dt: number, surfaces: Surfaces) {
    this.timedStatuses.advance(dt, (targetId, amount) => {
      const target = this.targets.find((item) => item.id === targetId);
      if (!target || target.hp <= 0 || target.faction !== 'enemy') return false;
      this.damage(target, amount);
      return target.hp > 0;
    });

    for (const target of this.targets) {
      if (surfaces.wetAt(target.x, target.z)) {
        target.status.wet = Math.max(target.status.wet, 0.2);
        target.status.burning = 0;
      }
      const burn = tick(target.status, dt);
      if (burn && this.canAffect(target)) this.damage(target, burn);
      const { frozen, burning, wet } = target.status;
      target.body.material.color.set(frozen > 0 ? 0xbfeaff : burning > 0 ? 0xff6a2b :
        wet > 0 ? 0x4d7fc4 : target.color);
    }
  }

  reset() {
    this.timedStatuses.clear();
    for (const target of this.targets) {
      target.hp = target.max;
      target.status = { wet: 0, burning: 0, frozen: 0 };
      target.stun = target.root = target.push = target.calm = 0;
      target.bar.scale.x = 1;
      target.body.material.color.set(target.color);
    }
  }

  getBleedingStacks(targetId: number) {
    return this.timedStatuses.getBleedingStacks(targetId);
  }

  private applySpellDamage(target: CombatTarget, amount: number, ids: readonly string[]) {
    if (!this.canAffect(target)) return;
    const modified = amount * affect(target.status, ids) * strike(target, ids);
    this.damage(target, modified);
    if (target.faction === 'enemy' && target.hp > 0 && modified > 0 && ids.includes('blood')) {
      this.timedStatuses.applyBleeding(target.id);
    }
  }

  private canAffect(target: CombatTarget) {
    if (target.faction === 'enemy' || target.faction === 'neutral') return true;
    return target.faction === 'undead' && FRIENDLY_FIRE;
  }

  private damage(target: CombatTarget, amount: number) {
    if (!Number.isFinite(amount) || amount <= 0 || target.hp <= 0) return;
    const resolvedAmount = resolveDamage({ amount });
    if (resolvedAmount <= 0) return;
    const result = applyHitPointDelta(target.hp, target.max, resolvedAmount);
    target.hp = result.value;
    if (!target.dummy && result.delta > 0) this.onTargetDamage(target, result.delta, result.defeated);
    if (target.hp <= 0) this.timedStatuses.removeTarget(target.id);
    if (target.hp <= 0 && target.dummy) target.hp = target.max;
    target.bar.scale.x = Math.max(0.02, target.hp / target.max);
  }
}
