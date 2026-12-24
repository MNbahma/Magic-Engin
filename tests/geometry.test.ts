import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceSquaredPointToSegment2D } from '../src/shared/math/geometry';

test('point-to-segment distance handles hits, offsets, and zero-length segments', () => {
  assert.equal(distanceSquaredPointToSegment2D(
    { x: 5, z: 0 }, { x: 0, z: 0 }, { x: 10, z: 0 }), 0);
  assert.equal(distanceSquaredPointToSegment2D(
    { x: 5, z: 2 }, { x: 0, z: 0 }, { x: 10, z: 0 }), 4);
  assert.equal(distanceSquaredPointToSegment2D(
    { x: 2, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }), 4);
});
