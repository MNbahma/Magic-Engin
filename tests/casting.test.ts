import test from 'node:test';
import assert from 'node:assert/strict';
import { backlashChance, blend, makeRandom, Vitals } from '../src/domain/magic/casting';

test('mana is spent, then regenerates only when not channeling', () => {
  const v = new Vitals();
  assert.ok(v.spend(60));
  assert.equal(v.spend(60), false);
  v.update(1, true);
  assert.equal(v.mana, 40);
  v.update(1, false);
  assert.equal(v.mana, 58);
});
test('a temporary shield absorbs a bounded amount before health takes damage', () => {
  const v = new Vitals();
  v.grantShield(25, 1);
  v.hurt(40);
  assert.equal(v.barrier, 0);
  assert.equal(v.health, 85);
  v.hurt(10);
  assert.equal(v.health, 75);

  v.grantShield(30, 1);
  v.update(1.1, false);
  assert.equal(v.barrier, 0);
  v.hurt(10);
  assert.equal(v.health, 65);
  v.hurt(500);
  assert.equal(v.health, 0);
});
test('backlash, seeded random and colour mixing', () => {
  assert.equal(backlashChance(0.8), 0);
  assert.ok(Math.abs(backlashChance(0.4) - 0.2) < 1e-9);
  assert.equal(makeRandom(7)(), makeRandom(7)());
  assert.equal(blend(['#000000', '#ffffff']), 0x808080);
});

test('resource APIs ignore invalid and negative amounts', () => {
  const v = new Vitals();
  assert.equal(v.spend(-5), false);
  assert.equal(v.spend(Number.NaN), false);
  assert.equal(v.mana, 100);
  v.hurt(-20);
  v.heal(-20);
  v.update(Number.POSITIVE_INFINITY, false);
  assert.equal(v.health, 100);
  assert.equal(v.mana, 100);
});

test('vitality and mana capacity upgrades preserve current resources', () => {
  const v = new Vitals();
  v.increaseMaxHealth(15);
  v.increaseMaxMana(20);
  assert.equal(v.maxHealth, 115);
  assert.equal(v.health, 115);
  assert.equal(v.maxMana, 120);
  assert.equal(v.mana, 120);
  v.hurt(20);
  assert.equal(v.health, 95);
});
