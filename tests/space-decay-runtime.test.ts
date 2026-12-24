import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpacePull, SPACE_RULES } from '../src/domain/magic/ElementalRules';
import { DECAY_RULES } from '../src/domain/combat/StatusEffectLedger';
import { SpellTargetEffects } from '../src/systems/magic/SpellTargetEffects';
import type { CombatTarget } from '../src/systems/combat/CombatTarget';
import type { Surfaces } from '../src/systems/magic/Surfaces';

let nextId = 60_000;
function makeTarget(x = 0, z = 0, faction: 'enemy' | 'undead' | 'neutral' = 'enemy'): CombatTarget {
  return {
    id: nextId++, faction, x, z, hp: 100, max: 100, dummy: false, color: 0xffffff,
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

test('space folds enemy movement toward the cast anchor and ignores allies', () => {
  const enemy = makeTarget(3, 4, 'enemy');
  const ally = makeTarget(3, 4, 'undead');
  const neutral = makeTarget(3, 4, 'neutral');
  const effects = new SpellTargetEffects([enemy, ally, neutral]);

  effects.applyBurst({ x: 0, z: 0 }, 6, { damage: 0, heal: 0, ids: ['space'] }, 1, 1);

  assert.ok(Math.abs((enemy.knockback?.x ?? 0) + 0.6) < 1e-8);
  assert.ok(Math.abs((enemy.knockback?.z ?? 0) + 0.8) < 1e-8);
  assert.equal(enemy.knockback?.speed, SPACE_RULES.pullSpeed);
  assert.equal(enemy.knockback?.remaining, SPACE_RULES.pullDurationSeconds);
  assert.equal(ally.knockback, undefined);
  assert.equal(neutral.knockback, undefined);
});

test('space pull rejects invalid input, zero power and an already-centred target', () => {
  assert.equal(createSpacePull({ x: 1, z: 1 }, { x: 1, z: 1 }), null);
  assert.equal(createSpacePull({ x: 1, z: 1 }, { x: 0, z: 0 }, 0), null);
  assert.equal(createSpacePull({ x: Number.NaN, z: 1 }, { x: 0, z: 0 }), null);
});

test('decay damages enemies over time, refreshes instead of stacking and expires', () => {
  const enemy = makeTarget();
  const ally = makeTarget(0, 0, 'undead');
  const effects = new SpellTargetEffects([enemy, ally]);

  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 9, heal: 0, ids: ['decay'] }, 1, 1);
  assert.equal(enemy.hp, 91);
  assert.equal(effects.getDecayRemaining(enemy.id), DECAY_RULES.durationSeconds);
  assert.equal(ally.hp, 91); // Friendly Fire keeps its existing direct-hit behaviour.
  assert.equal(effects.getDecayRemaining(ally.id), 0);

  effects.update(2, noSurfaces);
  assert.equal(enemy.hp, 87);
  assert.equal(ally.hp, 91); // Decay itself is hostile-only.
  effects.applyBurst({ x: 0, z: 0 }, 2, { damage: 9, heal: 0, ids: ['decay'] }, 1, 1);
  assert.equal(enemy.hp, 78);
  assert.equal(effects.getDecayRemaining(enemy.id), DECAY_RULES.durationSeconds);

  effects.update(DECAY_RULES.durationSeconds, noSurfaces);
  assert.equal(enemy.hp, 68);
  assert.equal(effects.getDecayRemaining(enemy.id), 0);
});
