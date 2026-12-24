import type { EnemyStats, Kind } from './enemyAI';

export type CorpseState = 'available' | 'reserved';

export interface CorpseSource {
  sourceEnemyId: number;
  kind: Kind;
  x: number;
  z: number;
  stats: EnemyStats;
}

export interface CorpseRecord extends CorpseSource {
  id: number;
  remaining: number;
  state: CorpseState;
}

export interface CorpseCreateResult {
  corpse: Readonly<CorpseRecord>;
  evictedId: number | null;
}

/**
 * Pure lifecycle and reservation rules for harvestable corpses.
 * A reservation is an atomic, one-shot claim; callers must commit or release it.
 */
export class CorpseLedger {
  private readonly records = new Map<number, CorpseRecord>();
  private nextId = 1;

  constructor(
    readonly maximumCorpses = 12,
    readonly lifetimeSeconds = 25,
  ) {
    if (!Number.isInteger(maximumCorpses) || maximumCorpses < 1) {
      throw new RangeError('maximumCorpses must be a positive integer');
    }
    if (!Number.isFinite(lifetimeSeconds) || lifetimeSeconds <= 0) {
      throw new RangeError('lifetimeSeconds must be positive');
    }
  }

  create(source: CorpseSource): CorpseCreateResult {
    if (!Number.isSafeInteger(source.sourceEnemyId) ||
        !Number.isFinite(source.x) || !Number.isFinite(source.z) ||
        !['melee', 'ranged', 'heavy'].includes(source.kind) ||
        !Number.isFinite(source.stats.hp) || source.stats.hp <= 0) {
      throw new TypeError('Invalid corpse source');
    }

    let evictedId: number | null = null;
    if (this.records.size >= this.maximumCorpses) {
      const oldest = this.records.keys().next();
      if (!oldest.done) {
        evictedId = oldest.value;
        this.records.delete(evictedId);
      }
    }

    const record: CorpseRecord = {
      id: this.nextId++,
      sourceEnemyId: source.sourceEnemyId,
      kind: source.kind,
      x: source.x,
      z: source.z,
      stats: { ...source.stats, resist: { ...source.stats.resist } },
      remaining: this.lifetimeSeconds,
      state: 'available',
    };
    this.records.set(record.id, record);
    return { corpse: this.snapshot(record), evictedId };
  }

  findNearest(x: number, z: number, maximumDistance: number): Readonly<CorpseRecord> | null {
    if (![x, z, maximumDistance].every(Number.isFinite) || maximumDistance < 0) return null;
    let nearest: CorpseRecord | null = null;
    let nearestDistance = maximumDistance * maximumDistance;
    for (const record of this.records.values()) {
      if (record.state !== 'available') continue;
      const dx = record.x - x;
      const dz = record.z - z;
      const distance = dx * dx + dz * dz;
      if (distance <= nearestDistance) {
        nearest = record;
        nearestDistance = distance;
      }
    }
    return nearest ? this.snapshot(nearest) : null;
  }

  get(id: number): Readonly<CorpseRecord> | null {
    const record = this.records.get(id);
    return record ? this.snapshot(record) : null;
  }

  reserve(id: number): boolean {
    const record = this.records.get(id);
    if (!record || record.state !== 'available') return false;
    record.state = 'reserved';
    return true;
  }

  release(id: number): boolean {
    const record = this.records.get(id);
    if (!record || record.state !== 'reserved') return false;
    record.state = 'available';
    return true;
  }

  /** A reserved corpse is removed and returned; all other states are rejected. */
  commit(id: number): Readonly<CorpseRecord> | null {
    const record = this.records.get(id);
    if (!record || record.state !== 'reserved') return null;
    this.records.delete(id);
    return this.snapshot(record);
  }

  advance(dt: number): number[] {
    if (!Number.isFinite(dt) || dt <= 0) return [];
    const expired: number[] = [];
    for (const record of this.records.values()) {
      record.remaining = Math.max(0, record.remaining - dt);
      if (record.remaining <= 1e-9) expired.push(record.id);
    }
    for (const id of expired) this.records.delete(id);
    return expired;
  }

  clear(): number[] {
    const ids = [...this.records.keys()];
    this.records.clear();
    this.nextId = 1;
    return ids;
  }

  get size() { return this.records.size; }
  get availableCount() {
    let count = 0;
    for (const record of this.records.values()) if (record.state === 'available') count++;
    return count;
  }

  private snapshot(record: CorpseRecord): Readonly<CorpseRecord> {
    return {
      ...record,
      stats: { ...record.stats, resist: { ...record.stats.resist } },
    };
  }
}
