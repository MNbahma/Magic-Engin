import * as THREE from 'three';
import type { PhysicsSystem } from '../../infrastructure/physics/PhysicsSystem';
import { FIRE_RULES, ICE_RULES, WATER_RULES, inside, reactSurface, type Surface } from '../../domain/magic/interactions';
import { EARTH_RULES, WOOD_RULES } from '../../domain/magic/ElementalRules';

type Disc = THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;
type WaterPool = Surface & { mesh: Disc; age: number; targetRadius: number };
type FirePatch = { x: number; z: number; radius: number; life: number; age: number };
type BramblePatch = { x: number; z: number; radius: number; life: number; age: number; mesh: Disc };
type Wall = { mesh: THREE.Mesh; remove: () => void; life: number };

/** Owns bounded water pools, ignition patches and temporary earth walls. */
export class Surfaces {
  readonly group = new THREE.Group();
  private pools: WaterPool[] = [];
  private firePatches: (FirePatch & { mesh: Disc })[] = [];
  private brambles: BramblePatch[] = [];
  private walls: Wall[] = [];
  private disc = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  private block = new THREE.BoxGeometry(3, 2, 0.6);
  private earth = new THREE.MeshStandardMaterial({ color: 0x9a6b3f, flatShading: true });
  private disposed = false;

  constructor(private physics: PhysicsSystem) { this.addPond(); }
  get waterPoolCount() { return this.pools.filter((pool) => pool.kind === 'water').length; }
  get icePatchCount() { return this.pools.filter((pool) => pool.kind === 'ice').length; }
  get firePatchCount() { return this.firePatches.length; }
  get bramblePatchCount() { return this.brambles.length; }
  get earthWallCount() { return this.walls.length; }

  private addPond() { this.addWater(-5, -5, 2.2, Infinity, false); }

  private addWater(
    x: number,
    z: number,
    radius: number,
    life: number,
    expand = true,
    kind: 'water' | 'ice' = 'water',
  ) {
    if (this.disposed || ![x, z, radius].every(Number.isFinite) ||
        !(Number.isFinite(life) || life === Infinity) || radius <= 0 || life <= 0) return null;
    const count = kind === 'water' ? this.waterPoolCount : this.icePatchCount;
    const maximum = kind === 'water' ? WATER_RULES.maximumPools : ICE_RULES.maximumPatches;
    if (count >= maximum) {
      const oldestFinite = this.pools.findIndex((pool) => pool.kind === kind && Number.isFinite(pool.life));
      if (oldestFinite < 0) return null;
      this.removePool(oldestFinite);
    }
    const age = expand ? 0 : WATER_RULES.poolGrowthSeconds;
    const initialRadius = expand ? radius * WATER_RULES.poolInitialRadiusRatio : radius;
    const mesh: Disc = new THREE.Mesh(this.disc, new THREE.MeshStandardMaterial({
      color: 0x2f6fd6, transparent: true, opacity: 0.62, roughness: 0.25, depthWrite: false,
    }));
    mesh.position.set(x, 0.02, z);
    mesh.scale.setScalar(initialRadius);
    this.group.add(mesh);
    const pool: WaterPool = {
      x, z, radius: initialRadius, targetRadius: radius, age, life, kind, mesh,
    };
    this.pools.push(pool);
    return pool;
  }

  /** Adds or refreshes a bounded ice patch. Nearby ice surfaces merge. */
  freeze(at: THREE.Vector3, radius: number = ICE_RULES.patchRadius, life: number = ICE_RULES.surfaceDurationSeconds) {
    if (this.disposed || ![at.x, at.z, radius, life].every(Number.isFinite) || radius <= 0 || life <= 0) return false;
    const nearby = this.pools.find((pool) => pool.kind === 'ice' &&
      Math.hypot(pool.x - at.x, pool.z - at.z) <= Math.max(pool.radius, radius) + 0.45);
    if (nearby) {
      nearby.targetRadius = Math.max(nearby.targetRadius, radius);
      nearby.radius = Math.max(nearby.radius, radius);
      nearby.life = Math.max(nearby.life, life);
      nearby.age = WATER_RULES.poolGrowthSeconds;
      nearby.mesh.scale.setScalar(nearby.radius);
      return true;
    }
    while (this.icePatchCount >= ICE_RULES.maximumPatches) {
      const oldestIce = this.pools.findIndex((pool) => pool.kind === 'ice');
      if (oldestIce < 0) break;
      this.removePool(oldestIce);
    }
    const pool = this.addWater(at.x, at.z, radius, life, false, 'ice');
    if (!pool) return false;
    pool.mesh.material.color.set(0xd6f4ff);
    pool.mesh.material.emissive.set(0x5ca7d1);
    pool.mesh.material.emissiveIntensity = 0.18;
    return true;
  }

  /** Adds or refreshes one bounded fire patch. Nearby patches merge. */
  ignite(at: THREE.Vector3, radius: number = FIRE_RULES.patchRadius, life: number = FIRE_RULES.patchDurationSeconds) {
    if (this.disposed || ![at.x, at.z, radius, life].every(Number.isFinite) || radius <= 0 || life <= 0) return false;
    const nearby = this.firePatches.find((patch) =>
      Math.hypot(patch.x - at.x, patch.z - at.z) <= Math.max(patch.radius, radius) + FIRE_RULES.patchMergePadding);
    if (nearby) {
      nearby.radius = Math.max(nearby.radius, radius);
      nearby.life = Math.max(nearby.life, life);
      nearby.mesh.scale.setScalar(nearby.radius);
      return true;
    }
    if (this.firePatches.length >= FIRE_RULES.maximumPatches) this.removeFirePatch(0);
    const mesh: Disc = new THREE.Mesh(this.disc, new THREE.MeshStandardMaterial({
      color: 0xff6a24, emissive: 0x8f2100, emissiveIntensity: 0.8,
      transparent: true, opacity: 0.34, roughness: 1, depthWrite: false,
    }));
    mesh.position.set(at.x, 0.035, at.z);
    mesh.scale.setScalar(radius);
    this.group.add(mesh);
    this.firePatches.push({ x: at.x, z: at.z, radius, life, age: 0, mesh });
    return true;
  }

  /** Adds or refreshes one bounded thorn patch. Nearby patches merge. */
  private growBramble(at: THREE.Vector3, radius: number = WOOD_RULES.brambleRadius) {
    if (this.disposed || ![at.x, at.z, radius].every(Number.isFinite) || radius <= 0) return false;
    const nearby = this.brambles.find((patch) =>
      Math.hypot(patch.x - at.x, patch.z - at.z) <= Math.max(patch.radius, radius) + WOOD_RULES.brambleMergePadding);
    if (nearby) {
      nearby.radius = Math.max(nearby.radius, radius);
      nearby.life = WOOD_RULES.brambleDurationSeconds;
      nearby.mesh.scale.setScalar(nearby.radius);
      return true;
    }
    if (this.brambles.length >= WOOD_RULES.maximumBramblePatches) this.removeBramblePatch(0);
    const mesh: Disc = new THREE.Mesh(this.disc, new THREE.MeshStandardMaterial({
      color: 0x5d963e, emissive: 0x1d3512, emissiveIntensity: 0.3,
      transparent: true, opacity: 0.42, roughness: 1, depthWrite: false,
    }));
    mesh.position.set(at.x, 0.045, at.z);
    mesh.scale.setScalar(radius);
    this.group.add(mesh);
    this.brambles.push({ x: at.x, z: at.z, radius, life: WOOD_RULES.brambleDurationSeconds, age: 0, mesh });
    return true;
  }

  /**
   * Water extinguishes overlapping flame patches. Fire melts ice and evaporates
   * temporary water pools; permanent arena water remains wet and cannot ignite.
   */
  impact(at: THREE.Vector3, radius: number, ids: readonly string[]) {
    const conducting: Surface[] = [];
    let touchedPool = false;
    const hasWater = ids.includes('water');
    const hasIce = ids.includes('ice');
    const hasFire = ids.includes('fire');
    const hasWood = ids.includes('wood');

    for (let i = this.pools.length - 1; i >= 0; i--) {
      const pool = this.pools[i];
      if (Math.hypot(pool.x - at.x, pool.z - at.z) > pool.radius + radius) continue;
      touchedPool = true;
      const result = reactSurface(pool, ids);
      if (result === 'conduct') conducting.push(pool);
      if (result === 'remove') this.removePool(i);
      else if (pool.kind === 'water' && (hasWater || ids.includes('fire'))) {
        pool.life = Math.max(pool.life, WATER_RULES.poolDurationSeconds);
      } else if (hasIce && pool.kind === 'ice') {
        pool.life = Math.max(pool.life, ICE_RULES.surfaceDurationSeconds);
      }
    }

    if (hasWater || ids.includes('ice')) {
      for (let i = this.firePatches.length - 1; i >= 0; i--) {
        const patch = this.firePatches[i];
        if (Math.hypot(patch.x - at.x, patch.z - at.z) <= patch.radius + radius) this.removeFirePatch(i);
      }
    }

    if ((hasWater || (hasIce && !hasFire)) && !touchedPool) {
      const targetRadius = Math.max(hasIce ? ICE_RULES.patchRadius : 1.2, radius * 0.8);
      if (hasIce && !hasFire) this.freeze(at, targetRadius, ICE_RULES.surfaceDurationSeconds);
      else this.addWater(at.x, at.z, targetRadius, WATER_RULES.poolDurationSeconds);
    }
    if (hasFire && !hasWater && !hasIce && !this.wetAt(at.x, at.z)) {
      this.ignite(at, Math.max(FIRE_RULES.patchRadius, radius * 0.75));
    }
    if (hasWood) this.growBramble(at, Math.max(WOOD_RULES.brambleRadius, radius * 0.75));
    this.enforcePoolLimit('water');
    this.enforcePoolLimit('ice');
    return conducting;
  }

  private removePool(index: number) {
    const [pool] = this.pools.splice(index, 1);
    if (!pool) return;
    this.group.remove(pool.mesh);
    pool.mesh.material.dispose();
  }

  private enforcePoolLimit(kind: 'water' | 'ice') {
    const maximum = kind === 'water' ? WATER_RULES.maximumPools : ICE_RULES.maximumPatches;
    const count = () => this.pools.filter((pool) => pool.kind === kind).length;
    while (count() > maximum) {
      const oldest = this.pools.findIndex((pool) => pool.kind === kind && Number.isFinite(pool.life));
      if (oldest < 0) break;
      this.removePool(oldest);
    }
  }

  private removeFirePatch(index: number) {
    const [patch] = this.firePatches.splice(index, 1);
    if (!patch) return;
    this.group.remove(patch.mesh);
    patch.mesh.material.dispose();
  }

  private removeBramblePatch(index: number) {
    const [patch] = this.brambles.splice(index, 1);
    if (!patch) return;
    this.group.remove(patch.mesh);
    patch.mesh.material.dispose();
  }

  wetAt(x: number, z: number) {
    return this.pools.some((pool) => pool.kind === 'water' && inside(pool, x, z));
  }

  iceAt(x: number, z: number) {
    return this.pools.some((pool) => pool.kind === 'ice' && inside(pool, x, z));
  }

  burningAt(x: number, z: number) {
    return this.firePatches.some((patch) => Math.hypot(patch.x - x, patch.z - z) <= patch.radius);
  }

  rootingAt(x: number, z: number) {
    return this.brambles.some((patch) => Math.hypot(patch.x - x, patch.z - z) <= patch.radius);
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
    this.walls.push({ mesh, life: EARTH_RULES.wallDurationSeconds, remove });
    while (this.walls.length > EARTH_RULES.maximumWalls) this.removeWall(0);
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
      pool.age += dt;
      const growth = Math.min(1, pool.age / WATER_RULES.poolGrowthSeconds);
      pool.radius = pool.targetRadius *
        (WATER_RULES.poolInitialRadiusRatio + (1 - WATER_RULES.poolInitialRadiusRatio) * growth);
      pool.mesh.scale.setScalar(pool.radius);
      pool.mesh.material.color.set(pool.kind === 'water' ? 0x2f6fd6 : 0xd6f4ff);
      pool.mesh.material.emissive?.set(pool.kind === 'ice' ? 0x5ca7d1 : 0x000000);
      if (pool.life <= 0) this.removePool(i);
    }
    for (let i = this.firePatches.length - 1; i >= 0; i--) {
      const patch = this.firePatches[i];
      patch.life -= dt;
      patch.age += dt;
      patch.mesh.material.opacity = Math.max(0.1, 0.34 + Math.sin(patch.age * 17) * 0.035);
      patch.mesh.scale.setScalar(patch.radius * (1 + Math.sin(patch.age * 11) * 0.025));
      if (patch.life <= 0) this.removeFirePatch(i);
    }
    for (let i = this.brambles.length - 1; i >= 0; i--) {
      const patch = this.brambles[i];
      patch.life -= dt;
      patch.age += dt;
      patch.mesh.material.opacity = Math.max(0.2, 0.42 + Math.sin(patch.age * 8) * 0.025);
      patch.mesh.scale.setScalar(patch.radius * (1 + Math.sin(patch.age * 5) * 0.02));
      if (patch.life <= 0) this.removeBramblePatch(i);
    }
    for (let i = this.walls.length - 1; i >= 0; i--) {
      this.walls[i].life -= dt;
      if (this.walls[i].life <= 0) this.removeWall(i);
    }
  }

  clear() {
    while (this.pools.length) this.removePool(this.pools.length - 1);
    while (this.firePatches.length) this.removeFirePatch(this.firePatches.length - 1);
    while (this.brambles.length) this.removeBramblePatch(this.brambles.length - 1);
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
