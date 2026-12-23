import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressionSystem } from '../src/domain/progression/ProgressionSystem';

test('upgrade drafts contain distinct choices and selections change modifiers', () => {
  const progression = new ProgressionSystem();
  const offer = progression.offerForWave(2);
  assert.equal(offer.length, 3);
  assert.equal(new Set(offer.map((item) => item.id)).size, 3);
  assert.equal(progression.choose('vitality'), true);
  assert.equal(progression.choose('vitality'), true);
  assert.equal(progression.modifiers.maxHealthBonus, 30);
  assert.equal(progression.level('vitality'), 2);
  assert.equal(progression.choose('unknown' as never), false);
});

test('upgrade caps prevent runaway stacking and reset cleanly', () => {
  const progression = new ProgressionSystem();
  for (let i = 0; i < 10; i++) progression.choose('focused-casting');
  assert.equal(progression.level('focused-casting'), 4);
  assert.equal(progression.modifiers.spellPowerBonus, 0.48);
  assert.equal(progression.choose('focused-casting'), false);
  progression.reset();
  assert.equal(progression.modifiers.spellPowerBonus, 0);
  assert.equal(progression.level('focused-casting'), 0);
});
