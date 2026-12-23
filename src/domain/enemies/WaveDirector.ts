import type { Kind } from './enemyAI';

interface Allocation { kind: Kind; desired: number; count: number; remainder: number }

const LATE_WAVE_PROFILES: readonly (Record<Kind, number>)[] = [
  { melee: 0.5, ranged: 1 / 3, heavy: 1 / 6 },
  { melee: 5 / 12, ranged: 5 / 12, heavy: 2 / 12 },
  { melee: 5 / 12, ranged: 4 / 12, heavy: 3 / 12 },
  { melee: 0.5, ranged: 0.25, heavy: 0.25 },
];

function allocate(allocation: Allocation[], limit: number) {
  const total = allocation.reduce((sum, item) => sum + item.desired, 0);
  if (total <= limit && allocation.every((item) => Number.isInteger(item.desired))) {
    for (const item of allocation) item.count = item.desired;
    return;
  }

  let allocated = 0;
  for (const item of allocation) {
    const exact = (item.desired / total) * limit;
    item.count = Math.floor(exact);
    item.remainder = exact - item.count;
    allocated += item.count;
  }
  const priority = [...allocation].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; allocated < limit; i++, allocated++) priority[i % priority.length].count += 1;
}

function interleave(allocation: Allocation[]) {
  const result: Kind[] = [];
  while (allocation.some((item) => item.count > 0)) {
    for (const item of allocation) {
      if (item.count > 0) {
        result.push(item.kind);
        item.count -= 1;
      }
    }
  }
  return result;
}

/**
 * Produces a deterministic composition under a hard concurrency cap.
 * Waves 1–6 retain the onboarding progression; later waves rotate pressure profiles.
 */
export function createWaveComposition(wave: number, maxEnemies: number): Kind[] {
  const level = Math.max(1, Math.floor(Number.isFinite(wave) ? wave : 1));
  const limit = Math.max(1, Math.floor(Number.isFinite(maxEnemies) ? maxEnemies : 1));
  const kinds: Kind[] = ['melee', 'ranged', 'heavy'];
  const allocation = level <= 6
    ? [
      { kind: 'melee' as Kind, desired: 1 + level, count: 0, remainder: 0 },
      { kind: 'ranged' as Kind, desired: Math.floor(level / 2), count: 0, remainder: 0 },
      { kind: 'heavy' as Kind, desired: Math.floor(level / 3), count: 0, remainder: 0 },
    ]
    : kinds.map((kind) => ({
      kind,
      desired: LATE_WAVE_PROFILES[(level - 7) % LATE_WAVE_PROFILES.length][kind] * limit,
      count: 0,
      remainder: 0,
    }));

  allocate(allocation, limit);
  return interleave(allocation);
}
