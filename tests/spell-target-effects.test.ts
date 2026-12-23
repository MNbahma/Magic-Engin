import test from 'node:test';
import assert from 'node:assert/strict';
import { SpellTargetEffects } from '../src/systems/magic/SpellTargetEffects';
import type { CombatTarget } from '../src/systems/combat/CombatTarget';

function makeTarget(x = 0, z = 0, hp = 50): CombatTarget {
  return {
    id: 1,
    faction: 'enemy',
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
