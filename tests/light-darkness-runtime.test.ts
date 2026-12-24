import test from 'node:test';
import assert from 'node:assert/strict';
import { DARKNESS_RULES, LIGHT_RULES, darknessAttackDamageMultiplier, darknessMovementMultiplier } from '../src/domain/magic/ElementalRules';
import { SpellTargetEffects } from '../src/systems/magic/SpellTargetEffects';
import type { CombatTarget } from '../src/systems/combat/CombatTarget';
import type { Surfaces } from '../src/systems/magic/Surfaces';

let nextId = 50_000;
function makeTarget(faction: 'enemy' | 'undead' | 'neutral' = 'enemy'): CombatTarget {
  return {
    id: nextId++, faction, x: 0, z: 0, hp: 100, max: 100, dummy: false, color: 0xffffff,
    status: { wet: 0, burning: 0, frozen: 0, blinded: 0, illuminated: 0 },
    resist: {}, stun: 0, root: 0, push: 0, calm: 0,
    body: { material: { color: { set() {} } } },
    bar: { scale: { x: 1 } },
  } as unknown as CombatTarget;
}

const noSurfaces = {
  wetAt: () => false,
  burningAt: () => false,
  iceAt: () => false,
} as unknown as Surfaces;

test('light marks enemies and amplifies incoming damage until the mark expires', () => {
  const enemy = makeTarget();
  const effects = new SpellTargetEffects([enemy]);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: ['light'] }, 1, 1);
  assert.equal(enemy.status.illuminated, LIGHT_RULES.exposedDurationSeconds);
  assert.equal(enemy.hp, 88);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: [] }, 1, 1);
  assert.equal(enemy.hp, 76);

  effects.update(LIGHT_RULES.exposedDurationSeconds + 0.1, noSurfaces);
  assert.equal(enemy.status.illuminated, 0);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 10, heal: 0, ids: [] }, 1, 1);
  assert.equal(enemy.hp, 66);
});

test('darkness blinds only enemies and its impairment expires on simulation time', () => {
  const enemy = makeTarget('enemy');
  const ally = makeTarget('undead');
  const neutral = makeTarget('neutral');
  const effects = new SpellTargetEffects([enemy, ally, neutral]);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 9, heal: 0, ids: ['darkness'] }, 1, 1);
  assert.equal(enemy.status.blinded, DARKNESS_RULES.blindDurationSeconds);
  assert.equal(ally.status.blinded, 0);
  assert.equal(neutral.status.blinded, 0);

  effects.update(1, noSurfaces);
  assert.equal(enemy.status.blinded, 2);
  effects.update(2, noSurfaces);
  assert.equal(enemy.status.blinded, 0);
});

test('darkness reduces enemy movement and outgoing damage without imposing a hard lock', () => {
  assert.equal(darknessMovementMultiplier({ blinded: 0 }), 1);
  assert.equal(darknessMovementMultiplier({ blinded: 1 }), DARKNESS_RULES.movementMultiplier);
  assert.equal(darknessAttackDamageMultiplier({ blinded: 0 }), 1);
  assert.equal(darknessAttackDamageMultiplier({ blinded: 1 }), DARKNESS_RULES.attackDamageMultiplier);
  assert.ok(DARKNESS_RULES.movementMultiplier > 0 && DARKNESS_RULES.movementMultiplier < 1);
  assert.ok(DARKNESS_RULES.attackDamageMultiplier > 0 && DARKNESS_RULES.attackDamageMultiplier < 1);
});
