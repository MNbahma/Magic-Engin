import test from 'node:test';
import assert from 'node:assert/strict';
import { affect, noStatus, reactSurface, type Surface } from '../src/domain/magic/interactions';

test('water, fire, ice and lightning change a target', () => {
  const s = noStatus();
  affect(s, ['fire']);
  affect(s, ['water']);
  assert.equal(s.burning, 0);
  assert.equal(affect(s, ['lightning']), 2);
  affect(s, ['ice']);
  assert.ok(s.frozen > 0);
  affect(s, ['fire']);
  assert.equal(s.frozen, 0);
  assert.ok(s.wet > 0);
});
test('ground water freezes, melts and conducts', () => {
  const pool: Surface = { x: 0, z: 0, radius: 2, kind: 'water', life: Infinity };
  reactSurface(pool, ['ice']);
  assert.equal(pool.kind, 'ice');
  reactSurface(pool, ['fire']);
  assert.equal(pool.kind, 'water');
  assert.equal(reactSurface(pool, ['lightning']), 'conduct');
  assert.equal(reactSurface(pool, ['fire']), null);
});

test('compound status priority is deterministic', () => {
  const waterFire = noStatus();
  affect(waterFire, ['water', 'fire']);
  assert.equal(waterFire.burning, 0);
  assert.equal(waterFire.wet, 4);

  const fireIce = noStatus();
  affect(fireIce, ['fire', 'ice']);
  assert.equal(fireIce.burning, 0);
  assert.equal(fireIce.frozen, 0);

  const wetFireIce = noStatus();
  wetFireIce.wet = 2;
  affect(wetFireIce, ['fire', 'ice']);
  assert.equal(wetFireIce.burning, 0);
  assert.equal(wetFireIce.wet, 0);
});
