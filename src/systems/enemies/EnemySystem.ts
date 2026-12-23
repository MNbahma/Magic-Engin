import * as THREE from 'three';
import { makeRandom } from '../../domain/magic/casting';
import { noStatus } from '../../domain/magic/interactions';
import type { PhysicsSystem } from '../../infrastructure/physics/PhysicsSystem';
import { WAVE_CONFIG } from '../../core/GameConfig';
import { statsForWave, think, type Brain, type EnemyStats, type Kind } from '../../domain/enemies/enemyAI';
import { createWaveComposition } from '../../domain/enemies/WaveDirector';
import { WaveCycle } from '../../domain/enemies/WaveCycle';
import { EnemyProjectileSystem } from './EnemyProjectileSystem';
import type { CombatTarget } from '../combat/CombatTarget';

export type Target = CombatTarget;
type Walker = ReturnType<PhysicsSystem['createCharacter']>;
type Enemy = Target & { kind: Kind; stats: EnemyStats; brain: Brain; walker: Walker; dying: number; counted: boolean };
export interface WaveUpdate { started: number; completed: number }

const SHAPES = {
  melee: new THREE.ConeGeometry(0.5, 1.8, 8),
  ranged: new THREE.OctahedronGeometry(0.7),
  heavy: new THREE.BoxGeometry(1.1, 1.8, 0.9),
};

export class EnemySystem {
  readonly group = new THREE.Group();
  private list: Enemy[] = [];
  private projectiles: EnemyProjectileSystem;
  private random = makeRandom(11);
  private cycle = new WaveCycle(WAVE_CONFIG.intermissionSeconds);
  private nextId = 1;
  totalDefeated = 0;

  get waveNumber() { return this.cycle.wave; }
  get wavePhase() { return this.cycle.phase; }
  get intermissionRemaining() { return this.cycle.intermissionRemaining; }
  get activeCount() { return this.list.length; }

  constructor(private physics: PhysicsSystem, private targets: Target[]) {
    this.projectiles = new EnemyProjectileSystem(physics, this.group);
  }

  update(dt: number, player: THREE.Vector3, hurt: (amount: number) => void): WaveUpdate {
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

    for (let i = this.list.length - 1; i >= 0; i--) {
      const enemy = this.list[i], stats = enemy.stats;
      if (enemy.hp <= 0) {
        if (enemy.brain.state !== 'dead') {
          enemy.brain.state = 'dead';
          enemy.dying = 0.5;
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
      const position = enemy.walker.position();
      const dx = player.x - position.x, dz = player.z - position.z;
      const distance = Math.hypot(dx, dz) || 1;
      let speed = 0;
      if (enemy.status.frozen <= 0 && enemy.stun <= 0) {
        const action = think(enemy.brain, enemy.kind, distance, dt, stats);
        if (enemy.root <= 0) speed = action.move * stats.speed;
        if (action.attack && enemy.kind === 'ranged') {
          const origin = new THREE.Vector3(position.x, position.y + 0.2, position.z);
          const direction = new THREE.Vector3(dx / distance, 0, dz / distance);
          const obstruction = this.physics.raycast(origin, direction, distance, enemy.walker.collider);
          const hasLineOfSight = obstruction === null || obstruction >= distance - 0.8;
          if (hasLineOfSight) {
            this.projectiles.spawn(origin, direction, stats.damage, enemy.walker.collider);
          }
        } else if (action.attack && distance <= stats.range + 0.4) {
          const origin = new THREE.Vector3(position.x, position.y + 0.2, position.z);
          const direction = new THREE.Vector3(dx / distance, 0, dz / distance);
          const obstruction = this.physics.raycast(origin, direction, distance, enemy.walker.collider);
          if (obstruction === null || obstruction >= distance - 0.8) hurt(stats.damage);
        }
      }
      if (enemy.push > 0) speed = -12;

      let moveX = (dx / distance) * speed;
      let moveZ = (dz / distance) * speed;
      if (speed > 0) {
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
      enemy.walker.move({ x: moveX * dt, y: -6 * dt, z: moveZ * dt });
      enemy.x = position.x;
      enemy.z = position.z;
      enemy.body.position.set(position.x, position.y - 0.9 + 0.9 * stats.scale, position.z);
      enemy.body.rotation.y = Math.atan2(dx, dz);
      enemy.body.scale.setScalar(stats.scale * (enemy.brain.state === 'windup' ? 1.2 : 1));
    }

    this.projectiles.update(dt, player, hurt);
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
      id: this.nextId++, kind, stats, x, z, hp: stats.hp, max: stats.hp, dummy: false, color: stats.color, status: noStatus(),
      resist: stats.resist, stun: 0, root: 0, push: 0, calm: 0, body, bar, dying: 0, counted: false,
      brain: { state: 'idle', timer: 0 }, walker: this.physics.createCharacter({ x, y: 1, z }),
    };
    this.group.add(body);
    this.list.push(enemy);
    this.targets.push(enemy);
  }
}
