import test from 'node:test';
import assert from 'node:assert/strict';
import { WaveCycle } from '../src/domain/enemies/WaveCycle';

test('the first wave starts only after the complete opening intermission', () => {
  const cycle = new WaveCycle(2.5);

  assert.equal(cycle.wave, 0);
  assert.equal(cycle.phase, 'intermission');
  assert.equal(cycle.advanceIntermission(1), false);
  assert.equal(cycle.intermissionRemaining, 1.5);
  assert.equal(cycle.startNextWave(), 0);

  assert.equal(cycle.advanceIntermission(1.5), true);
  assert.equal(cycle.startNextWave(), 1);
  assert.equal(cycle.phase, 'active');
  assert.equal(cycle.intermissionRemaining, 0);
});

test('an active wave cannot start twice or complete while enemies remain', () => {
  const cycle = new WaveCycle(2);
  cycle.advanceIntermission(2);

  assert.equal(cycle.startNextWave(), 1);
  assert.equal(cycle.startNextWave(), 0);
  assert.equal(cycle.completeWave(1), 0);
  assert.equal(cycle.completeWave(-1), 0);
  assert.equal(cycle.phase, 'active');
});

test('a cleared wave starts a fresh full intermission without consuming its first tick', () => {
  const cycle = new WaveCycle(2.5);
  cycle.advanceIntermission(2.5);
  cycle.startNextWave();

  assert.equal(cycle.completeWave(0), 1);
  assert.equal(cycle.phase, 'intermission');
  assert.equal(cycle.intermissionRemaining, 2.5);
  assert.equal(cycle.advanceIntermission(0.5), false);
  assert.equal(cycle.intermissionRemaining, 2);
  assert.equal(cycle.advanceIntermission(1.5), false);
  assert.equal(cycle.intermissionRemaining, 0.5);
  assert.equal(cycle.advanceIntermission(0.5), true);
  assert.equal(cycle.startNextWave(), 2);
});

test('retry delay, invalid deltas and reset do not advance the wave unexpectedly', () => {
  const cycle = new WaveCycle(2);
  assert.equal(cycle.advanceIntermission(Number.NaN), false);
  assert.equal(cycle.advanceIntermission(-10), false);
  assert.equal(cycle.retryAfter(1), true);
  assert.equal(cycle.advanceIntermission(0.5), false);
  assert.equal(cycle.intermissionRemaining, 0.5);
  assert.equal(cycle.advanceIntermission(0.5), true);
  assert.equal(cycle.startNextWave(), 1);

  cycle.reset();
  assert.equal(cycle.wave, 0);
  assert.equal(cycle.phase, 'intermission');
  assert.equal(cycle.intermissionRemaining, 2);
});

test('a zero-duration intermission is immediately ready but still requires an explicit start', () => {
  const cycle = new WaveCycle(0);
  assert.equal(cycle.startNextWave(), 1);
  assert.equal(cycle.completeWave(0), 1);
  assert.equal(cycle.startNextWave(), 2);
});
