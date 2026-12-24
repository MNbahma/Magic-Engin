import test from 'node:test';
import assert from 'node:assert/strict';
import { absorbBarrierDamage, applyHitPointDelta, resolveDamage } from '../src/domain/combat/DamageSystem';

test('damage pipeline clamps invalid multipliers and mitigation', () => {
  assert.equal(resolveDamage({ amount: 20, multiplier: 2, mitigation: 0.25 }), 30);
  assert.equal(resolveDamage({ amount: 20, multiplier: -1 }), 0);
  assert.equal(resolveDamage({ amount: Number.NaN }), 0);
  assert.equal(resolveDamage({ amount: 10, mitigation: 5 }), 0);
});

test('hit points support damage, healing, defeat and bounds', () => {
  assert.deepEqual(applyHitPointDelta(100, 100, 25), { value: 75, delta: 25, defeated: false });
  assert.deepEqual(applyHitPointDelta(10, 100, 50), { value: 0, delta: 10, defeated: true });
  assert.equal(applyHitPointDelta(90, 100, -50).value, 100);
  assert.equal(applyHitPointDelta(90, 100, Number.NaN).value, 90);
});


test('barriers absorb damage first and never produce negative values', () => {
  assert.deepEqual(absorbBarrierDamage(25, 10), { barrier: 15, absorbed: 10, remainingDamage: 0 });
  assert.deepEqual(absorbBarrierDamage(25, 40), { barrier: 0, absorbed: 25, remainingDamage: 15 });
  assert.deepEqual(absorbBarrierDamage(-5, 10), { barrier: 0, absorbed: 0, remainingDamage: 10 });
  assert.deepEqual(absorbBarrierDamage(25, Number.NaN), { barrier: 25, absorbed: 0, remainingDamage: 0 });
});
