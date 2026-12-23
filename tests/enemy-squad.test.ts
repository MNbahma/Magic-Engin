import test from 'node:test';
import assert from 'node:assert/strict';
import { coordinateSquad } from '../src/domain/enemies/EnemySquadTactics';
import { think, STATS, type Brain } from '../src/domain/enemies/enemyAI';

test('squad coordinator limits simultaneous new attack cycles by enemy role', () => {
  const members = [
    { id: 1, kind: 'melee' as const, state: 'chase' as const, distance: 1 },
    { id: 2, kind: 'melee' as const, state: 'chase' as const, distance: 2 },
    { id: 3, kind: 'melee' as const, state: 'chase' as const, distance: 3 },
    { id: 4, kind: 'melee' as const, state: 'chase' as const, distance: 4 },
    { id: 5, kind: 'ranged' as const, state: 'chase' as const, distance: 8 },
    { id: 6, kind: 'ranged' as const, state: 'chase' as const, distance: 9 },
    { id: 7, kind: 'ranged' as const, state: 'chase' as const, distance: 10 },
    { id: 8, kind: 'heavy' as const, state: 'chase' as const, distance: 4 },
    { id: 9, kind: 'heavy' as const, state: 'chase' as const, distance: 5 },
  ];

  const orders = coordinateSquad(members);
  assert.deepEqual(members.map((member) => orders.get(member.id)?.canAttack), [
    true, true, false, false,
    true, true, false,
    true, false,
  ]);
});

test('committed windups and recoveries keep their slots before new attackers are selected', () => {
  const orders = coordinateSquad([
    { id: 1, kind: 'melee', state: 'chase', distance: 0.8 },
    { id: 2, kind: 'melee', state: 'windup', distance: 2.5 },
    { id: 3, kind: 'melee', state: 'recover', distance: 3 },
    { id: 4, kind: 'melee', state: 'chase', distance: 1 },
  ]);

  assert.equal(orders.get(2)?.canAttack, true);
  assert.equal(orders.get(3)?.canAttack, true);
  assert.equal(orders.get(1)?.canAttack, false);
  assert.equal(orders.get(4)?.canAttack, false);
});

test('dead enemies do not consume attack slots and ties resolve by stable id', () => {
  const orders = coordinateSquad([
    { id: 9, kind: 'melee', state: 'chase', distance: 2 },
    { id: 3, kind: 'melee', state: 'chase', distance: 2 },
    { id: 1, kind: 'melee', state: 'dead', distance: 0 },
    { id: 5, kind: 'melee', state: 'chase', distance: 2.1 },
  ]);

  assert.equal(orders.get(3)?.canAttack, true);
  assert.equal(orders.get(9)?.canAttack, true);
  assert.equal(orders.get(1)?.canAttack, false);
  assert.equal(orders.get(5)?.canAttack, false);
});

test('non-attacking melee reserves a perimeter position instead of piling onto the player', () => {
  const brain: Brain = { state: 'chase', timer: 0, orbitDirection: -1 };
  const action = think(brain, 'melee', 1.2, 1 / 60, STATS.melee, { canAttack: false });

  assert.equal(brain.state, 'chase');
  assert.equal(action.attack, false);
  assert.equal(action.move, -1);
  assert.equal(action.strafe, -0.8);
});

test('non-attacking ranged enemies keep a support distance and continue changing angle', () => {
  const brain: Brain = { state: 'chase', timer: 0, orbitDirection: 1 };
  const action = think(brain, 'ranged', 8, 1 / 60, STATS.ranged, {
    canAttack: false,
    hasLineOfSight: true,
  });

  assert.equal(brain.state, 'chase');
  assert.equal(action.attack, false);
  assert.equal(action.move, 0);
  assert.equal(action.strafe, 1);
});

test('attack reservations do not cancel a telegraphed attack already in progress', () => {
  const brain: Brain = { state: 'windup', timer: 0.1 };
  const action = think(brain, 'melee', 1, 0.2, STATS.melee, { canAttack: false });

  assert.equal(action.attack, true);
  assert.equal(brain.state, 'recover');
});
