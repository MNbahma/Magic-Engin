import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCANE_RULES, CHAOS_RULES, chaosPhase, distortChaosAction,
} from '../src/domain/magic/ElementalRules';
import { noStatus } from '../src/domain/magic/interactions';
import { SpellTargetEffects } from '../src/systems/magic/SpellTargetEffects';
import type { CombatTarget } from '../src/systems/combat/CombatTarget';
import type { Surfaces } from '../src/systems/magic/Surfaces';

let nextId = 80_000;
function makeTarget(faction: 'enemy' | 'undead' | 'neutral' = 'enemy'): CombatTarget {
  return {
    id: nextId++, faction, x: 0, z: 0, hp: 100, max: 100, dummy: faction === 'neutral', color: 0xffffff,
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

test('Chaos applies a timed disorientation only to hostile targets', () => {
  const enemy = makeTarget('enemy');
  const ally = makeTarget('undead');
  const neutral = makeTarget('neutral');
  const effects = new SpellTargetEffects([enemy, ally, neutral]);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 17, heal: 0, ids: ['chaos'] }, 1, 1);

  assert.equal(enemy.hp, 83);
  assert.equal(enemy.status.chaotic, CHAOS_RULES.disorientDurationSeconds);
  // Friendly Fire keeps its existing direct-damage behavior; Chaos status remains hostile-only.
  assert.equal(ally.hp, 83);
  assert.equal(ally.status.chaotic, 0);
  assert.equal(neutral.hp, 83);
  assert.equal(neutral.status.chaotic, 0);

  effects.update(1.25, noSurfaces);
  assert.equal(enemy.status.chaotic, 2.75);
});

test('Chaos phases rotate deterministically through reverse, sidestep and hesitation', () => {
  assert.equal(chaosPhase(4, 2), 'hesitate');
  assert.equal(chaosPhase(3.25, 2), 'reverse');
  assert.equal(chaosPhase(2.5, 2), 'sidestep');
  assert.equal(chaosPhase(0, 2), null);
  assert.equal(chaosPhase(Number.NaN, 2), null);

  const reverse = distortChaosAction({ move: 1, strafe: 0.4, attack: true }, 'reverse', 1);
  assert.deepEqual(reverse, { move: -1, strafe: 0.2, attack: false });

  const sidestep = distortChaosAction({ move: 1, strafe: 0, attack: true }, 'sidestep', -1);
  assert.deepEqual(sidestep, { move: 0, strafe: -1.2, attack: false });

  const hesitate = distortChaosAction({ move: 1, strafe: -0.8, attack: true }, 'hesitate', 1);
  assert.deepEqual(hesitate, { move: 0.25, strafe: -0.2, attack: false });

  const normal = distortChaosAction({ move: 1, strafe: 0.5, attack: true }, null, 1);
  assert.deepEqual(normal, { move: 1, strafe: 0.5, attack: true });
});

test('Arcane prepares one direct spell charge and consumes it on the next damaging spell', () => {
  const enemy = makeTarget();
  const effects = new SpellTargetEffects([enemy]);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 16, heal: 0, ids: ['arcane'] }, 1, 1);
  assert.equal(enemy.hp, 84);
  assert.equal(enemy.status.arcaneCharge, ARCANE_RULES.chargeDurationSeconds);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: [] }, 1, 1);
  assert.equal(enemy.hp, 71);
  assert.equal(enemy.status.arcaneCharge, 0);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: [] }, 1, 1);
  assert.equal(enemy.hp, 61);
});

test('Arcane charge is refreshed, expires on simulation time and is not consumed by zero damage', () => {
  const enemy = makeTarget();
  const effects = new SpellTargetEffects([enemy]);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 0, heal: 0, ids: ['arcane'] }, 1, 1);
  assert.equal(enemy.status.arcaneCharge, ARCANE_RULES.chargeDurationSeconds);

  effects.update(2, noSurfaces);
  assert.equal(enemy.status.arcaneCharge, 4);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 0, heal: 0, ids: [] }, 1, 1);
  assert.equal(enemy.status.arcaneCharge, 4);

  effects.update(4.1, noSurfaces);
  assert.equal(enemy.status.arcaneCharge, 0);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: [] }, 1, 1);
  assert.equal(enemy.hp, 90);
});

test('Chaos and Arcane keep their own spell profiles', async () => {
  const { PROFILES } = await import('../src/domain/magic/rules');
  assert.equal(PROFILES.chaos.status, 'آشفتگی');
  assert.equal(PROFILES.arcane.status, 'مهر آرکین');
  assert.equal(PROFILES.chaos.delivery, 'میدان');
  assert.equal(PROFILES.arcane.delivery, 'پرتو');
});
