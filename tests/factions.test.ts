import test from 'node:test';
import assert from 'node:assert/strict';
import { areAllied, areHostile } from '../src/domain/combat/Factions';

test('enemy faction is hostile to player and undead but not to neutral targets', () => {
  assert.equal(areHostile('enemy', 'player'), true);
  assert.equal(areHostile('enemy', 'undead'), true);
  assert.equal(areHostile('enemy', 'neutral'), false);
  assert.equal(areHostile('enemy', 'enemy'), false);
});

test('player and undead are allies while undead attacks enemies', () => {
  assert.equal(areAllied('player', 'undead'), true);
  assert.equal(areHostile('undead', 'enemy'), true);
  assert.equal(areHostile('player', 'undead'), false);
  assert.equal(areHostile('neutral', 'enemy'), false);
});
