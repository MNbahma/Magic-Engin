import type { Kind } from './enemyAI';

interface Allocation { kind: Kind; desired: number; count: number; remainder: number }

/** Produces a deterministic, interleaved composition while respecting the wave cap. */
export function createWaveComposition(wave: number, maxEnemies: number): Kind[] {
  const level = Math.max(1, Math.floor(Number.isFinite(wave) ? wave : 1));
  const limit = Math.max(1, Math.floor(Number.isFinite(maxEnemies) ? maxEnemies : 1));
  const allocation: Allocation[] = [
    { kind: 'melee', desired: 1 + level, count: 0, remainder: 0 },
    { kind: 'ranged', desired: Math.floor(level / 2), count: 0, remainder: 0 },
    { kind: 'heavy', desired: Math.floor(level / 3), count: 0, remainder: 0 },
  ];
  const total = allocation.reduce((sum, item) => sum + item.desired, 0);
  if (total <= limit) {
    for (const item of allocation) item.count = item.desired;
  } else {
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
