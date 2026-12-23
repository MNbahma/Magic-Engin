import * as THREE from 'three';
import type { PhysicsSystem } from '../../infrastructure/physics/PhysicsSystem';
import { inside, reactSurface, type Surface } from '../../domain/magic/interactions';

type Disc = THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;
type Wall = { mesh: THREE.Mesh; remove: () => void; life: number };

/** Temporary water/ice pools and earth walls, including their Rapier colliders. */
export class Surfaces {
  readonly group = new THREE.Group();
  private pools: (Surface & { mesh: Disc })[] = [];
  private walls: Wall[] = [];
  private disc = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  private block = new THREE.BoxGeometry(3, 2, 0.6);
  private earth = new THREE.MeshStandardMaterial({ color: 0x9a6b3f, flatShading: true });
  private disposed = false;

  constructor(private physics: PhysicsSystem) { this.addPond(); }

  private addPond() { this.add(-5, -5, 2.2, Infinity); }

  private add(x: number, z: number, radius: number, life: number) {
    const mesh: Disc = new THREE.Mesh(this.disc, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.75 }));
    mesh.position.set(x, 0.02, z);
    mesh.scale.setScalar(radius);
    this.group.add(mesh);
    const pool = { x, z, radius, life, kind: 'water' as Surface['kind'], mesh };
    this.pools.push(pool);
    return pool;
  }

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
    return this.pools.some((pool) => pool.kind === 'water' && inside(pool, x, z));
  }

  wall(at: THREE.Vector3, caster: THREE.Vector3) {
    if (this.disposed) return false;
    const yaw = Math.atan2(at.x - caster.x, at.z - caster.z);
    const distance = Math.max(1.8, Math.hypot(at.x - caster.x, at.z - caster.z));
    const x = caster.x + Math.sin(yaw) * distance;
    const z = caster.z + Math.cos(yaw) * distance;
    const mesh = new THREE.Mesh(this.block, this.earth);
    mesh.position.set(x, 1, z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    this.group.add(mesh);
    const remove = this.physics.addWall({ x, y: 1, z }, { x: 1.5, y: 1, z: 0.3 }, yaw);
    this.walls.push({ mesh, life: 6, remove });
    while (this.walls.length > 8) this.removeWall(0);
    return true;
  }

  private removeWall(index: number) {
    const [wall] = this.walls.splice(index, 1);
    if (!wall) return;
    wall.remove();
    this.group.remove(wall.mesh);
  }

  update(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const pool = this.pools[i];
      pool.life -= dt;
      pool.mesh.material.color.set(pool.kind === 'water' ? 0x2f6fd6 : 0xd6f4ff);
      if (pool.life <= 0) this.removePool(i);
    }
    for (let i = this.walls.length - 1; i >= 0; i--) {
      this.walls[i].life -= dt;
      if (this.walls[i].life <= 0) this.removeWall(i);
    }
  }

  clear() {
    while (this.pools.length) this.removePool(this.pools.length - 1);
    while (this.walls.length) this.removeWall(this.walls.length - 1);
  }

  reset() {
    this.clear();
    if (!this.disposed) this.addPond();
  }

  dispose() {
    if (this.disposed) return;
    this.clear();
    this.disc.dispose();
    this.block.dispose();
    this.earth.dispose();
    this.disposed = true;
  }
}
