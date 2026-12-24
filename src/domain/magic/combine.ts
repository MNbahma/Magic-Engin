import type { ElementDef } from './elements';
import { MATRIX } from './matrix';
import { GAME_COUNTERS, PROFILES, REACTIONS, type Delivery } from './rules';

/** true = follow the Magic Engine strictly: unknown pairs cannot be cast. */
export const STRICT_UNKNOWN = false;

export interface Spell {
  name: string; delivery: Delivery; damage: number; heal: number; cost: number;
  stability: number; statuses: string[]; ids: string[]; residue: number; unknownPairs: number; castable: boolean;
}

export function pairStatus(a: string, b: string): string {
  if (a === b || a === 'shield' || b === 'shield') return 'COMPATIBLE'; // shield is a delivery, not a nature
  if (GAME_COUNTERS.some((pair) => pair.includes(a) && pair.includes(b))) return 'COUNTERACTING';
  const x = PROFILES[a].ref, y = PROFILES[b].ref;
  const known = x && y ? MATRIX[[x, y].sort().join('|')] : undefined;
  if (known) return known;
  return REACTIONS.some((r) => r.needs.includes(a) && r.needs.includes(b)) ? 'CONDITIONAL' : 'UNKNOWN';
}

/** Pure and order-independent, so the preview is instant and replayable. */
export function resolveSpell(queue: readonly ElementDef[]): Spell | null {
  if (!queue.length) return null;
  const left = [...queue].sort((a, b) => a.id.localeCompare(b.id));
  let residue = 0;
  for (let i = 0; i < left.length; i++) {
    const j = left.findIndex((e, k) => k > i && pairStatus(left[i].id, e.id) === 'COUNTERACTING');
    if (j < 0) continue;
    left.splice(j, 1);
    left.splice(i--, 1);
    residue += 2; // neutralised energy is recorded, never deleted
  }
  const ids = [...new Set(left.map((e) => e.id))];
  let unknownPairs = 0;
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => { if (pairStatus(a, b) === 'UNKNOWN') unknownPairs++; }));
  const reactions = REACTIONS.filter((r) => r.needs.every((n) => ids.includes(n)));
  const sum = (key: 'damage' | 'heal' | 'cost') => left.reduce((total, e) => total + PROFILES[e.id][key], 0);
  const spread = Math.max(0, ids.length - 1);
  const chaos = left.filter((e) => e.id === 'chaos').length;
  const order: Delivery[] = ['سپر', 'پرتابه', 'پرتو', 'افشانه', 'میدان'];
  const statuses = [...ids.map((id) => PROFILES[id].status), ...reactions.map((r) => r.status)];
  return {
    name: reactions.map((r) => r.name).join(' و ') || [...new Set(left.map((e) => e.name))].join(' + ') || 'خنثی شد',
    delivery: order.find((d) => ids.some((id) => PROFILES[id].delivery === d)) ?? 'میدان',
    damage: Math.round(sum('damage') * Math.max(1, ...reactions.map((r) => r.bonus))),
    heal: sum('heal'),
    cost: Math.round(sum('cost') * (1 + 0.1 * spread)),
    stability: Math.max(0.1, 1 - 0.05 * spread - 0.12 * unknownPairs - 0.1 * chaos - 0.02 * residue),
    statuses: [...new Set(statuses.filter((s): s is string => !!s))],
    residue,
    unknownPairs,
    ids,
    castable: left.length > 0 && !(STRICT_UNKNOWN && unknownPairs > 0),
  };
}
