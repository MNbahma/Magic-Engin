import * as THREE from 'three';
import type { PhysicsSystem } from '../../infrastructure/physics/PhysicsSystem';
import { distanceSquaredPointToSegment2D } from '../../shared/math/geometry';

export interface ProjectileTarget {
  id: number;
  x: number;
  z: number;
  radius: number;
}

type Bolt = {
  mesh: THREE.Mesh;
  dir: THREE.Vector3;
  life: number;
  damage: number;
  from: unknown;
};

/** Owns enemy projectile creation, swept collision, faction-aware hit routing and cleanup. */
export class EnemyProjectileSystem {
  private readonly bolts: Bolt[] = [];
  private readonly shape = new THREE.SphereGeometry(0.22, 10, 8);
  private readonly look = new THREE.MeshBasicMaterial({ color: 0xb6ff4a });
  private disposed = false;

  constructor(private readonly physics: PhysicsSystem, private readonly group: THREE.Group) {}

  spawn(origin: THREE.Vector3, direction: THREE.Vector3, damage: number, from: unknown) {
    if (this.disposed || this.bolts.length >= 48 || !Number.isFinite(damage) || damage <= 0) return false;
    const mesh = new THREE.Mesh(this.shape, this.look);
    mesh.position.copy(origin);
    this.group.add(mesh);
    this.bolts.push({ mesh, dir: direction.clone(), life: 2, damage, from });
    return true;
  }

  update(dt: number, targets: readonly ProjectileTarget[], onHit: (targetId: number, amount: number) => void) {
    if (this.disposed || !Number.isFinite(dt) || dt <= 0) return;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i];
      const start = bolt.mesh.position.clone();
      const stepDistance = Math.min(11 * dt, Math.max(0, bolt.life * 11));
      const wall = this.physics.raycast(start, bolt.dir, stepDistance, bolt.from);
      const travelled = wall === null ? stepDistance : Math.min(stepDistance, wall);
      const end = start.clone().addScaledVector(bolt.dir, travelled);
      bolt.mesh.position.copy(end);
      bolt.life -= dt;

      let hitTarget: ProjectileTarget | null = null;
      let firstAlong = Number.POSITIVE_INFINITY;
      const segmentX = end.x - start.x;
      const segmentZ = end.z - start.z;
      const segmentLengthSquared = segmentX * segmentX + segmentZ * segmentZ;
      for (const target of targets) {
        if (![target.x, target.z, target.radius].every(Number.isFinite) || target.radius <= 0) continue;
        const distanceSquared = distanceSquaredPointToSegment2D(
          { x: target.x, z: target.z },
          { x: start.x, z: start.z },
          { x: end.x, z: end.z },
        );
        if (distanceSquared > target.radius * target.radius) continue;
        const projection = segmentLengthSquared > 1e-8
          ? Math.max(0, Math.min(1, ((target.x - start.x) * segmentX + (target.z - start.z) * segmentZ) / segmentLengthSquared))
          : 0;
        const along = projection * travelled;
        if (along < firstAlong) {
          firstAlong = along;
          hitTarget = target;
        }
      }

      if (hitTarget) onHit(hitTarget.id, bolt.damage);
      if (!hitTarget && wall === null && bolt.life > 0) continue;
      this.group.remove(bolt.mesh);
      this.bolts.splice(i, 1);
    }
  }

  clear() {
    for (const bolt of this.bolts.splice(0)) this.group.remove(bolt.mesh);
  }

  dispose() {
    if (this.disposed) return;
    this.clear();
    this.shape.dispose();
    this.look.dispose();
    this.disposed = true;
  }
}
