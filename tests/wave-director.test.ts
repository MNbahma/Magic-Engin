import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaveComposition } from '../src/domain/enemies/WaveDirector';

test('early waves use the intended basic enemy progression', () => {
  assert.deepEqual(createWaveComposition(1, 12), ['melee','melee']);
  assert.deepEqual(createWaveComposition(2, 12), ['melee','ranged','melee','melee']);
  assert.equal(createWaveComposition(3, 12).length, 6);
  assert.ok(createWaveComposition(3, 12).includes('heavy'));
});

test('high waves respect the cap and preserve all enemy archetypes', () => {
  const wave = createWaveComposition(100, 12);
  assert.equal(wave.length, 12);
  assert.ok(wave.includes('melee'));
  assert.ok(wave.includes('ranged'));
  assert.ok(wave.includes('heavy'));
  assert.equal(createWaveComposition(100, 1).length, 1);
});

test('wave composition is deterministic and robust to invalid inputs', () => {
  assert.deepEqual(createWaveComposition(20, 12), createWaveComposition(20, 12));
  assert.equal(createWaveComposition(Number.NaN, Number.NaN).length, 1);
  assert.equal(createWaveComposition(5, 0).length, 1);
});
