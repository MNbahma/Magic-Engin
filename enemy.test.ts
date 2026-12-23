import test from 'node:test';
import assert from 'node:assert/strict';
import { strike, think, type Brain } from '../src/enemies/enemyAI';

test('melee chases, winds up, attacks once, then recovers', () => {
  const brain: Brain = { state: 'idle', timer: 0 };
  assert.equal(think(brain, 'melee', 10, 0.1).move, 1);
  think(brain, 'melee', 1, 0.1);
  assert.equal(brain.state, 'windup');
  assert.equal(think(brain, 'melee', 1, 0.5).attack, true);
  assert.equal(brain.state, 'recover');
  assert.equal(think(brain, 'melee', 1, 0.1).attack, false);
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
