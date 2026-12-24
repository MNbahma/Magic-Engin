import type * as THREE from 'three';
import type { Reactor } from '../../domain/enemies/enemyAI';
import type { Status } from '../../domain/magic/interactions';
import type { Faction } from '../../domain/combat/Factions';
import type { KnockbackImpulse } from '../../domain/magic/ElementalRules';

/** Shared runtime contract; allegiance and external forces are explicit. */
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
  /** Optional Rapier-consumed external force from water, wind or spatial folding. */
  knockback?: KnockbackImpulse;
  /** Temporary barrier granted by Shield; it absorbs incoming damage before health. */
  barrier?: number;
  barrierTime?: number;
  body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  bar: THREE.Mesh;
};
