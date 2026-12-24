import test from 'node:test';
import assert from 'node:assert/strict';
import { statsForWave, STATS, type Kind } from '../src/domain/enemies/enemyAI';
import { createWaveComposition } from '../src/domain/enemies/WaveDirector';

function count(kinds: readonly Kind[], kind: Kind) {
  return kinds.filter((item) => item === kind).length;
}

test('early waves keep their onboarding composition', () => {
  const waveOne = createWaveComposition(1, 12);
  const waveSix = createWaveComposition(6, 12);

  assert.equal(waveOne.length, 2);
  assert.deepEqual([count(waveSix, 'melee'), count(waveSix, 'ranged'), count(waveSix, 'heavy')], [7, 3, 2]);
});

test('late waves rotate enemy pressure profiles instead of repeating one composition', () => {
  const expected = [
    [6, 4, 2],
    [5, 5, 2],
    [5, 4, 3],
    [6, 3, 3],
  ];

  for (let wave = 7; wave <= 10; wave++) {
    const kinds = createWaveComposition(wave, 12);
    assert.deepEqual(
      [count(kinds, 'melee'), count(kinds, 'ranged'), count(kinds, 'heavy')],
      expected[wave - 7],
    );
  }
  assert.notDeepEqual(createWaveComposition(7, 12), createWaveComposition(8, 12));
});

test('late-wave profiles always respect the concurrency cap', () => {
  for (let wave = 7; wave <= 40; wave++) {
    const kinds = createWaveComposition(wave, 12);
    assert.equal(kinds.length, 12);
    assert.ok(kinds.every((kind) => kind === 'melee' || kind === 'ranged' || kind === 'heavy'));
  }
  assert.equal(createWaveComposition(100, 1).length, 1);
});

test('fractional late-wave profiles fill small caps without exceeding them', () => {
  for (let wave = 7; wave <= 20; wave++) {
    for (let cap = 1; cap <= 12; cap++) {
      const kinds = createWaveComposition(wave, cap);
      assert.equal(kinds.length, cap, `wave ${wave} should fill cap ${cap}`);
    }
  }
});

test('enemy stats scale after the opening waves at bounded, different rates', () => {
  for (const kind of ['melee', 'ranged', 'heavy'] as const) {
    const base = STATS[kind];
    const opening = statsForWave(kind, 3);
    const mid = statsForWave(kind, 6);
    const late = statsForWave(kind, 10);
    const capped = statsForWave(kind, 100);

    assert.deepEqual(opening, base);
    assert.ok(mid.hp > base.hp);
    assert.ok(late.hp > mid.hp);
    assert.ok(mid.damage > base.damage);
    assert.ok(late.damage > mid.damage);
    assert.ok(mid.speed > base.speed);
    assert.ok(late.speed > mid.speed);
    assert.equal(capped.hp, Math.round(base.hp * 1.6));
    assert.equal(capped.damage, Math.round(base.damage * 1.3 * 10) / 10);
    assert.equal(capped.speed, base.speed * 1.1);
  }
});

test('invalid wave values fall back to baseline enemy stats', () => {
  assert.deepEqual(statsForWave('melee', Number.NaN), STATS.melee);
  assert.deepEqual(statsForWave('heavy', -5), STATS.heavy);
});
