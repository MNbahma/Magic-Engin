import test from 'node:test';
import assert from 'node:assert/strict';
import { BLEEDING_RULES, DECAY_RULES, StatusEffectLedger } from '../src/domain/combat/StatusEffectLedger';

test('bleeding uses three independent layers and refuses a fourth without refreshing them', () => {
  const effects = new StatusEffectLedger();
  assert.equal(effects.applyBleeding(10, 1), true);
  assert.equal(effects.applyBleeding(10, 2), true);
  assert.equal(effects.applyBleeding(10, 3), true);
  const before = effects.getBleedingLayers(10);
  assert.equal(effects.applyBleeding(10, 4), false);
  assert.equal(effects.getBleedingStacks(10), 3);
  assert.deepEqual(effects.getBleedingLayers(10), before);
  assert.equal(BLEEDING_RULES.maximumStacks, 3);
});

test('damage is frame-rate independent and each layer expires after four seconds', () => {
  const effects = new StatusEffectLedger();
  effects.applyBleeding(10);
  effects.applyBleeding(10);
  effects.applyBleeding(10);
  let total = 0;
  for (let i = 0; i < 240; i++) {
    effects.advance(1 / 60, (_id, amount) => { total += amount; });
  }
  assert.ok(Math.abs(total - 24) < 1e-8);
  assert.equal(effects.getBleedingStacks(10), 0);
});

test('consuming the oldest bleeding layer releases only its remaining scheduled damage', () => {
  const effects = new StatusEffectLedger();
  effects.applyBleeding(5);
  effects.advance(1, () => {});
  assert.equal(effects.consumeOldestBleeding(5), 6);
  assert.equal(effects.getBleedingStacks(5), 0);
});

test('invalid elapsed time cannot advance effects and removing a target is final', () => {
  const effects = new StatusEffectLedger();
  effects.applyBleeding(7);
  effects.advance(Number.NaN, () => {});
  effects.advance(-1, () => {});
  assert.equal(effects.getBleedingLayers(7)[0].remaining, 4);
  effects.removeTarget(7);
  effects.advance(1, () => assert.fail('removed effect must not tick'));
  assert.equal(effects.getBleedingStacks(7), 0);
});

test('a target that dies during a status tick loses all remaining layers immediately', () => {
  const effects = new StatusEffectLedger();
  effects.applyBleeding(8);
  effects.applyBleeding(8);
  effects.advance(0.5, () => false);
  assert.equal(effects.getBleedingStacks(8), 0);
});


test('decay refreshes one non-stacking effect and deals fixed damage over five seconds', () => {
  const effects = new StatusEffectLedger();
  let total = 0;
  assert.equal(effects.applyDecay(22), true);
  effects.advance(2, () => {}, (_id, amount) => { total += amount; });
  assert.equal(effects.getDecayRemaining(22), 3);
  assert.equal(effects.applyDecay(22), true);
  assert.equal(effects.getDecayRemaining(22), DECAY_RULES.durationSeconds);
  assert.equal(effects.targetCount, 1);

  for (let frame = 0; frame < 300; frame++) {
    effects.advance(1 / 60, () => {}, (_id, amount) => { total += amount; });
  }

  assert.ok(Math.abs(total - 14) < 1e-8);
  assert.equal(effects.getDecayRemaining(22), 0);
  assert.equal(effects.targetCount, 0);
});

test('removing a target clears both bleeding and decay effects', () => {
  const effects = new StatusEffectLedger();
  effects.applyBleeding(23);
  effects.applyDecay(23);
  effects.removeTarget(23);
  assert.equal(effects.getBleedingStacks(23), 0);
  assert.equal(effects.getDecayRemaining(23), 0);
  assert.equal(effects.targetCount, 0);
});
