import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('pure rule modules stay independent from rendering and physics frameworks', async () => {
  const pureModules = [
    'src/domain/combat/DamageSystem.ts',
    'src/domain/combat/Factions.ts',
    'src/domain/combat/StatusEffectLedger.ts',
    'src/domain/enemies/CorpseLedger.ts',
    'src/domain/enemies/SummonRules.ts',
    'src/domain/enemies/WaveDirector.ts',
    'src/domain/enemies/enemyAI.ts',
    'src/domain/magic/casting.ts',
    'src/domain/magic/combine.ts',
    'src/domain/magic/elements.ts',
    'src/domain/magic/interactionMatrix.ts',
    'src/domain/magic/interactions.ts',
    'src/domain/magic/matrix.ts',
    'src/domain/magic/rules.ts',
    'src/domain/player/Dodge.ts',
    'src/domain/player/movement.ts',
    'src/domain/progression/ProgressionSystem.ts',
  ];
  for (const path of pureModules) {
    const source = await read(path);
    assert.doesNotMatch(source, /from\s+['"](?:three|@dimforge\/rapier3d-compat)(?:\/[^'"]*)?['"]/, path);
    assert.doesNotMatch(source, /from\s+['"][^'"]*(?:CastingSystem|EnemySystem|SceneManager|PhysicsSystem|Hud)\b[^'"]*['"]/, path);
  }
});

test('enemy and magic runtime systems share a combat contract instead of importing each other', async () => {
  const [casting, enemies, contract] = await Promise.all([
    read('src/systems/magic/CastingSystem.ts'),
    read('src/systems/enemies/EnemySystem.ts'),
    read('src/systems/combat/CombatTarget.ts'),
  ]);
  assert.match(casting, /CombatTarget/);
  assert.match(enemies, /CombatTarget/);
  assert.doesNotMatch(casting, /EnemySystem/);
  assert.doesNotMatch(enemies, /CastingSystem/);
  assert.match(contract, /export type CombatTarget/);
});

test('presentation and infrastructure do not depend on application or runtime-system implementations', async () => {
  const presentationModules = [
    'src/presentation/actors/WizardModel.ts',
    'src/presentation/camera/CameraController.ts',
    'src/presentation/effects/ElementOrbs.ts',
    'src/presentation/scene/SceneManager.ts',
    'src/presentation/ui/Hud.ts',
  ];
  const infrastructureModules = [
    'src/infrastructure/browser/InputManager.ts',
    'src/infrastructure/diagnostics/PerformanceMonitor.ts',
    'src/infrastructure/persistence/SaveSystem.ts',
    'src/infrastructure/persistence/SettingsStore.ts',
    'src/infrastructure/physics/PhysicsSystem.ts',
  ];
  for (const path of [...presentationModules, ...infrastructureModules]) {
    const source = await read(path);
    assert.doesNotMatch(source, /from\s+['"][^'"]*(?:application|systems)\//, path);
  }
});
