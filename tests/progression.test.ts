import test from 'node:test';
import assert from 'node:assert/strict';
import { ProgressionSystem, type UpgradeId } from '../src/domain/progression/ProgressionSystem';

const ALL_UPGRADES: readonly UpgradeId[] = [
  'vitality', 'arcane-flow', 'focused-casting', 'swift-dodge', 'wind-footed',
];

test('a reward draft has three unique, eligible choices', () => {
  const progression = new ProgressionSystem(12345);
  const offer = progression.offerForWave(2);

  assert.equal(offer.length, 3);
  assert.equal(new Set(offer.map((item) => item.id)).size, 3);
  assert.ok(offer.every((item) => ALL_UPGRADES.includes(item.id)));
  assert.deepEqual(progression.offerForWave(2), offer);
});

test('reward drafts are reproducible for a seed and varied between seeds', () => {
  const first = new ProgressionSystem(12345);
  const second = new ProgressionSystem(12345);
  const other = new ProgressionSystem(54321);

  const firstDraft = first.offerForWave(2).map((item) => item.id);
  const secondDraft = second.offerForWave(2).map((item) => item.id);
  const otherDraft = other.offerForWave(2).map((item) => item.id);

  assert.deepEqual(firstDraft, secondDraft);
  assert.notDeepEqual(firstDraft, otherDraft);
});

test('consecutive drafts must introduce at least one option not in the previous draft', () => {
  const progression = new ProgressionSystem(9876);
  const first = progression.offerForWave(2).map((item) => item.id);
  assert.equal(progression.choose(first[0]), true);

  const second = progression.offerForWave(4).map((item) => item.id);
  assert.equal(second.length, 3);
  assert.ok(second.some((id) => !first.includes(id)));
});

test('only an offered option can be selected, and each draft can be claimed once', () => {
  const progression = new ProgressionSystem(2026);
  const offer = progression.offerForWave(2);
  const chosen = offer[0].id;
  const notOffered = ALL_UPGRADES.find((id) => !offer.some((choice) => choice.id === id))!;

  assert.equal(progression.choose(notOffered), false);
  assert.equal(progression.choose('toString' as UpgradeId), false);
  assert.equal(progression.choose(chosen), true);
  assert.equal(progression.choose(chosen), false);
  assert.equal(progression.choose(offer[1].id), false);
  assert.deepEqual(progression.offerForWave(2), []);
  assert.equal(progression.level(chosen), 1);
});

test('an unfinished draft cannot be silently replaced by another wave', () => {
  const progression = new ProgressionSystem(55);
  const original = progression.offerForWave(2);

  assert.deepEqual(progression.offerForWave(4), []);
  assert.deepEqual(progression.offerForWave(2), original);
  assert.equal(progression.choose(original[0].id), true);
  assert.equal(progression.offerForWave(4).length, 3);
});

test('upgrade effects apply once and respect each level cap', () => {
  const progression = new ProgressionSystem(77);
  let currentWave = 2;

  for (let count = 0; count < 100 && progression.level('focused-casting') < 4; count++) {
    const offer = progression.offerForWave(currentWave);
    assert.ok(offer.length > 0);
    const focused = offer.find((item) => item.id === 'focused-casting');
    assert.equal(progression.choose((focused ?? offer[0]).id), true);
    currentWave += 2;
  }

  assert.equal(progression.level('focused-casting'), 4, 'focused-casting should eventually be offered to its cap');

  assert.equal(progression.level('focused-casting'), 4);
  assert.equal(progression.modifiers.spellPowerBonus, 0.48);
  const next = progression.offerForWave(currentWave);
  assert.ok(next.every((item) => item.id !== 'focused-casting'));
  assert.equal(progression.choose('focused-casting'), false);
});

test('other reward effects remain distinct and bounded', () => {
  const vitality = new ProgressionSystem(1);
  const draft = vitality.offerForWave(2);
  assert.ok(draft.some((choice) => choice.id === 'vitality'));
  assert.equal(vitality.choose('vitality'), draft.some((choice) => choice.id === 'vitality'));
  if (vitality.level('vitality') === 1) {
    assert.equal(vitality.modifiers.maxHealthBonus, 15);
  }

  const dodge = new ProgressionSystem(2);
  let wave = 2;
  let applied = 0;
  for (let count = 0; count < 100 && applied < 3; count++) {
    const offer = dodge.offerForWave(wave);
    assert.ok(offer.length > 0);
    const choice = offer.find((item) => item.id === 'swift-dodge') ?? offer[0];
    assert.equal(dodge.choose(choice.id), true);
    if (choice.id === 'swift-dodge') applied += 1;
    wave += 2;
  }
  assert.equal(applied, 3, 'swift-dodge should eventually be offered to its cap');
  assert.equal(dodge.level('swift-dodge'), 3);
  assert.ok(dodge.modifiers.dodgeCooldownMultiplier >= 0.65);
});

test('arcane-flow restores current mana and increases its capacity and regeneration', () => {
  const progression = new ProgressionSystem(1);
  const offer = progression.offerForWave(2);
  assert.ok(offer.some((choice) => choice.id === 'arcane-flow'));
  assert.equal(progression.choose('arcane-flow'), true);
  assert.equal(progression.modifiers.maxManaBonus, 20);
  assert.equal(progression.modifiers.manaRegenBonus, 2);
});

test('wind-footed applies its movement modifier when selected', () => {
  const progression = new ProgressionSystem(12345);
  let wave = 2;
  let applied = false;

  for (let count = 0; count < 100 && !applied; count++) {
    const offer = progression.offerForWave(wave);
    const choice = offer.find((item) => item.id === 'wind-footed') ?? offer[0];
    assert.ok(choice);
    assert.equal(progression.choose(choice.id), true);
    applied = choice.id === 'wind-footed';
    wave += 2;
  }

  assert.equal(applied, true);
  assert.equal(progression.level('wind-footed'), 1);
  assert.equal(progression.modifiers.moveSpeedMultiplier, 1.08);
});

test('reset clears levels, pending choices, history and modifiers with a fresh seed', () => {
  const progression = new ProgressionSystem(123);
  const first = progression.offerForWave(2);
  progression.reset(456);

  assert.deepEqual(progression.selected, []);
  assert.equal(progression.modifiers.moveSpeedMultiplier, 1);
  assert.equal(progression.choose(first[0].id), false);
  assert.deepEqual(progression.offerForWave(2), new ProgressionSystem(456).offerForWave(2));
});

test('invalid wave values do not create a reward draft', () => {
  const progression = new ProgressionSystem(4);
  assert.deepEqual(progression.offerForWave(Number.NaN), []);
  assert.deepEqual(progression.offerForWave(0), []);
  assert.deepEqual(progression.offerForWave(-1), []);
  assert.deepEqual(progression.offerForWave(2.5), []);
});
