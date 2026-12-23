import * as THREE from 'three';
import { makeRandom } from '../magic/casting';
import { noStatus, type Status } from '../magic/interactions';
import type { PhysicsSystem } from '../physics/PhysicsSystem';
import { WAVE_CONFIG } from '../core/GameConfig';
import { STATS, think, type Brain, type Kind, type Reactor } from './enemyAI';
import { distanceSquaredPointToSegment2D } from '../math/geometry';
import { createWaveComposition } from './WaveDirector';

export type Target = Reactor & {
  id: number; x: number; z: number; hp: number; max: number; dummy: boolean; color: number; status: Status;
  body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; bar: THREE.Mesh;
};
type Walker = ReturnType<PhysicsSystem['createCharacter']>;
type Enemy = Target & { kind: Kind; brain: Brain; walker: Walker; dying: number; counted: boolean };
type Bolt = { mesh: THREE.Mesh; dir: THREE.Vector3; life: number; damage: number; from: unknown };
export interface WaveUpdate { started: number; completed: number }

const SHAPES = {
  melee: new THREE.ConeGeometry(0.5, 1.8, 8),
  ranged: new THREE.OctahedronGeometry(0.7),
  heavy: new THREE.BoxGeometry(1.1, 1.8, 0.9),
};

export class EnemySystem {
  readonly group = new THREE.Group();
  private list: Enemy[] = [];
  private bolts: Bolt[] = [];
  private boltShape = new THREE.SphereGeometry(0.22, 10, 8);
  private boltLook = new THREE.MeshBasicMaterial({ color: 0xb6ff4a });
  private random = makeRandom(11);
  private wave = 0;
  private wait: number = WAVE_CONFIG.intermissionSeconds;
  private waveActive = false;
  private nextId = 1;
  totalDefeated = 0;

  get waveNumber() { return this.wave; }
  get activeCount() { return this.list.length; }

  constructor(private physics: PhysicsSystem, private targets: Target[]) {}

  update(dt: number, player: THREE.Vector3, hurt: (amount: number) => void): WaveUpdate {
    let started = 0;
    let completed = 0;
    if (this.waveActive && this.list.length === 0) {
      this.waveActive = false;
      this.wait = WAVE_CONFIG.intermissionSeconds;
      completed = this.wave;
    }
    if (!this.waveActive) {
      this.wait -= dt;
      if (this.wait <= 0) {
        const nextWave = this.wave + 1;
        this.wave = nextWave;
        if (this.spawnWave() > 0) {
          started = nextWave;
          this.waveActive = true;
          this.wait = WAVE_CONFIG.intermissionSeconds;
        } else {
          this.wave = nextWave - 1;
          this.wait = 1;
        }
      }
    }

    for (let i = this.list.length - 1; i >= 0; i--) {
      const enemy = this.list[i], stats = STATS[enemy.kind];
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
        const action = think(enemy.brain, enemy.kind, distance, dt);
        if (enemy.root <= 0) speed = action.move * stats.speed;
        if (action.attack && enemy.kind === 'ranged') {
          const origin = new THREE.Vector3(position.x, position.y + 0.2, position.z);
          const direction = new THREE.Vector3(dx / distance, 0, dz / distance);
          const obstruction = this.physics.raycast(origin, direction, distance, enemy.walker.collider);
          const hasLineOfSight = obstruction === null || obstruction >= distance - 0.8;
          if (hasLineOfSight && this.bolts.length < 48) {
            const mesh = new THREE.Mesh(this.boltShape, this.boltLook);
            mesh.position.copy(origin);
            this.group.add(mesh);
            this.bolts.push({ mesh, dir: direction, life: 2, damage: stats.damage, from: enemy.walker.collider });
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

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i];
      const start = bolt.mesh.position.clone();
      const stepDistance = Math.min(11 * dt, Math.max(0, bolt.life * 11));
      const wall = this.physics.raycast(start, bolt.dir, stepDistance, bolt.from);
      const travelled = wall === null ? stepDistance : Math.min(stepDistance, wall);
      const end = start.clone().addScaledVector(bolt.dir, travelled);
      bolt.mesh.position.copy(end);
      bolt.life -= dt;
      const hitPlayer = distanceSquaredPointToSegment2D(
        { x: player.x, z: player.z }, { x: start.x, z: start.z }, { x: end.x, z: end.z },
      ) <= 0.7 * 0.7;
      if (hitPlayer) hurt(bolt.damage);
      if (!hitPlayer && wall === null && bolt.life > 0) continue;
      this.group.remove(bolt.mesh);
      this.bolts.splice(i, 1);
    }
    return { started, completed };
  }

  reset() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (this.list[i].brain.state !== 'dead') this.list[i].walker.remove();
      this.discard(i);
    }
    for (const bolt of this.bolts.splice(0)) this.group.remove(bolt.mesh);
    this.wave = 0;
    this.wait = WAVE_CONFIG.intermissionSeconds;
    this.waveActive = false;
    this.nextId = 1;
    this.random = makeRandom(11);
    this.totalDefeated = 0;
  }

  dispose() {
    this.reset();
    this.boltShape.dispose();
    this.boltLook.dispose();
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

  private spawnWave() {
    const kinds = createWaveComposition(this.wave, WAVE_CONFIG.maxEnemiesPerWave);
    let spawned = 0;
    for (const kind of kinds) {
      const position = this.findSpawnPosition();
      if (!position) continue;
      this.spawn(kind, position.x, position.z);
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

  private spawn(kind: Kind, x: number, z: number) {
    const stats = STATS[kind];
    const body = new THREE.Mesh(SHAPES[kind], new THREE.MeshStandardMaterial({ color: stats.color, flatShading: true }));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xe0475b }));
    bar.position.y = 1.3;
    body.add(bar);
    body.castShadow = true;
    const enemy: Enemy = {
      id: this.nextId++, kind, x, z, hp: stats.hp, max: stats.hp, dummy: false, color: stats.color, status: noStatus(),
      resist: stats.resist, stun: 0, root: 0, push: 0, calm: 0, body, bar, dying: 0, counted: false,
      brain: { state: 'idle', timer: 0 }, walker: this.physics.createCharacter({ x, y: 1, z }),
    };
    this.group.add(body);
    this.list.push(enemy);
    this.targets.push(enemy);
  }
}
