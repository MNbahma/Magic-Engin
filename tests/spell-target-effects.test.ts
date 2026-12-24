import test from 'node:test';
import assert from 'node:assert/strict';
import { SpellTargetEffects } from '../src/systems/magic/SpellTargetEffects';
import type { CombatTarget } from '../src/systems/combat/CombatTarget';

let nextTargetId = 1;
function makeTarget(x = 0, z = 0, hp = 50, faction: 'enemy' | 'undead' | 'neutral' = 'enemy'): CombatTarget {
  return {
    id: nextTargetId++,
    faction,
    x,
    z,
    hp,
    max: 100,
    dummy: false,
    color: 0xffffff,
    status: { wet: 0, burning: 0, frozen: 0 },
    resist: {},
    stun: 0,
    root: 0,
    push: 0,
    calm: 0,
    body: { material: { color: { set() {} } } },
    bar: { scale: { x: 1 } },
  } as unknown as CombatTarget;
}

test('burst applies the damage component without subtracting player healing', () => {
  const target = makeTarget();
  const effects = new SpellTargetEffects([target]);
  const hits: number[] = [];
  effects.onTargetDamage = (_target, amount) => hits.push(amount);

  effects.applyBurst(
    { x: 0, z: 0 },
    2,
    { damage: 10, heal: 20, ids: [] },
    1,
    1,
  );

  assert.equal(target.hp, 40);
  assert.deepEqual(hits, [10]);
});

test('healing-only burst does not restore enemy health', () => {
  const target = makeTarget();
  const effects = new SpellTargetEffects([target]);
  let damageEvents = 0;
  effects.onTargetDamage = () => damageEvents++;

  effects.applyBurst(
    { x: 0, z: 0 },
    2,
    { damage: 0, heal: 20, ids: [] },
    1,
    1,
  );

  assert.equal(target.hp, 50);
  assert.equal(damageEvents, 0);
});

test('channel applies damage independently of the healing component', () => {
  const target = makeTarget(2, 0);
  const effects = new SpellTargetEffects([target]);

  effects.applyChannel(
    { x: 0, z: 0 },
    { x: 1, z: 0 },
    5,
    'beam',
    { damage: 10, heal: 20, ids: [] },
    1,
    1,
  );

  assert.equal(target.hp, 38);
});

test('blood spells apply one timed bleeding layer to hostile targets', () => {
  const target = makeTarget();
  const effects = new SpellTargetEffects([target]);
  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: ['blood'] }, 1, 1);
  assert.equal(effects.getBleedingStacks(target.id), 1);
  assert.equal(target.hp, 40);
});


test('healing burst restores living undead allies, clamps at max health and ignores enemies', () => {
  const woundedAlly = makeTarget(1, 0, 40, 'undead');
  const nearlyFullAlly = makeTarget(0, 1, 95, 'undead');
  const enemy = makeTarget(1, 1, 40, 'enemy');
  const effects = new SpellTargetEffects([woundedAlly, nearlyFullAlly, enemy]);

  effects.applyBurst(
    { x: 0, z: 0 },
    2,
    { damage: 0, heal: 15, ids: ['healing'] },
    1,
    1,
  );

  assert.equal(woundedAlly.hp, 55);
  assert.equal(nearlyFullAlly.hp, 100);
  assert.equal(enemy.hp, 40);
});

test('healing channel restores an ally in the beam without healing hostiles', () => {
  const ally = makeTarget(2, 0, 40, 'undead');
  const enemy = makeTarget(2, 0, 40, 'enemy');
  const effects = new SpellTargetEffects([ally, enemy]);

  effects.applyChannel(
    { x: 0, z: 0 },
    { x: 1, z: 0 },
    5,
    'beam',
    { damage: 0, heal: 15, ids: ['healing'] },
    1,
    1,
  );

  assert.equal(ally.hp, 58);
  assert.equal(enemy.hp, 40);
});

test('shield gives nearby living undead a timed barrier and ignores enemies and distant allies', () => {
  const near = makeTarget(1, 0, 50, 'undead');
  const far = makeTarget(8, 0, 50, 'undead');
  const enemy = makeTarget(1, 1, 50, 'enemy');
  const effects = new SpellTargetEffects([near, far, enemy]);

  assert.equal(effects.grantAllyBarrier({ x: 0, z: 0 }, 3.5, 24, 5), 1);
  assert.equal(near.barrier, 24);
  assert.equal(near.barrierTime, 5);
  assert.equal(far.barrier, undefined);
  assert.equal(enemy.barrier, undefined);

  const noSurfaces = {
    burningAt: () => false,
    wetAt: () => false,
    iceAt: () => false,
  } as never;
  effects.update(5.1, noSurfaces);
  assert.equal(near.barrier, 0);
  assert.equal(near.barrierTime, 0);
});
