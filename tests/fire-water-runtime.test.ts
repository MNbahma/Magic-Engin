import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FIRE_RULES, WATER_RULES, affect, noStatus, refreshSurfaceContact, tick } from '../src/domain/magic/interactions';
import { PlayerController } from '../src/systems/player/PlayerController';
import type { InputManager } from '../src/infrastructure/browser/InputManager';
import { createWaterKnockback, wetMovementMultiplier } from '../src/domain/magic/ElementalRules';
import { SpellTargetEffects } from '../src/systems/magic/SpellTargetEffects';
import { Surfaces } from '../src/systems/magic/Surfaces';
import type { CombatTarget } from '../src/systems/combat/CombatTarget';
import type { PhysicsSystem } from '../src/infrastructure/physics/PhysicsSystem';

let nextId = 1;
function makeTarget(x = 0, z = 0, faction: 'enemy' | 'neutral' | 'undead' = 'enemy'): CombatTarget {
  return {
    id: nextId++,
    faction,
    x, z,
    hp: 100,
    max: 100,
    dummy: faction === 'neutral',
    color: 0xffffff,
    status: noStatus(),
    resist: {},
    stun: 0,
    root: 0,
    push: 0,
    calm: 0,
    body: { material: { color: { set() {} } } },
    bar: { scale: { x: 1 } },
  } as unknown as CombatTarget;
}

const noSurfaces = {
  burningAt: () => false,
  wetAt: () => false,
  iceAt: () => false,
} as unknown as Surfaces;

test('dry fire ignites once and deals exactly 18 damage over three seconds', () => {
  const status = noStatus();
  affect(status, ['fire']);
  assert.equal(status.burning, FIRE_RULES.burnDurationSeconds);
  let damage = 0;
  for (let i = 0; i < 180; i++) damage += tick(status, 1 / 60);
  assert.ok(Math.abs(damage - 18) < 1e-8);
  assert.equal(status.burning, 0);
});

test('water extinguishes fire, leaves four seconds of wetness and prevents burn ticks', () => {
  const status = noStatus();
  affect(status, ['fire']);
  affect(status, ['water']);
  assert.equal(status.burning, 0);
  assert.equal(status.wet, WATER_RULES.wetDurationSeconds);
  assert.equal(tick(status, 0.5), 0);
});

test('fire meeting a wet target has reduced direct damage and does not ignite it', () => {
  const status = noStatus();
  status.wet = 2;
  const multiplier = affect(status, ['fire']);
  assert.equal(multiplier, 0.5);
  assert.equal(status.wet, 0);
  assert.equal(status.burning, 0);
});

test('combined water and fire contact has deterministic water priority', () => {
  const first = noStatus();
  const second = noStatus();
  affect(first, ['water', 'fire']);
  affect(second, ['fire', 'water']);
  assert.deepEqual(first, second);
  assert.equal(first.burning, 0);
  assert.equal(first.wet, WATER_RULES.wetDurationSeconds);
});

test('burning spreads to one nearby dry enemy per interval but not to wet enemies', () => {
  const source = makeTarget(0, 0);
  const near = makeTarget(1.2, 0);
  const wet = makeTarget(0, 1.2);
  wet.status.wet = 2;
  const effects = new SpellTargetEffects([source, near, wet]);
  effects.applyBurst({ x: 0, z: 0 }, 0.1, { damage: 8, heal: 0, ids: ['fire'] }, 1, 1);
  assert.equal(source.status.burning, FIRE_RULES.burnDurationSeconds);

  effects.update(FIRE_RULES.spreadIntervalSeconds, noSurfaces);
  assert.ok(near.status.burning > 0);
  assert.equal(wet.status.burning, 0);
  assert.ok(near.status.burning < FIRE_RULES.burnDurationSeconds);
});

test('water pressure applies a radial impulse to enemies and never to allies', () => {
  const enemy = makeTarget(1.2, 1.6);
  const ally = makeTarget(1.2, 1.6, 'undead');
  const effects = new SpellTargetEffects([enemy, ally]);
  effects.applyBurst(
    { x: 0, z: 0 },
    2,
    { damage: 4, heal: 0, ids: ['water'] },
    1,
    1,
  );
  assert.ok(Math.abs((enemy.knockback?.x ?? 0) - 0.6) < 1e-8);
  assert.ok(Math.abs((enemy.knockback?.z ?? 0) - 0.8) < 1e-8);
  assert.equal(enemy.knockback?.speed, WATER_RULES.knockbackSpeed);
  assert.equal(ally.knockback, undefined);
  assert.equal(enemy.status.wet, WATER_RULES.wetDurationSeconds);
});

test('wet movement modifier slows wet enemies without rooting dry enemies', () => {
  assert.equal(wetMovementMultiplier({ wet: 0 }), 1);
  assert.equal(wetMovementMultiplier({ wet: 0.01 }), WATER_RULES.wetMovementMultiplier);
});

test('fire patches merge, burn targets in contact and are extinguished by water', () => {
  const surfaces = new Surfaces({} as PhysicsSystem);
  const point = new THREE.Vector3(0, 0, 0);
  surfaces.impact(point, 1, ['fire']);
  surfaces.impact(new THREE.Vector3(0.2, 0, 0.2), 1, ['fire']);
  assert.equal(surfaces.firePatchCount, 1);
  assert.equal(surfaces.burningAt(0, 0), true);

  const target = makeTarget(0, 0);
  const effects = new SpellTargetEffects([target]);
  effects.update(1 / 60, surfaces);
  assert.ok(target.status.burning > 0);

  surfaces.impact(point, 1, ['water']);
  assert.equal(surfaces.firePatchCount, 0);
  assert.equal(surfaces.burningAt(0, 0), false);
  surfaces.dispose();
  surfaces.dispose();
});

test('water pools expand, wet their final footprint, expire and stay within the pool cap', () => {
  const surfaces = new Surfaces({} as PhysicsSystem);
  surfaces.impact(new THREE.Vector3(0, 0, 0), 2, ['water']);
  assert.equal(surfaces.waterPoolCount, 2);
  assert.equal(surfaces.wetAt(1.4, 0), false);
  surfaces.update(WATER_RULES.poolGrowthSeconds + 0.01);
  assert.equal(surfaces.wetAt(1.4, 0), true);

  for (let i = 0; i < 20; i++) {
    surfaces.impact(new THREE.Vector3(20 + i * 4, 0, 20), 1, ['water']);
  }
  assert.ok(surfaces.waterPoolCount <= WATER_RULES.maximumPools);
  surfaces.update(WATER_RULES.poolDurationSeconds + 0.1);
  assert.equal(surfaces.waterPoolCount, 1);
  surfaces.dispose();
});

test('water knockback rejects invalid or zero-distance input', () => {
  assert.equal(createWaterKnockback({ x: 1, z: 1 }, { x: 1, z: 1 }), null);
  assert.equal(createWaterKnockback({ x: Number.NaN, z: 1 }, { x: 0, z: 0 }), null);
});


test('surface contact burns on fire, water contact extinguishes, and Wet blocks fire contact', () => {
  const status = noStatus();
  refreshSurfaceContact(status, { water: false, fire: true });
  assert.equal(status.burning, FIRE_RULES.surfaceContactRefreshSeconds);
  assert.ok(tick(status, 1 / 60) > 0);

  status.burning = 2;
  refreshSurfaceContact(status, { water: true, fire: true });
  assert.equal(status.burning, 0);
  assert.ok(status.wet > 0);
  assert.equal(tick(status, 1 / 60), 0);

  status.wet = 1;
  status.burning = 0;
  refreshSurfaceContact(status, { water: false, fire: true });
  assert.equal(status.burning, 0);
  assert.equal(status.wet, 1);
});

test('player walking speed is reduced by the Wet movement factor', () => {
  const travel = (factor: number) => {
    const position = { x: 0, y: 1, z: 0 };
    let distance = 0;
    const character = {
      position: () => ({ ...position }),
      move: (delta: { x: number; y: number; z: number }) => {
        position.x += delta.x;
        position.y += delta.y;
        position.z += delta.z;
        distance += Math.hypot(delta.x, delta.z);
        return true;
      },
      teleport: (at: { x: number; y: number; z: number }) => Object.assign(position, at),
      collider: {},
    };
    const input = {
      keys: new Set(['KeyW']),
      sprinting: false,
      consume: () => false,
    } as unknown as InputManager;
    const physics = { createCharacter: () => character } as unknown as PhysicsSystem;
    const controller = new PlayerController(physics, input);
    const aim = new THREE.Vector3(0, 0, -1);
    for (let frame = 0; frame < 60; frame++) controller.update(1 / 60, 0, aim, factor);
    return distance;
  };

  const dryDistance = travel(1);
  const wetDistance = travel(WATER_RULES.wetMovementMultiplier);
  assert.ok(wetDistance < dryDistance);
  assert.ok(Math.abs(wetDistance / dryDistance - WATER_RULES.wetMovementMultiplier) < 0.02);
});
