import test from 'node:test';
import assert from 'node:assert/strict';
import { backlashChance, blend, makeRandom, Vitals } from '../src/magic/casting';

test('mana is spent, then regenerates only when not channeling', () => {
  const v = new Vitals();
  assert.ok(v.spend(60));
  assert.equal(v.spend(60), false);
  v.update(1, true);
  assert.equal(v.mana, 40);
  v.update(1, false);
  assert.equal(v.mana, 58);
});
test('a shield blocks damage and health stops at 0', () => {
  const v = new Vitals();
  v.shield = 1;
  v.hurt(50);
  assert.equal(v.health, 100);
  v.update(2, false);
  v.hurt(500);
  assert.equal(v.health, 0);
});
test('backlash, seeded random and colour mixing', () => {
  assert.equal(backlashChance(0.8), 0);
  assert.ok(Math.abs(backlashChance(0.4) - 0.2) < 1e-9);
  assert.equal(makeRandom(7)(), makeRandom(7)());
  assert.equal(blend(['#000000', '#ffffff']), 0x808080);
});
