import test from 'node:test';
import assert from 'node:assert/strict';
import { Dodge } from '../src/domain/player/Dodge';
import { approach } from '../src/domain/player/movement';

test('dodge ends, then waits for its cooldown', () => {
  const d = new Dodge();
  assert.ok(d.start(1, 0));
  d.update(0.3);
  assert.equal(d.active, false);
  assert.equal(d.start(1, 0), false);
  d.update(0.6);
  assert.ok(d.start(0, 1));
});
test('approach never overshoots', () => {
  assert.deepEqual(approach({ x: 0, z: 0 }, { x: 5, z: 0 }, 2), { x: 2, z: 0 });
  assert.deepEqual(approach({ x: 4, z: 0 }, { x: 5, z: 0 }, 2), { x: 5, z: 0 });
});

test('dodge normalises direction and can be reset after respawn', () => {
  const d = new Dodge();
  assert.ok(d.start(3, 4));
  assert.deepEqual(d.direction, { x: 0.6, z: 0.8 });
  d.reset();
  assert.equal(d.active, false);
  assert.ok(d.start(0, 1));
  assert.equal(d.start(0, 0), false);
});
