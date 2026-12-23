import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('pure rule modules stay independent from rendering and physics frameworks', async () => {
  const pureModules = [
    'src/combat/DamageSystem.ts',
    'src/enemies/WaveDirector.ts',
    'src/enemies/enemyAI.ts',
    'src/magic/casting.ts',
    'src/magic/combine.ts',
    'src/magic/elements.ts',
    'src/magic/interactionMatrix.ts',
    'src/magic/interactions.ts',
    'src/magic/matrix.ts',
    'src/magic/rules.ts',
    'src/player/Dodge.ts',
    'src/player/movement.ts',
    'src/progression/ProgressionSystem.ts',
  ];
  for (const path of pureModules) {
    const source = await read(path);
    assert.doesNotMatch(source, /from\s+['"](?:three|@dimforge\/rapier3d-compat)(?:\/[^'"]*)?['"]/, path);
    assert.doesNotMatch(source, /from\s+['"][^'"]*(?:CastingSystem|EnemySystem|SceneManager|PhysicsSystem|Hud)\b[^'"]*['"]/, path);
  }
});

test('enemy and magic runtime systems share a combat contract instead of importing each other', async () => {
  const [casting, enemies, contract] = await Promise.all([
    read('src/magic/CastingSystem.ts'),
    read('src/enemies/EnemySystem.ts'),
    read('src/combat/CombatTarget.ts'),
  ]);
  assert.match(casting, /CombatTarget/);
  assert.match(enemies, /CombatTarget/);
  assert.doesNotMatch(casting, /EnemySystem/);
  assert.doesNotMatch(enemies, /CastingSystem/);
  assert.match(contract, /export type CombatTarget/);
});
