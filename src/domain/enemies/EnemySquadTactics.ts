import type { Kind, State } from './enemyAI';

export interface SquadMember {
  id: number;
  kind: Kind;
  state: State;
  distance: number;
}

export interface SquadOrder {
  /** Whether this enemy may begin a new attack cycle. Existing windups/recoveries keep their reservation. */
  canAttack: boolean;
}

const ATTACK_SLOTS: Record<Kind, number> = {
  melee: 2,
  ranged: 2,
  heavy: 1,
};

function comparePriority(a: SquadMember, b: SquadMember) {
  const distanceA = Number.isFinite(a.distance) ? Math.max(0, a.distance) : Number.POSITIVE_INFINITY;
  const distanceB = Number.isFinite(b.distance) ? Math.max(0, b.distance) : Number.POSITIVE_INFINITY;
  return distanceA - distanceB || a.id - b.id;
}

/**
 * Coordinates attack opportunities across the current group.
 *
 * A windup or recovery already in progress keeps its slot until its cycle ends.
 * Remaining slots go to the closest eligible enemies, with ID as a deterministic tie-breaker.
 * This reduces synchronized damage spikes without interrupting an attack after its telegraph.
 */
export function coordinateSquad(members: readonly SquadMember[]): Map<number, SquadOrder> {
  const orders = new Map<number, SquadOrder>();
  for (const member of members) orders.set(member.id, { canAttack: false });

  for (const kind of ['melee', 'ranged', 'heavy'] as const) {
    const group = members
      .filter((member) => member.kind === kind && member.state !== 'dead')
      .sort(comparePriority);

    const committed = group.filter((member) => member.state === 'windup' || member.state === 'recover');
    for (const member of committed) orders.set(member.id, { canAttack: true });

    const freeSlots = Math.max(0, ATTACK_SLOTS[kind] - committed.length);
    const candidates = group.filter((member) => member.state !== 'windup' && member.state !== 'recover');
    for (const member of candidates.slice(0, freeSlots)) {
      orders.set(member.id, { canAttack: true });
    }
  }

  return orders;
}

/** Preferred non-attacking distance for support and reserve enemies. */
export function reserveDistance(kind: Kind) {
  if (kind === 'ranged') return 7.8;
  if (kind === 'heavy') return 4.6;
  return 3.5;
}
