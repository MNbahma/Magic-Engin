export type GamePhase = 'loading' | 'playing' | 'paused' | 'reward' | 'game-over' | 'victory';

const TRANSITIONS: Record<GamePhase, readonly GamePhase[]> = {
  loading: ['playing', 'game-over'],
  playing: ['paused', 'reward', 'game-over', 'victory'],
  paused: ['playing', 'game-over'],
  reward: ['playing', 'game-over'],
  'game-over': ['loading'],
  victory: ['loading'],
};

/** Owns the legal high-level game transitions. */
export class GameState {
  private current: GamePhase = 'loading';
  get phase() { return this.current; }

  transition(next: GamePhase) {
    if (next === this.current) return false;
    if (!TRANSITIONS[this.current].includes(next)) {
      throw new Error(`Invalid game-state transition: ${this.current} -> ${next}`);
    }
    this.current = next;
    return true;
  }

  reset() {
    this.current = 'loading';
  }

  get simulates() { return this.current === 'playing'; }
  get acceptsCombatInput() { return this.current === 'playing'; }
}
