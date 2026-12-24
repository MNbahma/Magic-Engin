import type { GamePhase } from '../core/GameState';

export interface GameEvents {
  stateChanged: { previous: GamePhase; current: GamePhase };
  waveStarted: { wave: number; enemies: number };
  waveCompleted: { wave: number };
  playerDamaged: { amount: number; health: number };
  playerDefeated: { wave: number };
  enemyDamaged: { amount: number; health: number; targetId: number };
  enemyDefeated: { targetId: number };
  spellCast: { name: string; elements: readonly string[] };
  rewardOffered: { wave: number; choices: readonly string[] };
  rewardChosen: { id: string };
}
