import test from 'node:test';
import assert from 'node:assert/strict';
import { moveDirection } from '../src/domain/player/movement';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const run = (...keys: string[]) => moveDirection(new Set(keys), Math.PI / 4);

test('idle and opposite keys do not move', () => {
  for (const d of [run(), run('KeyW', 'KeyS')]) { near(d.x, 0); near(d.z, 0); }
});
test('W moves away from the camera', () => { const d = run('KeyW'); near(d.x, -Math.SQRT1_2); near(d.z, -Math.SQRT1_2); });
test('D moves to screen right', () => { const d = run('KeyD'); near(d.x, Math.SQRT1_2); near(d.z, -Math.SQRT1_2); });
test('diagonals are not faster', () => { const d = run('KeyW', 'KeyD'); near(Math.hypot(d.x, d.z), 1); });
