import * as THREE from 'three';
import type { PhysicsSystem } from '../physics/PhysicsSystem';
import { inside, reactSurface, type Surface } from './interactions';

type Disc = THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;

/** Puddles, ice and earth walls on the ground. */
export class Surfaces {
  readonly group = new THREE.Group();
  private pools: (Surface & { mesh: Disc })[] = [];
  private walls: { mesh: THREE.Mesh; remove: () => void; life: number }[] = [];
  private disc = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  private block = new THREE.BoxGeometry(3, 2, 0.6);
  private earth = new THREE.MeshStandardMaterial({ color: 0x9a6b3f, flatShading: true });

  constructor(private physics: PhysicsSystem) {
    this.add(-5, -5, 2.2, Infinity); // a pond under the first dummy
  }

  private add(x: number, z: number, radius: number, life: number) {
    const mesh: Disc = new THREE.Mesh(this.disc, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.75 }));
    mesh.position.set(x, 0.02, z);
    mesh.scale.setScalar(radius);
    this.group.add(mesh);
    const pool = { x, z, radius, life, kind: 'water' as Surface['kind'], mesh };
    this.pools.push(pool);
    return pool;
  }

  /** Applies a spell to what it touches and returns the pools that conduct it. */
  impact(at: THREE.Vector3, radius: number, ids: readonly string[]) {
    const conducting: Surface[] = [];
    let touched = false;
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const pool = this.pools[i];
      if (Math.hypot(pool.x - at.x, pool.z - at.z) > pool.radius + radius) continue;
      touched = true;
      const result = reactSurface(pool, ids);
      if (result === 'conduct') conducting.push(pool);
      if (result === 'remove') this.removePool(i);
    }
    if (!touched && ids.includes('water')) {
      const pool = this.add(at.x, at.z, Math.max(1.2, radius * 0.8), 12);
      if (ids.includes('ice')) pool.kind = 'ice';
    }
    return conducting;
  }

  private removePool(index: number) {
    const [pool] = this.pools.splice(index, 1);
    if (!pool) return;
    this.group.remove(pool.mesh);
    pool.mesh.material.dispose();
  }

  wetAt(x: number, z: number) {
    return this.pools.some((p) => p.kind === 'water' && inside(p, x, z));
  }

  /** Raises a wall that blocks movement and projectiles for a while. */
  wall(at: THREE.Vector3, caster: THREE.Vector3) {
    const yaw = Math.atan2(at.x - caster.x, at.z - caster.z);
    const distance = Math.max(1.8, Math.hypot(at.x - caster.x, at.z - caster.z));
    const x = caster.x + Math.sin(yaw) * distance, z = caster.z + Math.cos(yaw) * distance;
    const mesh = new THREE.Mesh(this.block, this.earth);
    mesh.position.set(x, 1, z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    this.group.add(mesh);
    this.walls.push({ mesh, life: 6, remove: this.physics.addWall({ x, y: 1, z }, { x: 1.5, y: 1, z: 0.3 }, yaw) });
  }

  update(dt: number) {
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const pool = this.pools[i];
      pool.life -= dt;
      pool.mesh.material.color.set(pool.kind === 'water' ? 0x2f6fd6 : 0xd6f4ff);
      if (pool.life <= 0) this.removePool(i);
    }
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const wall = this.walls[i];
      wall.life -= dt;
      if (wall.life > 0) continue;
      wall.remove();
      this.group.remove(wall.mesh);
      this.walls.splice(i, 1);
    }
  }
}
