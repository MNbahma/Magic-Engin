import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EARTH_RULES, LIGHTNING_RULES, WIND_RULES, createWindKnockback } from '../src/domain/magic/ElementalRules';
import { ICE_RULES, WATER_RULES, noStatus, reactSurface, refreshIceSurfaceContact, type Surface } from '../src/domain/magic/interactions';
import { PlayerElementalControl } from '../src/domain/player/PlayerElementalControl';
import { strike, think } from '../src/domain/enemies/enemyAI';
import { PlayerController } from '../src/systems/player/PlayerController';
import type { InputManager } from '../src/infrastructure/browser/InputManager';
import { SpellTargetEffects } from '../src/systems/magic/SpellTargetEffects';
import { Surfaces } from '../src/systems/magic/Surfaces';
import type { CombatTarget } from '../src/systems/combat/CombatTarget';
import type { PhysicsSystem } from '../src/infrastructure/physics/PhysicsSystem';

let nextId = 100;
function target(x: number, z = 0, faction: 'enemy' | 'neutral' | 'undead' = 'enemy'): CombatTarget {
  return {
    id: nextId++,
    faction,
    x,
    z,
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

test('lightning jumps to at most two nearest enemies with bounded damage falloff', () => {
  const first = target(0);
  const second = target(2);
  const third = target(4);
  const fourth = target(6);
  const effects = new SpellTargetEffects([first, second, third, fourth]);

  effects.applyBurst({ x: 0, z: 0 }, 0.1, { damage: 10, heal: 0, ids: ['lightning'] }, 1, 1);

  assert.equal(first.hp, 90);
  assert.ok(Math.abs(second.hp - 94.5) < 1e-8);
  assert.ok(Math.abs(third.hp - 96.975) < 1e-8);
  assert.equal(fourth.hp, 100);
  assert.equal(second.stun, 0.5);
  assert.equal(third.stun, 0.5);
  assert.equal(LIGHTNING_RULES.maximumJumps, 2);
});

test('lightning chains skip neutral and allied targets and prefer the nearest hostile', () => {
  const primary = target(0);
  const dummy = target(1, 0, 'neutral');
  const ally = target(1.2, 0, 'undead');
  const nearestEnemy = target(2.1);
  const nextEnemy = target(4.2);
  const effects = new SpellTargetEffects([primary, dummy, ally, nearestEnemy, nextEnemy]);

  effects.applyBurst({ x: 0, z: 0 }, 0.1, { damage: 10, heal: 0, ids: ['lightning'] }, 1, 1);

  assert.equal(dummy.hp, 100);
  assert.equal(ally.hp, 100);
  assert.ok(nearestEnemy.hp < 100);
  assert.ok(nextEnemy.hp < 100);
});

test('wet targets take double lightning damage on a direct hit and on an arc', () => {
  const primary = target(0);
  const wetArcTarget = target(2);
  wetArcTarget.status.wet = 2;
  const effects = new SpellTargetEffects([primary, wetArcTarget]);

  effects.applyBurst({ x: 0, z: 0 }, 0.1, { damage: 10, heal: 0, ids: ['lightning'] }, 1, 1);

  assert.equal(primary.hp, 90);
  assert.ok(Math.abs(wetArcTarget.hp - 89) < 1e-8);
});

test('earth impact staggers enemies and deals increased damage to frozen targets', () => {
  const frozen = target(0);
  frozen.status.frozen = 2;
  const effects = new SpellTargetEffects([frozen]);

  effects.applyBurst({ x: 0, z: 0 }, 1, { damage: 10, heal: 0, ids: ['earth'] }, 1, 1);

  assert.equal(frozen.hp, 85);
  assert.equal(frozen.status.frozen, 0);
  assert.equal(frozen.root, EARTH_RULES.staggerSeconds);
});

test('earth stagger does not root neutral training dummies', () => {
  const dummy = target(0, 0, 'neutral');
  const effects = new SpellTargetEffects([dummy]);

  effects.applyBurst({ x: 0, z: 0 }, 1, { damage: 10, heal: 0, ids: ['earth'] }, 1, 1);

  assert.equal(dummy.root, 0);
});

test('earth barricades create real physics colliders, stay capped and expire cleanly', () => {
  let created = 0;
  let removed = 0;
  const physics = {
    addWall: () => {
      created++;
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        removed++;
      };
    },
  } as unknown as PhysicsSystem;
  const surfaces = new Surfaces(physics);

  for (let i = 0; i < EARTH_RULES.maximumWalls + 2; i++) {
    surfaces.wall(new THREE.Vector3(i, 0, 8), new THREE.Vector3(0, 0, 0));
  }
  assert.equal(created, EARTH_RULES.maximumWalls + 2);
  assert.equal(surfaces.earthWallCount, EARTH_RULES.maximumWalls);
  assert.equal(removed, 2);

  surfaces.update(EARTH_RULES.wallDurationSeconds + 0.1);
  assert.equal(surfaces.earthWallCount, 0);
  assert.equal(removed, created);

  surfaces.dispose();
  surfaces.dispose();
  assert.equal(removed, created);
});


test('lightning chains stop when the next hostile is outside the per-hop range', () => {
  const primary = target(0);
  const inRange = target(4.2);
  const outOfRange = target(8.46);
  const effects = new SpellTargetEffects([primary, inRange, outOfRange]);

  effects.applyBurst({ x: 0, z: 0 }, 0.1, { damage: 10, heal: 0, ids: ['lightning'] }, 1, 1);

  assert.ok(inRange.hp < 100);
  assert.equal(outOfRange.hp, 100);
});

test('player lightning shock interrupts movement and casting, then observes its cooldown', () => {
  const control = new PlayerElementalControl();
  assert.equal(control.applyLightningShock(), true);
  assert.equal(control.movementLocked, true);
  assert.equal(control.castingLocked, true);
  assert.equal(control.stunRemaining, LIGHTNING_RULES.stunSeconds);

  control.update(LIGHTNING_RULES.stunSeconds);
  assert.equal(control.movementLocked, false);
  assert.equal(control.castingLocked, false);
  assert.equal(control.applyLightningShock(), false);

  control.update(LIGHTNING_RULES.stunCooldownSeconds - LIGHTNING_RULES.stunSeconds);
  assert.equal(control.applyLightningShock(), true);
  control.reset();
  assert.equal(control.movementLocked, false);
  assert.equal(control.applyLightningShock(), true);
});

test('earth roots player movement without disabling spell casting', () => {
  const control = new PlayerElementalControl();
  control.applyEarthRoot();
  assert.equal(control.movementLocked, true);
  assert.equal(control.castingLocked, false);
  assert.equal(control.rootRemaining, EARTH_RULES.staggerSeconds);
  control.update(EARTH_RULES.staggerSeconds + 0.01);
  assert.equal(control.movementLocked, false);
});

test('stunned enemies cancel a pending attack wind-up', () => {
  const brain = { state: 'windup' as const, timer: 0.1 };
  const action = think(brain, 'melee', 1, 0.2, undefined, { isStunned: true, canAttack: false });
  assert.equal(action.attack, false);
  assert.equal(brain.state, 'chase');
  assert.equal(brain.timer, 0);
});

test('lightning stun uses shared duration and recovery tuning', () => {
  const body = { resist: {}, stun: 0, root: 0, push: 0, calm: 0 };
  strike(body, ['lightning']);
  assert.equal(body.stun, LIGHTNING_RULES.stunSeconds);
  assert.equal(body.calm, LIGHTNING_RULES.stunCooldownSeconds);
});

test('both water and ice surfaces conduct lightning', () => {
  const water: Surface = { x: 0, z: 0, radius: 2, kind: 'water', life: 5 };
  const ice: Surface = { x: 0, z: 0, radius: 2, kind: 'ice', life: 5 };
  assert.equal(reactSurface(water, ['lightning']), 'conduct');
  assert.equal(reactSurface(ice, ['lightning']), 'conduct');
  assert.equal(ice.kind, 'ice');

  const meltingIce: Surface = { ...ice };
  assert.equal(reactSurface(meltingIce, ['fire', 'lightning']), 'conduct');
  assert.equal(meltingIce.kind, 'water');

  const temporaryWater: Surface = { ...water, life: 5 };
  assert.equal(reactSurface(temporaryWater, ['fire', 'lightning']), 'remove');
});

test('player controller stops movement and rejects dodge while hard-controlled', () => {
  const position = { x: 0, y: 1, z: 0 };
  let moved = 0;
  let consumedSpace = 0;
  const character = {
    position: () => ({ ...position }),
    move: (delta: { x: number; y: number; z: number }) => {
      position.x += delta.x;
      position.y += delta.y;
      position.z += delta.z;
      moved += Math.hypot(delta.x, delta.z);
      return true;
    },
    teleport: (at: { x: number; y: number; z: number }) => Object.assign(position, at),
    collider: {},
  };
  const input = {
    keys: new Set(['KeyW']),
    sprinting: false,
    consume: (key: string) => {
      if (key === 'Space') { consumedSpace++; return true; }
      return false;
    },
  } as unknown as InputManager;
  const physics = { createCharacter: () => character } as unknown as PhysicsSystem;
  const player = new PlayerController(physics, input);
  const aim = new THREE.Vector3(0, 0, -1);

  for (let frame = 0; frame < 10; frame++) player.update(1 / 60, 0, aim, 1, true);
  assert.equal(moved, 0);
  assert.equal(consumedSpace, 10);

  player.update(1 / 60, 0, aim, 1, false);
  assert.ok(moved > 0);
});


test('dry ice hits freeze enemies for the configured duration', () => {
  const enemy = target(0);
  const effects = new SpellTargetEffects([enemy]);
  effects.applyBurst({ x: 0, z: 0 }, 1, { damage: 11, heal: 0, ids: ['ice'] }, 1, 1);
  assert.equal(enemy.status.frozen, ICE_RULES.freezeDurationSeconds);
  assert.equal(enemy.status.wet, 0);
  assert.equal(enemy.status.burning, 0);
});

test('ice surfaces freeze occupants, melt into water under fire, and expire', () => {
  const surfaces = new Surfaces({} as PhysicsSystem);
  const point = new THREE.Vector3(0, 0, 0);
  assert.deepEqual(surfaces.impact(point, 1, ['ice']), []);
  assert.equal(surfaces.icePatchCount, 1);
  assert.equal(surfaces.iceAt(0, 0), true);
  assert.equal(surfaces.wetAt(0, 0), false);

  const enemy = target(0, 0);
  const effects = new SpellTargetEffects([enemy]);
  effects.update(1 / 60, surfaces);
  assert.ok(enemy.status.frozen > 0);

  surfaces.impact(point, 1, ['fire']);
  assert.equal(surfaces.iceAt(0, 0), false);
  assert.equal(surfaces.wetAt(0, 0), true);
  surfaces.update(WATER_RULES.poolDurationSeconds + 0.1);
  assert.equal(surfaces.wetAt(0, 0), false);
  surfaces.dispose();
});

test('ice surfaces remain within their independent patch cap', () => {
  const surfaces = new Surfaces({} as PhysicsSystem);
  for (let i = 0; i < ICE_RULES.maximumPatches + 3; i++) {
    surfaces.impact(new THREE.Vector3(20 + i * 5, 0, 20), 0.1, ['ice']);
  }
  assert.equal(surfaces.icePatchCount, ICE_RULES.maximumPatches);
  surfaces.dispose();
});

test('ice surface contact refreshes freeze and clears Wet/Burning', () => {
  const status = noStatus();
  status.wet = 2;
  status.burning = 1;
  refreshIceSurfaceContact(status, true);
  assert.equal(status.wet, 0);
  assert.equal(status.burning, 0);
  assert.equal(status.frozen, ICE_RULES.surfaceRefreshSeconds);
  const freeze = status.frozen;
  refreshIceSurfaceContact(status, false);
  assert.equal(status.frozen, freeze);
});

test('wind gust applies a directional impulse to hostile enemies only', () => {
  const enemy = target(3, 4);
  const ally = target(3, 4, 'undead');
  const effects = new SpellTargetEffects([enemy, ally]);
  effects.applyBurst({ x: 0, z: 0 }, 5, { damage: 5, heal: 0, ids: ['wind'] }, 1, 1);
  assert.ok(Math.abs((enemy.knockback?.x ?? 0) - 0.6) < 1e-8);
  assert.ok(Math.abs((enemy.knockback?.z ?? 0) - 0.8) < 1e-8);
  assert.equal(enemy.knockback?.speed, WIND_RULES.pushSpeed);
  assert.equal(enemy.knockback?.remaining, WIND_RULES.pushDurationSeconds);
  assert.equal(enemy.push, WIND_RULES.pushDurationSeconds);
  assert.equal(ally.knockback, undefined);
  assert.equal(ally.push, 0);
});

test('wind impulse rejects zero-distance and invalid inputs', () => {
  assert.equal(createWindKnockback({ x: 1, z: 1 }, { x: 1, z: 1 }), null);
  assert.equal(createWindKnockback({ x: Number.NaN, z: 1 }, { x: 0, z: 0 }), null);
});


test('player ice freeze blocks movement and casting until its timer expires', () => {
  const control = new PlayerElementalControl();
  control.applyIceFreeze(ICE_RULES.freezeDurationSeconds);
  assert.equal(control.movementLocked, true);
  assert.equal(control.castingLocked, true);
  assert.equal(control.freezeRemaining, ICE_RULES.freezeDurationSeconds);
  control.update(ICE_RULES.freezeDurationSeconds);
  assert.equal(control.movementLocked, false);
  assert.equal(control.castingLocked, false);
  control.reset();
  assert.equal(control.freezeRemaining, 0);
});
