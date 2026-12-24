import test from 'node:test';
import assert from 'node:assert/strict';
import { buildElementInteractionMatrix, getElementInteractionSnapshot } from '../src/domain/magic/interactionMatrix';
import { ELEMENTS } from '../src/domain/magic/elements';

test('interaction matrix covers all 18×18 ordered pairs', () => {
  const matrix = buildElementInteractionMatrix();
  assert.equal(matrix.length, 18);
  assert.ok(matrix.every((row) => row.length === 18));
  assert.equal(matrix.flat().length, 324);
  assert.equal(getElementInteractionSnapshot().elements.length, ELEMENTS.length);
});

test('pair compatibility and resulting statuses are symmetric', () => {
  const matrix = buildElementInteractionMatrix();
  for (let i = 0; i < ELEMENTS.length; i++) {
    for (let j = 0; j < ELEMENTS.length; j++) {
      const forward = matrix[i][j];
      const reverse = matrix[j][i];
      assert.equal(forward.compatibility, reverse.compatibility, `${forward.first} / ${forward.second}`);
      assert.deepEqual(forward.resultingStatus, reverse.resultingStatus,
        `${forward.first} / ${forward.second} status`);
      assert.equal(forward.statusMultiplier, reverse.statusMultiplier,
        `${forward.first} / ${forward.second} multiplier`);
    }
  }
});

test('matrix entries expose both water and ice surface reactions', () => {
  const matrix = buildElementInteractionMatrix().flat();
  assert.ok(matrix.every((entry) =>
    ['water', 'ice'].includes(entry.waterSurface.finalKind) &&
    ['water', 'ice'].includes(entry.iceSurface.finalKind)));
  assert.ok(matrix.some((entry) => entry.waterSurface.reaction === 'conduct'));
  assert.ok(matrix.some((entry) => entry.iceSurface.finalKind === 'water'));
});
