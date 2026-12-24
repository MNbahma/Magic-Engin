import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveSummonStats, summonCapacity, SUMMON_CONFIG } from '../src/domain/enemies/SummonRules';
import { STATS } from '../src/domain/enemies/enemyAI';

test('summon stat profiles preserve enemy role while scaling health, damage and speed', () => {
  const melee = deriveSummonStats(STATS.melee);
  const ranged = deriveSummonStats(STATS.ranged);
  const heavy = deriveSummonStats(STATS.heavy);

  assert.equal(melee.hp, 33);
  assert.equal(melee.damage, 5);
  assert.equal(melee.speed, 3.6 * 0.85);
  assert.equal(ranged.hp, 25);
  assert.equal(ranged.damage, 4);
  assert.equal(heavy.hp, 121);
  assert.equal(heavy.damage, 13);
  assert.deepEqual(heavy.resist, {});
});

test('summon capacity and mana cost prevent heavy-only overflow', () => {
  assert.equal(summonCapacity('melee'), 1);
  assert.equal(summonCapacity('ranged'), 1);
  assert.equal(summonCapacity('heavy'), 2);
  assert.equal(SUMMON_CONFIG.manaPerCapacity * summonCapacity('heavy'), 36);
});
