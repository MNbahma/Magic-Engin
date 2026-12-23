import test from 'node:test';
import assert from 'node:assert/strict';
import { ELEMENTS } from '../src/domain/magic/elements';
import { resolveSpell } from '../src/domain/magic/combine';

const cast = (...ids: string[]) => resolveSpell(ids.map((id) => ELEMENTS.find((e) => e.id === id)!))!;

test('heat and cold cancel and leave residue', () => {
  const s = cast('fire', 'ice');
  assert.equal(s.castable, false);
  assert.equal(s.residue, 2);
});
test('reactions and unknown pairs', () => {
  assert.match(cast('wind', 'fire', 'wood').name, /احتراق/);
  assert.ok(cast('water', 'lightning').damage > 19);
  assert.equal(cast('blood', 'light').unknownPairs, 1);
});
test('order does not matter', () => assert.deepEqual(cast('fire', 'healing', 'decay'), cast('decay', 'fire', 'healing')));
test('every mix of up to five elements resolves', () => {
  let count = 0;
  const walk = (picked: string[], from: number) => {
    for (let i = from; i < ELEMENTS.length; i++) {
      const next = [...picked, ELEMENTS[i].id];
      const s = cast(...next);
      assert.ok(Number.isFinite(s.damage + s.cost) && s.stability >= 0.1 && s.stability <= 1);
      count++;
      if (next.length < 5) walk(next, i);
    }
  };
  walk([], 0);
  assert.equal(count, 33648);
});
