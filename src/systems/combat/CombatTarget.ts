import type * as THREE from 'three';
import type { Reactor } from '../../domain/enemies/enemyAI';
import type { Status } from '../../domain/magic/interactions';

/**
 * Shared runtime contract for anything a spell can affect.
 * Owned by the combat boundary so enemy and magic systems do not import each other.
 */
export type CombatTarget = Reactor & {
  id: number;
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
