import type * as THREE from 'three';
import type { Reactor } from '../../domain/enemies/enemyAI';
import type { Status } from '../../domain/magic/interactions';
import type { Faction } from '../../domain/combat/Factions';

/**
 * Shared runtime contract for anything a spell or combat AI can affect.
 * Faction is explicit so target selection never guesses allegiance from object ownership.
 */
export type CombatTarget = Reactor & {
  id: number;
  faction: Faction;
  x: number;
  z: number;
  hp: number;
  max: number;
  dummy: boolean;
  color: number;
  status: Status;
  body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  bar: THREE.Mesh;
};
