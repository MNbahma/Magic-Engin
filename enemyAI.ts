/** Enemy rules without rendering. Numbers are provisional. */
export type Kind = 'melee' | 'ranged' | 'heavy';
export type State = 'idle' | 'chase' | 'windup' | 'recover' | 'dead';
export interface Brain { state: State; timer: number }
export interface Reactor { resist: Record<string, number>; stun: number; root: number; push: number; calm: number }

export const STATS = {
  melee: { hp: 60, speed: 3.6, range: 1.5, windup: 0.4, recover: 0.8, damage: 9, scale: 1, color: 0x8e3b46,
    resist: { fire: 1.5, water: 0.5 } as Record<string, number> },
  ranged: { hp: 45, speed: 2.8, range: 10, windup: 0.7, recover: 1.4, damage: 8, scale: 1, color: 0x5f7a35,
    resist: { lightning: 1.5, darkness: 0.5 } as Record<string, number> },
  heavy: { hp: 220, speed: 1.8, range: 2.3, windup: 1, recover: 1.6, damage: 24, scale: 1.5, color: 0x55606e,
    resist: { lightning: 1.5, metal: 0.5, earth: 0.5 } as Record<string, number> },
};

/** Advances the state machine: move is 1 toward the player, -1 away. */
export function think(brain: Brain, kind: Kind, distance: number, dt: number) {
  const s = STATS[kind];
  let move = 0, attack = false;
  if (brain.state === 'idle' && distance < 40) brain.state = 'chase';
  if (brain.state === 'chase') {
    if (kind === 'ranged' && distance < 5) move = -1;
    else if (distance <= s.range) { brain.state = 'windup'; brain.timer = s.windup; }
    else move = 1;
  } else if (brain.state === 'windup' || brain.state === 'recover') {
    brain.timer -= dt;
    if (brain.timer <= 0) {
      attack = brain.state === 'windup';
      brain.state = attack ? 'recover' : 'chase';
      brain.timer = attack ? s.recover : 0;
    }
  }
  return { move, attack };
}

/** Element side effects on a body; returns the damage multiplier. */
export function strike(body: Reactor, ids: readonly string[]) {
  if (ids.includes('lightning') && body.calm <= 0) { body.stun = 0.5; body.calm = 1.5; }
  if (ids.includes('wood')) body.root = 1.5;
  if (ids.includes('wind')) body.push = 0.2;
  return ids.reduce((total, id) => total * (body.resist[id] ?? 1), 1);
}
