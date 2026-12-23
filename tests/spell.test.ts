import test from 'node:test';
import assert from 'node:assert/strict';
import { ELEMENTS } from '../src/domain/magic/elements';
import { SpellQueue } from '../src/domain/magic/SpellQueue';

const ids = (q: SpellQueue) => q.elements.map((e) => e.id);

test('every element has its own id and key', () => {
  assert.equal(new Set(ELEMENTS.map((e) => e.id)).size, 18);
  assert.equal(new Set(ELEMENTS.map((e) => e.code)).size, 18);
});
test('keeps press order, holds five, removes and clears', () => {
  const q = new SpellQueue();
  ['Digit2', 'Digit2', 'Digit1', 'Equal', 'Digit3', 'Digit4'].forEach((c) => q.press(c));
  assert.deepEqual(ids(q), ['fire', 'fire', 'blood', 'decay', 'water']);
  q.press('Backspace');
  assert.equal(q.elements.length, 4);
  q.press('KeyC');
  assert.deepEqual(ids(q), []);
});
