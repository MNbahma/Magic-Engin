import test from 'node:test';
import assert from 'node:assert/strict';
import { strike, think, STATS, type Brain } from '../src/domain/enemies/enemyAI';
import { distanceSquaredPointToSegment2D } from '../src/shared/math/geometry';

test('melee chases, winds up, attacks once, then recovers', () => {
  const brain: Brain = { state: 'idle', timer: 0 };
  assert.equal(think(brain, 'melee', 10, 0.1).move, 1);
  think(brain, 'melee', 1, 0.1);
  assert.equal(brain.state, 'windup');
  assert.equal(think(brain, 'melee', 1, 0.5).attack, true);
  assert.equal(brain.state, 'recover');
  assert.equal(think(brain, 'melee', 1, 0.1).attack, false);
});

test('melee enemies flank from alternating sides instead of following the same line', () => {
  const left: Brain = { state: 'chase', timer: 0, orbitDirection: -1 };
  const right: Brain = { state: 'chase', timer: 0, orbitDirection: 1 };
  const leftAction = think(left, 'melee', 2.8, 0.1);
  const rightAction = think(right, 'melee', 2.8, 0.1);

  assert.equal(leftAction.move, 1);
  assert.equal(rightAction.move, 1);
  assert.equal(leftAction.strafe, -0.45);
  assert.equal(rightAction.strafe, 0.45);
});

test('ranged enemies keep distance and strafe while recovering', () => {
  const brain: Brain = { state: 'recover', timer: 0.5, orbitDirection: -1 };
  const action = think(brain, 'ranged', 8, 0.1, STATS.ranged);

  assert.equal(action.move, 0);
  assert.equal(action.strafe, -0.75);
  assert.equal(brain.timer, 0.4);
});

test('ranged enemies retreat when approached and advance when outside attack range', () => {
  const retreat = think({ state: 'chase', timer: 0 }, 'ranged', 4, 0.1);
  const advance = think({ state: 'chase', timer: 0 }, 'ranged', 12, 0.1);

  assert.equal(retreat.move, -1);
  assert.equal(advance.move, 1);
});

test('ranged enemies do not begin or finish attacks without line of sight', () => {
  const blocked: Brain = { state: 'chase', timer: 0, orbitDirection: 1 };
  const blockedAction = think(blocked, 'ranged', 8, 0.1, STATS.ranged, { hasLineOfSight: false });
  assert.equal(blocked.state, 'chase');
  assert.equal(blockedAction.attack, false);
  assert.equal(blockedAction.strafe, 1);

  const windup: Brain = { state: 'windup', timer: 0.2, orbitDirection: -1 };
  const cancelled = think(windup, 'ranged', 8, 0.1, STATS.ranged, { hasLineOfSight: false });
  assert.equal(windup.state, 'chase');
  assert.equal(cancelled.attack, false);
  assert.equal(cancelled.strafe, -1);
});

test('heavy enemies commit to a slow windup without lateral feints', () => {
  const brain: Brain = { state: 'chase', timer: 0, orbitDirection: -1 };
  const action = think(brain, 'heavy', 2, 0.1);

  assert.equal(brain.state, 'windup');
  assert.equal(brain.timer, STATS.heavy.windup);
  assert.equal(action.move, 0);
  assert.equal(action.strafe, 0);
});

test('invalid elapsed time cannot reverse or poison a windup timer', () => {
  const brain: Brain = { state: 'windup', timer: 0.2 };
  think(brain, 'melee', 1, Number.NaN);
  assert.equal(brain.timer, 0.2);
  think(brain, 'melee', 1, -3);
  assert.equal(brain.timer, 0.2);
});

test('ranged backs away and elements affect bodies', () => {
  assert.equal(think({ state: 'chase', timer: 0 }, 'ranged', 2, 0.1).move, -1);
  const body = { resist: { fire: 1.5 }, stun: 0, root: 0, push: 0, calm: 0 };
  assert.equal(strike(body, ['fire', 'wood']), 1.5);
  assert.ok(body.root > 0);
  strike(body, ['lightning']);
  body.stun = 0;
  strike(body, ['lightning']);
  assert.equal(body.stun, 0);
});

test('swept projectile collision detects crossings and respects misses', () => {
  assert.equal(distanceSquaredPointToSegment2D(
    { x: 5, z: 0 }, { x: 0, z: 0 }, { x: 10, z: 0 }), 0);
  assert.equal(distanceSquaredPointToSegment2D(
    { x: 5, z: 2 }, { x: 0, z: 0 }, { x: 10, z: 0 }), 4);
  assert.equal(distanceSquaredPointToSegment2D(
    { x: 2, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }), 4);
});
