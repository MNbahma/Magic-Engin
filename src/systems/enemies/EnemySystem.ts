import * as THREE from 'three';
import { makeRandom } from '../../domain/magic/casting';
import { noStatus } from '../../domain/magic/interactions';
import type { PhysicsSystem } from '../../infrastructure/physics/PhysicsSystem';
import { WAVE_CONFIG } from '../../core/GameConfig';
import { statsForWave, think, type Brain, type EnemyStats, type Kind } from '../../domain/enemies/enemyAI';
import { coordinateSquad } from '../../domain/enemies/EnemySquadTactics';
import { createWaveComposition } from '../../domain/enemies/WaveDirector';
import { WaveCycle } from '../../domain/enemies/WaveCycle';
import { EnemyProjectileSystem } from './EnemyProjectileSystem';
import type { CombatTarget } from '../combat/CombatTarget';
import { areHostile } from '../../domain/combat/Factions';
import { chaosPhase, darknessAttackDamageMultiplier, darknessMovementMultiplier, wetMovementMultiplier, WIND_RULES } from '../../domain/magic/ElementalRules';
import type { Faction } from '../../domain/combat/Factions';

export type Target = CombatTarget;
type Walker = ReturnType<PhysicsSystem['createCharacter']>;
type Enemy = Target & { kind: Kind; stats: EnemyStats; brain: Brain; walker: Walker; dying: number; counted: boolean };
export interface WaveUpdate { started: number; completed: number }

export interface DefeatedEnemyRecord { id: number; kind: Kind; x: number; z: number; stats: EnemyStats }

const SHAPES = {
  melee: new THREE.ConeGeometry(0.5, 1.8, 8),
  ranged: new THREE.OctahedronGeometry(0.7),
  heavy: new THREE.BoxGeometry(1.1, 1.8, 0.9),
};

type Horizontal = { x: number; z: number };

export class EnemySystem {
  readonly group = new THREE.Group();
  private list: Enemy[] = [];
  private projectiles: EnemyProjectileSystem;
  private random = makeRandom(11);
  private cycle = new WaveCycle(WAVE_CONFIG.intermissionSeconds);
  private nextId = 1;
  totalDefeated = 0;
  onEnemyDefeated: (enemy: DefeatedEnemyRecord) => void = () => {};

  get waveNumber() { return this.cycle.wave; }
  get wavePhase() { return this.cycle.phase; }
  get intermissionRemaining() { return this.cycle.intermissionRemaining; }
  get activeCount() { return this.list.length; }

  constructor(private physics: PhysicsSystem, private targets: Target[]) {
    this.projectiles = new EnemyProjectileSystem(physics, this.group);
  }

  update(
    dt: number,
    player: THREE.Vector3,
    hurt: (amount: number) => void,
    alliedTargets: readonly Target[] = [],
    damageAlly: (targetId: number, amount: number) => void = () => {},
  ): WaveUpdate {
    let started = 0;
    let completed = 0;
    if (this.cycle.phase === 'active') {
      // Completion starts a fresh, full intermission on the following simulation tick.
      completed = this.cycle.completeWave(this.list.length);
    } else if (this.cycle.advanceIntermission(dt)) {
      const nextWave = this.cycle.wave + 1;
      if (this.spawnWave(nextWave) > 0) {
        started = this.cycle.startNextWave();
      } else {
        this.cycle.retryAfter(1);
      }
    }

    const squadOrders = coordinateSquad(this.list
      .filter((enemy) => enemy.hp > 0 && enemy.brain.state !== 'dead')
      .map((enemy) => {
        const current = enemy.walker.position();
        return {
          id: enemy.id,
          kind: enemy.kind,
          state: enemy.brain.state,
          distance: Math.hypot(player.x - current.x, player.z - current.z),
        };
      }));

    for (let i = this.list.length - 1; i >= 0; i--) {
      const enemy = this.list[i], stats = enemy.stats;
      if (enemy.hp <= 0) {
        if (enemy.brain.state !== 'dead') {
          enemy.brain.state = 'dead';
          enemy.dying = 0.5;
          const deathPosition = enemy.walker.position();
          this.onEnemyDefeated({ id: enemy.id, kind: enemy.kind, x: deathPosition.x, z: deathPosition.z, stats: enemy.stats });
          enemy.walker.remove();
          if (!enemy.counted) {
            enemy.counted = true;
            this.totalDefeated += 1;
          }
        }
        enemy.dying -= dt;
        enemy.body.scale.setScalar(stats.scale * Math.max(0.01, enemy.dying * 2));
        if (enemy.dying <= 0) this.discard(i);
        continue;
      }

      enemy.stun = Math.max(0, enemy.stun - dt);
      enemy.root = Math.max(0, enemy.root - dt);
      enemy.push = Math.max(0, enemy.push - dt);
      enemy.calm = Math.max(0, enemy.calm - dt);
      if (enemy.knockback) {
        enemy.knockback.remaining = Math.max(0, enemy.knockback.remaining - dt);
        if (enemy.knockback.remaining <= 0) delete enemy.knockback;
      }

      const position = enemy.walker.position();
      const target = this.chooseTarget(enemy, player, alliedTargets);
      const dx = target.x - position.x, dz = target.z - position.z;
      const distance = Math.hypot(dx, dz) || 1;
      const direction = new THREE.Vector3(dx / distance, 0, dz / distance);
      const origin = new THREE.Vector3(position.x, position.y + 0.2, position.z);

      let hasLineOfSight: boolean | undefined;
      if (enemy.kind === 'ranged' && (distance <= stats.range + 1 || enemy.brain.state === 'windup')) {
        const obstruction = this.physics.raycast(origin, direction, distance, enemy.walker.collider);
        hasLineOfSight = obstruction === null || obstruction >= distance - 0.8;
      }

      const action = think(enemy.brain, enemy.kind, distance, dt, stats, {
        hasLineOfSight,
        canAttack: (squadOrders.get(enemy.id)?.canAttack ?? true) && enemy.stun <= 0 && enemy.status.frozen <= 0,
        isStunned: enemy.stun > 0 || enemy.status.frozen > 0,
      });
      const chaos = chaosPhase(enemy.status.chaotic ?? 0, enemy.id);
      if (chaos === 'reverse') {
        action.move = -action.move;
        action.strafe *= 0.5;
        action.attack = false;
      } else if (chaos === 'sidestep') {
        action.move = 0;
        action.strafe = (enemy.brain.orbitDirection ?? (enemy.id % 2 ? -1 : 1)) * 1.2;
        action.attack = false;
      } else if (chaos === 'hesitate') {
        action.move *= 0.25;
        action.strafe *= 0.25;
        action.attack = false;
      }
      const canMove = enemy.status.frozen <= 0 && enemy.stun <= 0 && enemy.root <= 0;
      const wetFactor = wetMovementMultiplier(enemy.status);
      const darknessFactor = darknessMovementMultiplier(enemy.status);
      let speed = canMove ? action.move * stats.speed * wetFactor * darknessFactor : 0;
      let strafeSpeed = canMove ? action.strafe * stats.speed * 0.65 * wetFactor * darknessFactor : 0;

      if (action.attack && enemy.stun <= 0 && enemy.status.frozen <= 0) {
        const attackDamage = stats.damage * darknessAttackDamageMultiplier(enemy.status);
        if (enemy.kind === 'ranged') {
          if (hasLineOfSight !== false) {
            this.projectiles.spawn(origin, direction, attackDamage, enemy.walker.collider);
          }
        } else if (distance <= stats.range + 0.4) {
          const obstruction = this.physics.raycast(origin, direction, distance, enemy.walker.collider);
          if (obstruction === null || obstruction >= distance - 0.8) {
            if (target.id === -1) hurt(attackDamage);
            else damageAlly(target.id, attackDamage);
          }
        }
      }

      const knockback = enemy.knockback;
      if (enemy.push > 0 && !knockback && canMove) {
        speed = -WIND_RULES.pushSpeed;
        strafeSpeed = 0;
      }

      let moveX = direction.x * speed - direction.z * strafeSpeed;
      let moveZ = direction.z * speed + direction.x * strafeSpeed;
      if (knockback && canMove) {
        moveX = knockback.x * knockback.speed;
        moveZ = knockback.z * knockback.speed;
      }

      if (speed > 0 && !knockback) {
        const detour = this.findObstacleDetour(enemy, position, direction, distance);
        moveX += detour.x * stats.speed;
        moveZ += detour.z * stats.speed;
      }

      if (!knockback && Math.hypot(moveX, moveZ) > 0.05) {
        let separationX = 0;
        let separationZ = 0;
        for (const other of this.list) {
          if (other === enemy || other.hp <= 0) continue;
          const otherPosition = other.walker.position();
          const awayX = position.x - otherPosition.x;
          const awayZ = position.z - otherPosition.z;
          const separation = Math.hypot(awayX, awayZ);
          if (separation > 1e-4 && separation < 2.2) {
            const force = (2.2 - separation) / 2.2;
            separationX += (awayX / separation) * force;
            separationZ += (awayZ / separation) * force;
          }
        }
        const separationLength = Math.hypot(separationX, separationZ);
        if (separationLength > 1e-4) {
          const strength = Math.min(1.25, separationLength) * Math.min(stats.speed, 2);
          moveX += (separationX / separationLength) * strength;
          moveZ += (separationZ / separationLength) * strength;
        }
      }

      const movementLength = Math.hypot(moveX, moveZ);
      const maximumSpeed = stats.speed * 1.4;
      if (!knockback && enemy.push <= 0 && movementLength > maximumSpeed) {
        moveX = (moveX / movementLength) * maximumSpeed;
        moveZ = (moveZ / movementLength) * maximumSpeed;
      }

      enemy.walker.move({ x: moveX * dt, y: -6 * dt, z: moveZ * dt });
      enemy.x = position.x;
      enemy.z = position.z;
      enemy.body.position.set(position.x, position.y - 0.9 + 0.9 * stats.scale, position.z);
      enemy.body.rotation.y = Math.atan2(dx, dz);
      const windupScale = enemy.kind === 'heavy' ? 1.3 : 1.2;
      enemy.body.scale.setScalar(stats.scale * (enemy.brain.state === 'windup' ? windupScale : 1));
    }

    this.projectiles.update(dt, [
      { id: -1, x: player.x, z: player.z, radius: 0.72 },
      ...alliedTargets.filter((target) => target.faction === 'undead' && target.hp > 0)
        .map((target) => ({ id: target.id, x: target.x, z: target.z, radius: 0.68 })),
    ], (targetId, amount) => {
      if (targetId === -1) hurt(amount);
      else damageAlly(targetId, amount);
    });
    return { started, completed };
  }

  reset() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (this.list[i].brain.state !== 'dead') this.list[i].walker.remove();
      this.discard(i);
    }
    this.projectiles.clear();
    this.cycle.reset();
    this.nextId = 1;
    this.random = makeRandom(11);
    this.totalDefeated = 0;
  }

  dispose() {
    this.reset();
    this.projectiles.dispose();
    Object.values(SHAPES).forEach((shape) => shape.dispose());
  }

  private chooseTarget(
    enemy: Enemy,
    player: THREE.Vector3,
    allies: readonly Target[],
  ): { id: number; faction: Faction; x: number; z: number } {
    const position = enemy.walker.position();
    const playerTarget = { id: -1, faction: 'player' as const, x: player.x, z: player.z };
    let selected: { id: number; faction: Faction; x: number; z: number } = playerTarget;
    let nearest = (player.x - position.x) ** 2 + (player.z - position.z) ** 2;
    for (const ally of allies) {
      if (ally.hp <= 0 || !areHostile('enemy', ally.faction)) continue;
      const distance = (ally.x - position.x) ** 2 + (ally.z - position.z) ** 2;
      if (distance < nearest) {
        nearest = distance;
        selected = ally;
      }
    }
    return selected;
  }

  private findObstacleDetour(
    enemy: Enemy,
    position: { x: number; y: number; z: number },
    direction: Horizontal,
    distance: number,
  ): Horizontal {
    const lookAhead = 2.2;
    if (distance <= lookAhead + 0.6) return { x: 0, z: 0 };

    const origin = new THREE.Vector3(position.x, position.y + 0.2, position.z);
    const forwardHit = this.physics.raycast(origin, { x: direction.x, y: 0, z: direction.z }, lookAhead, enemy.walker.collider);
    if (forwardHit === null || forwardHit >= lookAhead * 0.85) return { x: 0, z: 0 };

    const left = { x: -direction.z, z: direction.x };
    const right = { x: direction.z, z: -direction.x };
    const leftHit = this.physics.raycast(origin, { x: left.x, y: 0, z: left.z }, lookAhead, enemy.walker.collider);
    const rightHit = this.physics.raycast(origin, { x: right.x, y: 0, z: right.z }, lookAhead, enemy.walker.collider);
    const leftClearance = leftHit === null ? lookAhead : leftHit;
    const rightClearance = rightHit === null ? lookAhead : rightHit;

    let side: -1 | 1;
    if (leftClearance > rightClearance + 0.05) side = 1;
    else if (rightClearance > leftClearance + 0.05) side = -1;
    else side = enemy.id % 2 === 0 ? 1 : -1;

    const urgency = 1 - Math.max(0, Math.min(lookAhead, forwardHit)) / lookAhead;
    const strength = 0.8 + urgency * 0.6;
    return { x: left.x * side * strength, z: left.z * side * strength };
  }

  private discard(index: number) {
    const [enemy] = this.list.splice(index, 1);
    if (!enemy) return;
    this.group.remove(enemy.body);
    enemy.body.material.dispose();
    enemy.bar.geometry.dispose();
    const material = enemy.bar.material;
    (Array.isArray(material) ? material : [material]).forEach((item) => item.dispose());
    const targetIndex = this.targets.indexOf(enemy);
    if (targetIndex >= 0) this.targets.splice(targetIndex, 1);
  }

  private spawnWave(wave: number) {
    const kinds = createWaveComposition(wave, WAVE_CONFIG.maxEnemiesPerWave);
    let spawned = 0;
    for (const kind of kinds) {
      const position = this.findSpawnPosition();
      if (!position) continue;
      this.spawn(kind, position.x, position.z, wave);
      spawned += 1;
    }
    return spawned;
  }

  private findSpawnPosition() {
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = this.random() * Math.PI * 2;
      const radius = 11.4 + this.random() * 0.8;
      const position = { x: Math.cos(angle) * radius, y: 1, z: Math.sin(angle) * radius };
      if (this.physics.isPositionClear(position, 0.85)) return position;
    }
    return null;
  }

  private spawn(kind: Kind, x: number, z: number, wave: number) {
    const stats = statsForWave(kind, wave);
    const body = new THREE.Mesh(SHAPES[kind], new THREE.MeshStandardMaterial({ color: stats.color, flatShading: true }));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xe0475b }));
    bar.position.y = 1.3;
    body.add(bar);
    body.castShadow = true;
    const enemy: Enemy = {
      id: this.nextId++, faction: 'enemy', kind, stats, x, z, hp: stats.hp, max: stats.hp, dummy: false, color: stats.color, status: noStatus(),
      resist: stats.resist, stun: 0, root: 0, push: 0, calm: 0, body, bar, dying: 0, counted: false,
      brain: { state: 'idle', timer: 0, orbitDirection: this.nextId % 2 === 0 ? -1 : 1 },
      walker: this.physics.createCharacter({ x, y: 1, z }),
    };
    this.group.add(body);
    this.list.push(enemy);
    this.targets.push(enemy);
  }
}
