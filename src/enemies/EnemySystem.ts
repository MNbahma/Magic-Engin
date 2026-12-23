import * as THREE from 'three';
import { makeRandom } from '../magic/casting';
import { noStatus, type Status } from '../magic/interactions';
import type { PhysicsSystem } from '../physics/PhysicsSystem';
import { STATS, think, type Brain, type Kind, type Reactor } from './enemyAI';
import { distanceSquaredPointToSegment2D } from '../math/geometry';

/** Anything a spell can hit: training dummies and enemies. */
export type Target = Reactor & {
  x: number; z: number; hp: number; max: number; dummy: boolean; color: number; status: Status;
  body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; bar: THREE.Mesh;
};
type Walker = ReturnType<PhysicsSystem['createCharacter']>;
type Enemy = Target & { kind: Kind; brain: Brain; walker: Walker; dying: number };
type Bolt = { mesh: THREE.Mesh; dir: THREE.Vector3; life: number; damage: number; from: unknown };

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
  private wait = 3;

  constructor(private physics: PhysicsSystem, private targets: Target[]) {}

  /** One fixed step. Returns the wave number when a new wave starts, else 0. */
  update(dt: number, player: THREE.Vector3, hurt: (amount: number) => void) {
    let started = 0;
    if (!this.list.length && (this.wait -= dt) <= 0) {
      started = ++this.wave;
      this.spawnWave();
      this.wait = 3;
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i], s = STATS[e.kind];
      if (e.hp <= 0) {
        if (e.brain.state !== 'dead') { e.brain.state = 'dead'; e.dying = 0.5; e.walker.remove(); }
        e.dying -= dt;
        e.body.scale.setScalar(s.scale * Math.max(0.01, e.dying * 2));
        if (e.dying <= 0) this.discard(i);
        continue;
      }
      e.stun -= dt; e.root -= dt; e.push -= dt; e.calm -= dt;
      const p = e.walker.position();
      const dx = player.x - p.x, dz = player.z - p.z, distance = Math.hypot(dx, dz) || 1;
      let speed = 0;
      if (e.status.frozen <= 0 && e.stun <= 0) {
        const act = think(e.brain, e.kind, distance, dt);
        if (e.root <= 0) speed = act.move * s.speed;
        if (act.attack && e.kind === 'ranged') {
          const mesh = new THREE.Mesh(this.boltShape, this.boltLook);
          mesh.position.set(p.x, p.y + 0.2, p.z);
          this.group.add(mesh);
          this.bolts.push({ mesh, dir: new THREE.Vector3(dx / distance, 0, dz / distance), life: 2, damage: s.damage, from: e.walker.collider });
        } else if (act.attack && distance <= s.range + 0.4) hurt(s.damage);
      }
      if (e.push > 0) speed = -12; // knocked back by wind
      e.walker.move({ x: (dx / distance) * speed * dt, y: -6 * dt, z: (dz / distance) * speed * dt });
      e.x = p.x; e.z = p.z;
      e.body.position.set(p.x, p.y - 0.9 + 0.9 * s.scale, p.z);
      e.body.rotation.y = Math.atan2(dx, dz);
      e.body.scale.setScalar(s.scale * (e.brain.state === 'windup' ? 1.2 : 1)); // attack warning
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      const start = b.mesh.position.clone();
      const stepDistance = Math.min(11 * dt, Math.max(0, b.life * 11));
      const wall = this.physics.raycast(start, b.dir, stepDistance, b.from);
      const travelled = wall === null ? stepDistance : Math.min(stepDistance, wall);
      const end = start.clone().addScaledVector(b.dir, travelled);
      b.mesh.position.copy(end);
      b.life -= dt;
      const hit = distanceSquaredPointToSegment2D(
        { x: player.x, z: player.z },
        { x: start.x, z: start.z },
        { x: end.x, z: end.z },
      ) <= 0.7 * 0.7;
      if (hit) hurt(b.damage);
      if (!hit && wall === null && b.life > 0) continue;
      this.group.remove(b.mesh);
      this.bolts.splice(i, 1);
    }
    return started;
  }

  reset() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (this.list[i].brain.state !== 'dead') this.list[i].walker.remove();
      this.discard(i);
    }
    for (const b of this.bolts.splice(0)) this.group.remove(b.mesh);
    this.wave = 0;
    this.wait = 3;
  }

  private discard(i: number) {
    const [e] = this.list.splice(i, 1);
    this.group.remove(e.body);
    this.targets.splice(this.targets.indexOf(e), 1);
  }

  private spawnWave() {
    const many = (kind: Kind, count: number) => Array<Kind>(count).fill(kind);
    const kinds = [...many('heavy', Math.floor(this.wave / 3)), ...many('ranged', Math.floor(this.wave / 2)), ...many('melee', 1 + this.wave)];
    for (const kind of kinds.slice(0, 12)) {
      const angle = this.random() * Math.PI * 2;
      this.spawn(kind, Math.cos(angle) * 11.5, Math.sin(angle) * 11.5);
    }
  }

  private spawn(kind: Kind, x: number, z: number) {
    const s = STATS[kind];
    const body = new THREE.Mesh(SHAPES[kind], new THREE.MeshStandardMaterial({ color: s.color, flatShading: true }));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xe0475b }));
    bar.position.y = 1.3;
    body.add(bar);
    body.castShadow = true;
    const enemy: Enemy = {
      kind, x, z, hp: s.hp, max: s.hp, dummy: false, color: s.color, status: noStatus(), resist: s.resist,
      stun: 0, root: 0, push: 0, calm: 0, body, bar, dying: 0, brain: { state: 'idle', timer: 0 },
      walker: this.physics.createCharacter({ x, y: 1, z }),
    };
    this.group.add(body);
    this.list.push(enemy);
    this.targets.push(enemy);
  }
}
