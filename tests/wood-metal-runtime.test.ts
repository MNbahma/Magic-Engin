import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { METAL_RULES, WOOD_RULES } from '../src/domain/magic/ElementalRules';
import { noStatus } from '../src/domain/magic/interactions';
import { SpellTargetEffects } from '../src/systems/magic/SpellTargetEffects';
import { Surfaces } from '../src/systems/magic/Surfaces';
import type { CombatTarget } from '../src/systems/combat/CombatTarget';
import type { PhysicsSystem } from '../src/infrastructure/physics/PhysicsSystem';

let nextId = 70_000;
function makeTarget(x = 0, z = 0, faction: 'enemy' | 'undead' | 'neutral' = 'enemy'): CombatTarget {
  return {
    id: nextId++, faction, x, z, hp: 100, max: 100, dummy: faction === 'neutral', color: 0xffffff,
    status: noStatus(), resist: {}, stun: 0, root: 0, push: 0, calm: 0,
    body: { material: { color: { set() {} } } },
    bar: { scale: { x: 1 } },
  } as unknown as CombatTarget;
}

const noSurfaces = {
  wetAt: () => false,
  burningAt: () => false,
  iceAt: () => false,
  rootingAt: () => false,
} as unknown as Surfaces;

test('Wood direct hits root hostile targets using the shared root duration', () => {
  const enemy = makeTarget();
  const effects = new SpellTargetEffects([enemy]);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: ['wood'] }, 1, 1);

  assert.equal(enemy.hp, 90);
  assert.equal(enemy.root, WOOD_RULES.rootDurationSeconds);
});

test('Wood impact creates a bounded bramble field that merges nearby patches and roots enemies in contact', () => {
  const surfaces = new Surfaces({} as PhysicsSystem);
  const enemy = makeTarget(0.5, 0.25);
  const ally = makeTarget(0.5, 0.25, 'undead');
  const effects = new SpellTargetEffects([enemy, ally]);

  surfaces.impact(new THREE.Vector3(0, 0, 0), 1, ['wood']);
  surfaces.impact(new THREE.Vector3(0.2, 0, 0.2), 1, ['wood']);
  assert.equal(surfaces.bramblePatchCount, 1);
  assert.equal(surfaces.rootingAt(enemy.x, enemy.z), true);

  effects.update(1 / 60, surfaces);
  assert.equal(enemy.root, WOOD_RULES.surfaceContactRefreshSeconds);
  assert.equal(ally.root, 0);

  surfaces.update(WOOD_RULES.brambleDurationSeconds + 0.1);
  assert.equal(surfaces.bramblePatchCount, 0);
  assert.equal(surfaces.rootingAt(enemy.x, enemy.z), false);
  surfaces.dispose();
});

test('Wood bramble fields enforce the patch cap and reset cleanly', () => {
  const surfaces = new Surfaces({} as PhysicsSystem);
  for (let i = 0; i < WOOD_RULES.maximumBramblePatches + 3; i++) {
    surfaces.impact(new THREE.Vector3(i * 8, 0, 0), 0.5, ['wood']);
  }
  assert.equal(surfaces.bramblePatchCount, WOOD_RULES.maximumBramblePatches);
  surfaces.reset();
  assert.equal(surfaces.bramblePatchCount, 0);
  surfaces.dispose();
});

test('Metal applies a non-stacking armour break that increases subsequent damage and then expires', () => {
  const enemy = makeTarget();
  const effects = new SpellTargetEffects([enemy]);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 18, heal: 0, ids: ['metal'] }, 1, 1);
  assert.equal(enemy.hp, 82);
  assert.equal(enemy.status.armorBroken, METAL_RULES.armorBreakDurationSeconds);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: [] }, 1, 1);
  assert.equal(enemy.hp, 69.5);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: ['metal'] }, 1, 1);
  assert.equal(enemy.status.armorBroken, METAL_RULES.armorBreakDurationSeconds);

  effects.update(METAL_RULES.armorBreakDurationSeconds + 0.1, noSurfaces);
  assert.equal(enemy.status.armorBroken, 0);
  // A fresh hit resolver must observe the expired status and return to normal damage.
  new SpellTargetEffects([enemy]).applyBurst(
    { x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: [] }, 1, 1,
  );
  assert.equal(enemy.hp, 47);
});

test('Metal armour break is hostile-only while its existing frozen-target bonus remains', () => {
  const enemy = makeTarget();
  const ally = makeTarget(0, 0, 'undead');
  const effects = new SpellTargetEffects([enemy, ally]);
  enemy.status.frozen = 1;

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: ['metal'] }, 1, 1);

  assert.equal(enemy.hp, 85);
  assert.equal(enemy.status.frozen, 0);
  assert.equal(enemy.status.armorBroken, METAL_RULES.armorBreakDurationSeconds);
  assert.equal(ally.status.armorBroken, 0);
});

test('Wood and Metal retain their independent spell profiles', async () => {
  const { PROFILES } = await import('../src/domain/magic/rules');
  assert.equal(PROFILES.wood.status, 'ریشه‌گیر');
  assert.equal(PROFILES.metal.status, 'شکستن زره');
  assert.equal(PROFILES.wood.delivery, 'پرتابه');
  assert.equal(PROFILES.metal.delivery, 'پرتابه');
});
