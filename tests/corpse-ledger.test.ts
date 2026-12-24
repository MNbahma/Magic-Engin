import test from 'node:test';
import assert from 'node:assert/strict';
import { CorpseLedger } from '../src/domain/enemies/CorpseLedger';
import { STATS } from '../src/domain/enemies/enemyAI';

const source = (id: number, kind: 'melee' | 'ranged' | 'heavy' = 'melee') => ({
  sourceEnemyId: id, kind, x: id, z: 0, stats: STATS[kind],
});

test('corpse reservation is exclusive and can be released after a failed summon', () => {
  const ledger = new CorpseLedger();
  const corpse = ledger.create(source(1)).corpse;
  assert.equal(ledger.reserve(corpse.id), true);
  assert.equal(ledger.reserve(corpse.id), false);
  assert.equal(ledger.findNearest(1, 0, 1), null);
  assert.equal(ledger.release(corpse.id), true);
  assert.equal(ledger.findNearest(1, 0, 1)?.id, corpse.id);
});

test('a corpse can be committed once and cannot be harvested again', () => {
  const ledger = new CorpseLedger();
  const corpse = ledger.create(source(2)).corpse;
  assert.equal(ledger.reserve(corpse.id), true);
  assert.equal(ledger.commit(corpse.id)?.sourceEnemyId, 2);
  assert.equal(ledger.commit(corpse.id), null);
  assert.equal(ledger.reserve(corpse.id), false);
  assert.equal(ledger.size, 0);
});

test('oldest corpses are evicted at capacity and corpses expire by elapsed time', () => {
  const ledger = new CorpseLedger(2, 5);
  const first = ledger.create(source(1)).corpse;
  const second = ledger.create(source(2)).corpse;
  const third = ledger.create(source(3)).corpse;
  assert.equal(ledger.size, 2);
  assert.equal(ledger.get(first.id), null);
  assert.equal(ledger.get(second.id)?.sourceEnemyId, 2);
  assert.equal(ledger.advance(4.9).length, 0);
  assert.equal(ledger.advance(0.1).length, 2);
  assert.equal(ledger.size, 0);
  assert.equal(third.id > second.id, true);
});

test('nearest selection ignores reserved corpses and invalid distances', () => {
  const ledger = new CorpseLedger();
  const near = ledger.create(source(1)).corpse;
  ledger.create(source(5));
  ledger.reserve(near.id);
  assert.equal(ledger.findNearest(1, 0, 10)?.sourceEnemyId, 5);
  assert.equal(ledger.findNearest(1, 0, Number.NaN), null);
});

test('corpse capacity is validated and reset removes all active records', () => {
  assert.throws(() => new CorpseLedger(0, 25), /maximumCorpses/);
  const ledger = new CorpseLedger();
  ledger.create(source(1));
  assert.equal(ledger.clear().length, 1);
  assert.equal(ledger.size, 0);
});
