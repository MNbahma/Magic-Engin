import * as THREE from 'three';
import { strike } from '../enemies/enemyAI';
import type { Target } from '../enemies/EnemySystem';
import type { InputManager } from '../core/InputManager';
import type { PhysicsSystem } from '../physics/PhysicsSystem';
import { applyHitPointDelta, resolveDamage } from '../combat/DamageSystem';
import { backlashChance, blend, makeRandom, Vitals } from './casting';
import { resolveSpell, type Spell } from './combine';
import { affect, FRIENDLY_FIRE, inside, noStatus, tick } from './interactions';
import type { SpellQueue } from './SpellQueue';
import { Surfaces } from './Surfaces';

type Cast = Spell & { color: number };
type Orb = THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
type Kind = 'aim' | 'ground' | 'self' | 'burst';

const glow = (color: number, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide });

export class CastingSystem {
  readonly group = new THREE.Group();
  readonly vitals = new Vitals();
  message = '';
  messageTime = 0;
  spellPowerMultiplier = 1;
  private random = makeRandom(7);
  private channel: Cast | null = null;
  private channelTime = 0;
  private status = noStatus();
  private surfaces: Surfaces;
  private shots: { mesh: Orb; dir: THREE.Vector3; spell: Cast; life: number }[] = [];
  private flashes: { mesh: Orb; age: number; radius: number }[] = [];
  private zones: { mesh: Orb; spell: Cast; time: number; tick: number }[] = [];
  private free: Orb[] = [];
  private sphere = new THREE.SphereGeometry(1, 16, 12);
  private beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2), glow(0xffffff, 0.8));
  private cone = new THREE.Mesh(
    new THREE.ConeGeometry(3, 5, 24, 1, true).translate(0, -2.5, 0).rotateX(-Math.PI / 2), glow(0xffffff, 0.3));
  private dome = new THREE.Mesh(this.sphere, glow(0xf2c94c, 0.25));
  readonly dummies: Target[] = [[-5, -5], [-7, -1], [-1, -7]].map(([x, z], index) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.8), new THREE.MeshStandardMaterial({ color: 0xc79a5b }));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xe0475b }));
    body.position.set(x, 0.9, z);
    body.castShadow = true;
    bar.position.y = 1.3;
    body.add(bar);
    return { id: -(index + 1), x, z, hp: 200, body, bar, status: noStatus(), max: 200, dummy: true,
      color: 0xc79a5b, resist: {}, stun: 0, root: 0, push: 0, calm: 0 };
  });
  onSpellCast: (spell: Spell) => void = () => {};
  onTargetDamage: (target: Target, amount: number, defeated: boolean) => void = () => {};
  private disposed = false;

  constructor(private physics: PhysicsSystem, private self: unknown) {
    this.dome.scale.setScalar(1.4);
    this.surfaces = new Surfaces(physics);
    this.group.add(this.beam, this.cone, this.dome, this.surfaces.group);
    for (const dummy of this.dummies) {
      this.group.add(dummy.body);
      physics.addCylinder({ x: dummy.x, y: 0.9, z: dummy.z }, 0.9, 0.45);
    }
  }

  update(dt: number, input: InputManager, queue: SpellQueue, player: THREE.Vector3, aim: THREE.Vector3) {
    if (this.disposed || !Number.isFinite(dt) || dt <= 0) return false;
    const kind: Kind | null = input.consume('Mouse0') ? 'aim' : input.consume('Mouse2') ? 'ground'
      : input.consume('KeyT') ? 'self' : input.consume('KeyV') ? 'burst' : null;
    const cast = !!kind && !this.channel && this.begin(kind, queue, player, aim);

    this.channelTime += dt;
    if (this.channel && ((!input.keys.has('Mouse0') && this.channelTime > 0.25) || !this.vitals.spend(this.channel.cost * 0.6 * dt))) {
      this.channel = null;
    }
    this.vitals.update(dt, !!this.channel);
    this.drawChannel(dt, player, aim);

    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i];
      const hit = this.physics.raycast(shot.mesh.position, shot.dir, 20 * dt, this.self);
      shot.mesh.position.addScaledVector(shot.dir, hit ?? 20 * dt);
      shot.life -= dt;
      if (hit === null && shot.life > 0) continue;
      this.burst(shot.mesh.position, 1.6, shot.spell, 1, player);
      this.drop(shot.mesh);
      this.shots.splice(i, 1);
    }
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zone = this.zones[i];
      zone.time -= dt;
      zone.tick -= dt;
      if (zone.tick <= 0) {
        this.burst(zone.mesh.position, 2.5, zone.spell, 0.35, player);
        zone.tick = 0.5;
      }
      if (zone.time <= 0) { this.drop(zone.mesh); this.zones.splice(i, 1); }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const flash = this.flashes[i];
      flash.age += dt;
      flash.mesh.scale.setScalar(flash.radius * Math.min(1, flash.age / 0.15));
      flash.mesh.material.opacity = Math.max(0, 0.5 * (1 - flash.age / 0.35));
      if (flash.age > 0.35) { this.drop(flash.mesh); this.flashes.splice(i, 1); }
    }
    this.react(dt, player);
    this.dome.visible = this.vitals.shield > 0;
    this.dome.position.copy(player).y += 0.9;
    this.messageTime -= dt;
    if (this.messageTime <= 0) this.message = '';
    return cast;
  }

  private begin(kind: Kind, queue: SpellQueue, player: THREE.Vector3, aim: THREE.Vector3) {
    const resolved = resolveSpell(queue.elements);
    if (!resolved) return false;
    const spell: Cast = { ...resolved, color: blend(queue.elements.map((element) => element.color)) };
    if (!spell.castable) { this.say('طلسم خنثی شد'); queue.clear(); return false; }
    const channeled = kind === 'aim' && (spell.delivery === 'پرتو' || spell.delivery === 'افشانه');
    if (!this.vitals.spend(channeled ? spell.cost * 0.2 : spell.cost)) { this.say('مانا کافی نیست'); return false; }
    queue.clear();
    this.onSpellCast(spell);
    if (this.random() < backlashChance(spell.stability)) { this.vitals.hurt(10); this.say('پس‌زنی!'); return true; }

    if (channeled) {
      this.channel = spell;
      this.channelTime = 0;
    } else if (kind === 'self' || (kind === 'aim' && spell.delivery === 'سپر')) {
      if (spell.statuses.includes('محافظت')) this.vitals.shield = 4;
      this.vitals.heal(spell.heal);
      affect(this.status, spell.ids);
      if (FRIENDLY_FIRE) this.vitals.hurt(spell.damage * 0.5 * this.spellPowerMultiplier);
    } else if (kind === 'burst') this.burst(player, 4, spell, 1, player);
    else if (kind === 'ground' && spell.ids.includes('earth') && !spell.ids.includes('fire')) {
      this.surfaces.wall(this.inRange(player, aim), player);
    } else if (kind === 'ground') {
      const mesh = this.take(spell.color, 0.35);
      mesh.position.copy(this.inRange(player, aim)).y = 0.05;
      mesh.scale.set(2.5, 0.05, 2.5);
      this.zones.push({ mesh, spell, time: 3, tick: 0 });
    } else if (spell.delivery === 'پرتابه') {
      const mesh = this.take(spell.color, 1);
      mesh.position.copy(player).y += 1.2;
      mesh.scale.setScalar(0.28);
      this.shots.push({ mesh, dir: this.direction(player, aim), spell, life: 1.2 });
    } else this.burst(this.inRange(player, aim), 2.5, spell, 1, player);
    return true;
  }

  private drawChannel(dt: number, player: THREE.Vector3, aim: THREE.Vector3) {
    const spell = this.channel;
    this.beam.visible = spell?.delivery === 'پرتو';
    this.cone.visible = spell?.delivery === 'افشانه';
    if (!spell) return;
    const direction = this.direction(player, aim);
    const shape = this.beam.visible ? this.beam : this.cone;
    shape.position.copy(player).y += 1.2;
    shape.rotation.y = Math.atan2(direction.x, direction.z);
    shape.material.color.set(spell.color);
    const maxLength = this.beam.visible ? 14 : 5;
    const obstruction = this.physics.raycast(shape.position, direction, maxLength, this.self);
    const length = Math.min(maxLength, obstruction ?? maxLength);
    if (this.beam.visible) this.beam.scale.z = length;
    else this.cone.scale.z = length / 5;
    const end = shape.position.clone().addScaledVector(direction, length);
    for (const target of this.dummies) {
      const dx = target.x - shape.position.x, dz = target.z - shape.position.z;
      const distance = Math.hypot(dx, dz);
      const projection = dx * direction.x + dz * direction.z;
      const lateral = Math.abs(dx * direction.z - dz * direction.x);
      const touched = this.beam.visible
        ? projection >= 0 && projection <= length + 0.65 && lateral <= 0.9
        : projection >= 0 && projection <= length + 0.65 && (distance < 1e-8 || projection / distance > 0.83);
      if (touched) this.damage(target,
        (spell.damage - spell.heal) * this.spellPowerMultiplier * 1.2 * dt *
        affect(target.status, spell.ids) * strike(target, spell.ids));
    }
    this.conduct(this.beam.visible ? end : shape.position.clone().addScaledVector(direction, 3), 0.8, spell, dt, player);
  }

  private burst(at: THREE.Vector3, radius: number, spell: Cast, scale: number, player: THREE.Vector3) {
    for (const target of this.dummies) {
      if (Math.hypot(target.x - at.x, target.z - at.z) <= radius + 0.5) {
        this.damage(target, (spell.damage - spell.heal) * this.spellPowerMultiplier * scale *
          affect(target.status, spell.ids) * strike(target, spell.ids));
      }
    }
    if (Math.hypot(player.x - at.x, player.z - at.z) <= radius) this.vitals.heal(spell.heal * scale);
    if (FRIENDLY_FIRE && at !== player && Math.hypot(player.x - at.x, player.z - at.z) <= radius) {
      this.vitals.hurt(Math.max(0, spell.damage - spell.heal) * this.spellPowerMultiplier * 0.3 * scale);
      affect(this.status, spell.ids);
    }
    this.conduct(at, radius, spell, scale, player);
    const mesh = this.take(spell.color, 0.5);
    mesh.position.copy(at);
    mesh.scale.setScalar(0.01);
    this.flashes.push({ mesh, age: 0, radius });
  }

  private conduct(at: THREE.Vector3, radius: number, spell: Cast, scale: number, player: THREE.Vector3) {
    for (const pool of this.surfaces.impact(at, radius, spell.ids)) {
      for (const target of this.dummies) {
        if (inside(pool, target.x, target.z)) this.damage(target,
          spell.damage * this.spellPowerMultiplier * scale * strike(target, spell.ids));
      }
      if (FRIENDLY_FIRE && inside(pool, player.x, player.z)) {
        this.vitals.hurt(spell.damage * this.spellPowerMultiplier * 0.5 * scale);
      }
    }
  }

  private react(dt: number, player: THREE.Vector3) {
    this.surfaces.update(dt);
    for (const target of this.dummies) {
      if (this.surfaces.wetAt(target.x, target.z)) {
        target.status.wet = Math.max(target.status.wet, 0.2);
        target.status.burning = 0;
      }
      const burn = tick(target.status, dt);
      if (burn) this.damage(target, burn);
      const { frozen, burning, wet } = target.status;
      target.body.material.color.set(frozen > 0 ? 0xbfeaff : burning > 0 ? 0xff6a2b :
        wet > 0 ? 0x4d7fc4 : target.color);
    }
    if (this.surfaces.wetAt(player.x, player.z)) {
      this.status.wet = Math.max(this.status.wet, 0.2);
      this.status.burning = 0;
    }
    this.vitals.hurt(tick(this.status, dt));
  }

  private damage(target: Target, amount: number) {
    if (!Number.isFinite(amount) || (!target.dummy && target.hp <= 0)) return;
    const resolvedAmount = amount > 0 ? resolveDamage({ amount }) : amount;
    const result = applyHitPointDelta(target.hp, target.max, resolvedAmount);
    target.hp = result.value;
    if (!target.dummy && result.delta > 0) this.onTargetDamage(target, result.delta, result.defeated);
    if (target.hp <= 0 && target.dummy) target.hp = target.max;
    target.bar.scale.x = Math.max(0.02, target.hp / target.max);
  }

  private direction(from: THREE.Vector3, to: THREE.Vector3) {
    return new THREE.Vector3(to.x - from.x, 0, to.z - from.z).normalize();
  }
  private inRange(player: THREE.Vector3, aim: THREE.Vector3) {
    return aim.clone().sub(player).clampLength(0, 10).add(player).setY(0.5);
  }
  private take(color: number, opacity: number) {
    const mesh = this.free.pop() ?? new THREE.Mesh(this.sphere, glow(color, opacity));
    mesh.material.color.set(color);
    mesh.material.opacity = opacity;
    this.group.add(mesh);
    return mesh;
  }
  private drop(mesh: Orb) {
    this.group.remove(mesh);
    if (this.free.length < 64) this.free.push(mesh);
    else mesh.material.dispose();
  }

  private clearTransientEffects(restoreTerrain = true) {
    this.channel = null;
    this.channelTime = 0;
    for (const shot of this.shots.splice(0)) this.drop(shot.mesh);
    for (const zone of this.zones.splice(0)) this.drop(zone.mesh);
    for (const flash of this.flashes.splice(0)) this.drop(flash.mesh);
    this.beam.visible = false;
    this.cone.visible = false;
    this.dome.visible = false;
    if (restoreTerrain) this.surfaces.reset();
    else this.surfaces.clear();
    this.status = noStatus();
    for (const target of this.dummies) {
      target.hp = target.max;
      target.status = noStatus();
      target.stun = target.root = target.push = target.calm = 0;
      target.bar.scale.x = 1;
      target.body.material.color.set(target.color);
    }
  }

  respawn() {
    this.clearTransientEffects();
    this.vitals.reset();
    this.say('شکست خوردی! R برای شروع دوباره');
  }

  resetRun() {
    this.clearTransientEffects();
    this.vitals.maxHealth = 100;
    this.vitals.maxMana = 100;
    this.vitals.manaRegen = 18;
    this.vitals.reset();
    this.spellPowerMultiplier = 1;
    this.random = makeRandom(7);
    this.message = '';
    this.messageTime = 0;
  }

  dispose() {
    if (this.disposed) return;
    this.clearTransientEffects(false);
    for (const mesh of this.free.splice(0)) mesh.material.dispose();
    this.surfaces.dispose();
    this.sphere.dispose();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    this.cone.geometry.dispose();
    this.cone.material.dispose();
    this.dome.material.dispose();
    for (const dummy of this.dummies) {
      dummy.body.geometry.dispose();
      dummy.body.material.dispose();
      dummy.bar.geometry.dispose();
      if (dummy.bar instanceof THREE.Mesh && dummy.bar.material instanceof THREE.Material) dummy.bar.material.dispose();
    }
    this.disposed = true;
  }

  say(text: string) {
    this.message = text;
    this.messageTime = 1.5;
  }
}
