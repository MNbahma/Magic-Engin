import * as THREE from 'three';
import { absorbBarrierDamage, applyHitPointDelta, resolveDamage } from '../../domain/combat/DamageSystem';
import type { CombatTarget } from '../combat/CombatTarget';
import { CorpseLedger } from '../../domain/enemies/CorpseLedger';
import { think, type Brain, type EnemyStats, type Kind } from '../../domain/enemies/enemyAI';
import { deriveSummonStats, summonCapacity, SUMMON_CONFIG } from '../../domain/enemies/SummonRules';
import { noStatus } from '../../domain/magic/interactions';
import type { PhysicsSystem } from '../../infrastructure/physics/PhysicsSystem';
import type { Vitals } from '../../domain/magic/casting';

type Walker = ReturnType<PhysicsSystem['createCharacter']>;
type Point = { x: number; z: number };

type Summon = CombatTarget & {
  kind: Kind;
  stats: EnemyStats;
  brain: Brain;
  walker: Walker;
  remaining: number;
};

type Command =
  | { type: 'follow' }
  | { type: 'hunt'; targetId: number }
  | { type: 'guard' }
  | { type: 'hold'; x: number; z: number }
  | { type: 'march'; x: number; z: number; remaining: number };

export interface DefeatedEnemyInfo {
  id: number;
  kind: Kind;
  x: number;
  z: number;
  stats: EnemyStats;
}

/** Runtime orchestration for corpses, summon capacity, undead AI and tactical commands. */
export class NecromancySystem {
  readonly group = new THREE.Group();
  readonly corpses = new CorpseLedger(SUMMON_CONFIG.maximumCorpses, SUMMON_CONFIG.corpseLifetimeSeconds);
  onEnemyDamage: (target: CombatTarget, amount: number, defeated: boolean) => void = () => {};

  private readonly summons: Summon[] = [];
  private readonly corpseVisuals = new Map<number, THREE.Mesh>();
  private readonly shapes: Record<Kind, THREE.BufferGeometry> = {
    melee: new THREE.ConeGeometry(0.42, 1.45, 7),
    ranged: new THREE.OctahedronGeometry(0.58),
    heavy: new THREE.BoxGeometry(0.9, 1.4, 0.8),
  };
  private readonly corpseGeometry = new THREE.BoxGeometry(0.82, 0.12, 0.46);
  private readonly corpseMaterial = new THREE.MeshStandardMaterial({
    color: 0x365a53, roughness: 1, transparent: true, opacity: 0.72,
  });
  private command: Command = { type: 'follow' };
  private nextSummonId = 1_000_000;
  private deathMarchCooldown = 0;
  private disposed = false;

  constructor(
    private readonly physics: PhysicsSystem,
    private readonly targets: CombatTarget[],
  ) {}

  get allies(): readonly CombatTarget[] { return this.summons; }
  get activeCount() { return this.summons.length; }
  get activeCapacity() {
    return this.summons.reduce((total, summon) => total + summonCapacity(summon.kind), 0);
  }
  get availableCapacity() { return Math.max(0, SUMMON_CONFIG.maximumCommandCapacity - this.activeCapacity); }

  registerCorpse(enemy: DefeatedEnemyInfo) {
    if (this.disposed) return;
    const result = this.corpses.create({
      sourceEnemyId: enemy.id, kind: enemy.kind, x: enemy.x, z: enemy.z, stats: enemy.stats,
    });
    if (result.evictedId !== null) this.removeCorpseVisual(result.evictedId);
    const mesh = new THREE.Mesh(this.corpseGeometry, this.corpseMaterial);
    mesh.position.set(enemy.x, 0.11, enemy.z);
    mesh.rotation.y = (enemy.id % 2) * Math.PI * 0.5;
    mesh.userData.corpseId = result.corpse.id;
    this.group.add(mesh);
    this.corpseVisuals.set(result.corpse.id, mesh);
  }

  /** Raises the available corpse closest to the aiming point, within the defined player range. */
  raiseNearest(player: Point, aim: Point, vitals: Vitals): boolean {
    if (this.disposed || ![player.x, player.z, aim.x, aim.z].every(Number.isFinite)) return false;
    const corpse = this.corpses.findNearest(aim.x, aim.z, SUMMON_CONFIG.aimSelectionRadius);
    if (!corpse || Math.hypot(corpse.x - player.x, corpse.z - player.z) > SUMMON_CONFIG.raiseRange) return false;

    const capacity = summonCapacity(corpse.kind);
    if (this.activeCapacity + capacity > SUMMON_CONFIG.maximumCommandCapacity) return false;
    const cost = SUMMON_CONFIG.manaPerCapacity * capacity;
    if (!this.corpses.reserve(corpse.id)) return false;
    if (!vitals.spend(cost)) {
      this.corpses.release(corpse.id);
      return false;
    }

    let summon: Summon;
    try {
      summon = this.createSummon(corpse.kind, corpse.x, corpse.z, corpse.stats);
    } catch {
      vitals.mana = Math.min(vitals.maxMana, vitals.mana + cost);
      this.corpses.release(corpse.id);
      return false;
    }

    if (!this.corpses.commit(corpse.id)) {
      this.destroySummon(summon);
      vitals.mana = Math.min(vitals.maxMana, vitals.mana + cost);
      this.corpses.release(corpse.id);
      return false;
    }
    this.removeCorpseVisual(corpse.id);
    this.summons.push(summon);
    this.targets.push(summon);
    return true;
  }

  findEnemyNear(point: Point, radius = 5): CombatTarget | null {
    if (![point.x, point.z, radius].every(Number.isFinite) || radius < 0) return null;
    let selected: CombatTarget | null = null;
    let best = radius * radius;
    for (const target of this.targets) {
      if (target.faction !== 'enemy' || target.hp <= 0) continue;
      const dx = target.x - point.x;
      const dz = target.z - point.z;
      const distance = dx * dx + dz * dz;
      if (distance <= best) {
        best = distance;
        selected = target;
      }
    }
    return selected;
  }

  commandHunt(targetId: number): boolean {
    const target = this.targets.find((item) =>
      item.id === targetId && item.faction === 'enemy' && item.hp > 0);
    if (!target) return false;
    this.command = { type: 'hunt', targetId };
    return true;
  }

  commandGuard() { this.command = { type: 'guard' }; }

  commandHold(point: Point) {
    if (![point.x, point.z].every(Number.isFinite)) return false;
    this.command = { type: 'hold', x: point.x, z: point.z };
    return true;
  }

  commandDeathMarch(point: Point) {
    if (this.disposed || this.deathMarchCooldown > 0 ||
        ![point.x, point.z].every(Number.isFinite)) return false;
    this.command = {
      type: 'march', x: point.x, z: point.z,
      remaining: SUMMON_CONFIG.deathMarchDurationSeconds,
    };
    this.deathMarchCooldown = SUMMON_CONFIG.deathMarchCooldownSeconds;
    return true;
  }

  damageSummon(targetId: number, amount: number): boolean {
    const summon = this.summons.find((item) => item.id === targetId);
    if (!summon || summon.hp <= 0) return false;
    const incoming = resolveDamage({ amount });
    const protectedHit = (summon.barrierTime ?? 0) > 0
      ? absorbBarrierDamage(summon.barrier ?? 0, incoming)
      : absorbBarrierDamage(0, incoming);
    summon.barrier = protectedHit.barrier;
    const result = applyHitPointDelta(summon.hp, summon.max, protectedHit.remainingDamage);
    summon.hp = result.value;
    summon.bar.scale.x = Math.max(0.02, summon.hp / summon.max);
    return protectedHit.absorbed > 0 || result.delta > 0;
  }

  update(dt: number, player: Point) {
    if (this.disposed || !Number.isFinite(dt) || dt <= 0) return;
    this.deathMarchCooldown = Math.max(0, this.deathMarchCooldown - dt);
    if (this.command.type === 'march') {
      this.command.remaining -= dt;
      if (this.command.remaining <= 0) this.command = { type: 'follow' };
    }
    for (const id of this.corpses.advance(dt)) this.removeCorpseVisual(id);

    for (let i = this.summons.length - 1; i >= 0; i--) {
      const summon = this.summons[i];
      summon.remaining -= dt;
      if (summon.hp <= 0 || summon.remaining <= 0) {
        this.removeSummon(i);
        continue;
      }
      summon.stun = Math.max(0, summon.stun - dt);
      summon.root = Math.max(0, summon.root - dt);
      summon.push = Math.max(0, summon.push - dt);
      summon.calm = Math.max(0, summon.calm - dt);

      const position = summon.walker.position();
      const target = this.chooseTarget(summon, player);
      const destination = this.destination(player);
      let moveX = 0;
      let moveZ = 0;
      let facingX = destination.x - position.x;
      let facingZ = destination.z - position.z;
      const controlLocked = summon.status.frozen > 0 || summon.stun > 0;
      const canMove = !controlLocked && summon.root <= 0;

      if (target) {
        const dx = target.x - position.x;
        const dz = target.z - position.z;
        const distance = Math.hypot(dx, dz) || 1;
        const direction = { x: dx / distance, y: 0, z: dz / distance };
        facingX = dx;
        facingZ = dz;
        const origin = new THREE.Vector3(position.x, position.y + 0.2, position.z);
        const obstruction = this.physics.raycast(origin, direction, distance, summon.walker.collider);
        const hasLineOfSight = obstruction === null || obstruction >= distance - 0.8;
        const action = think(summon.brain, summon.kind, distance, dt, summon.stats, {
          hasLineOfSight,
          canAttack: !controlLocked,
          isStunned: controlLocked,
        });
        const marchBoost = this.command.type === 'march' ? 1.3 : 1;
        const speed = canMove ? action.move * summon.stats.speed * marchBoost : 0;
        const strafe = canMove ? action.strafe * summon.stats.speed * 0.55 * marchBoost : 0;
        moveX = direction.x * speed - direction.z * strafe;
        moveZ = direction.z * speed + direction.x * strafe;

        if (action.attack && !controlLocked && hasLineOfSight && distance <= summon.stats.range + 0.45 && target.hp > 0) {
          this.damageEnemy(target, summon.stats.damage);
        }
      } else {
        summon.brain.state = 'idle';
        summon.brain.timer = 0;
        const dx = destination.x - position.x;
        const dz = destination.z - position.z;
        const distance = Math.hypot(dx, dz);
        const stopDistance = this.command.type === 'hold' ? 0.55
          : this.command.type === 'guard' ? 2.2 : 2.8;
        if (canMove && distance > stopDistance) {
          const speed = summon.stats.speed * (this.command.type === 'march' ? 1.3 : 1);
          moveX = (dx / distance) * speed;
          moveZ = (dz / distance) * speed;
        }
      }

      if (summon.push > 0 && target && canMove) {
        const length = Math.hypot(facingX, facingZ) || 1;
        moveX = -(facingX / length) * 12;
        moveZ = -(facingZ / length) * 12;
      }
      let movementLength = Math.hypot(moveX, moveZ);
      if (movementLength > summon.stats.speed * 1.45) {
        moveX = moveX / movementLength * summon.stats.speed * 1.45;
        moveZ = moveZ / movementLength * summon.stats.speed * 1.45;
      }

      if (movementLength > 0.05) {
        const length = Math.hypot(moveX, moveZ) || 1;
        const direction = { x: moveX / length, y: 0, z: moveZ / length };
        const origin = new THREE.Vector3(position.x, position.y + 0.2, position.z);
        const obstacle = this.physics.raycast(origin, direction, 1.1, summon.walker.collider);
        if (obstacle !== null && obstacle < 0.85) {
          const side = summon.id % 2 === 0 ? 1 : -1;
          moveX = -direction.z * summon.stats.speed * 0.7 * side;
          moveZ = direction.x * summon.stats.speed * 0.7 * side;
          movementLength = Math.hypot(moveX, moveZ);
        }
      }

      summon.walker.move({ x: moveX * dt, y: -6 * dt, z: moveZ * dt });
      const current = summon.walker.position();
      summon.x = current.x;
      summon.z = current.z;
      summon.body.position.set(current.x, current.y - 0.9 + 0.9 * summon.stats.scale, current.z);
      if (Math.abs(facingX) + Math.abs(facingZ) > 0.01) {
        summon.body.rotation.y = Math.atan2(facingX, facingZ);
      }
      summon.body.scale.setScalar(summon.stats.scale * (summon.brain.state === 'windup' ? 1.08 : 1));
      summon.bar.scale.x = Math.max(0.02, summon.hp / summon.max);
    }
  }

  reset() {
    for (let i = this.summons.length - 1; i >= 0; i--) this.removeSummon(i);
    for (const id of this.corpses.clear()) this.removeCorpseVisual(id);
    this.command = { type: 'follow' };
    this.deathMarchCooldown = 0;
    this.nextSummonId = 1_000_000;
  }

  dispose() {
    if (this.disposed) return;
    this.reset();
    for (const shape of Object.values(this.shapes)) shape.dispose();
    this.corpseGeometry.dispose();
    this.corpseMaterial.dispose();
    this.disposed = true;
  }

  private createSummon(kind: Kind, x: number, z: number, sourceStats: EnemyStats): Summon {
    const stats = deriveSummonStats(sourceStats);
    const body = new THREE.Mesh(
      this.shapes[kind],
      new THREE.MeshStandardMaterial({ color: stats.color, flatShading: true, roughness: 0.95 }),
    );
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.1, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x65d6ac }),
    );
    bar.position.y = 1.2;
    body.add(bar);
    body.castShadow = true;
    const walker = this.physics.createCharacter({ x, y: 1, z });
    return {
      id: this.nextSummonId++,
      faction: 'undead',
      kind,
      stats,
      brain: { state: 'idle', timer: 0, orbitDirection: this.nextSummonId % 2 === 0 ? -1 : 1 },
      walker,
      remaining: SUMMON_CONFIG.summonLifetimeSeconds,
      x, z, hp: stats.hp, max: stats.hp, dummy: false, color: stats.color,
      status: noStatus(), resist: stats.resist, stun: 0, root: 0, push: 0, calm: 0, body, bar,
    };
  }

  private chooseTarget(summon: Summon, player: Point): CombatTarget | null {
    const enemies = this.targets.filter((target) => target.faction === 'enemy' && target.hp > 0);
    if (this.command.type === 'hunt') {
      const targetId = this.command.targetId;
      const hunted = enemies.find((target) => target.id === targetId);
      if (hunted) return hunted;
      this.command = { type: 'follow' };
    }

    let centre: Point = { x: summon.x, z: summon.z };
    let radius = 6;
    if (this.command.type === 'guard') {
      centre = player;
    } else if (this.command.type === 'hold') {
      centre = { x: this.command.x, z: this.command.z };
    } else if (this.command.type === 'march') {
      centre = { x: summon.x, z: summon.z };
      radius = 8;
    } else if (this.command.type === 'follow') {
      if (Math.hypot(summon.x - player.x, summon.z - player.z) > 8) return null;
    }

    let nearest: CombatTarget | null = null;
    let nearestSquared = radius * radius;
    for (const enemy of enemies) {
      const dx = enemy.x - centre.x;
      const dz = enemy.z - centre.z;
      const squared = dx * dx + dz * dz;
      if (squared <= nearestSquared) {
        nearest = enemy;
        nearestSquared = squared;
      }
    }
    return nearest;
  }

  private destination(player: Point): Point {
    if (this.command.type === 'hold' || this.command.type === 'march') {
      return { x: this.command.x, z: this.command.z };
    }
    return player;
  }

  private damageEnemy(target: CombatTarget, amount: number) {
    if (target.faction !== 'enemy' || target.hp <= 0) return;
    const result = applyHitPointDelta(target.hp, target.max, resolveDamage({ amount }));
    target.hp = result.value;
    target.bar.scale.x = Math.max(0.02, target.hp / target.max);
    if (result.delta > 0) this.onEnemyDamage(target, result.delta, result.defeated);
  }

  private removeSummon(index: number) {
    const summon = this.summons[index];
    if (!summon) return;
    this.summons.splice(index, 1);
    const targetIndex = this.targets.indexOf(summon);
    if (targetIndex >= 0) this.targets.splice(targetIndex, 1);
    this.destroySummon(summon);
  }

  private destroySummon(summon: Summon) {
    summon.walker.remove();
    this.group.remove(summon.body);
    summon.body.material.dispose();
    summon.bar.geometry.dispose();
    const materials = Array.isArray(summon.bar.material) ? summon.bar.material : [summon.bar.material];
    materials.forEach((material) => material.dispose());
  }

  private removeCorpseVisual(id: number) {
    const mesh = this.corpseVisuals.get(id);
    if (!mesh) return;
    this.corpseVisuals.delete(id);
    this.group.remove(mesh);
  }
}
