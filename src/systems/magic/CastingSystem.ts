import * as THREE from 'three';
import type { CombatTarget as Target } from '../combat/CombatTarget';
import type { InputManager } from '../../infrastructure/browser/InputManager';
import type { PhysicsSystem } from '../../infrastructure/physics/PhysicsSystem';
import { backlashChance, blend, makeRandom, Vitals } from '../../domain/magic/casting';
import { resolveSpell, type Spell } from '../../domain/magic/combine';
import { affect, FRIENDLY_FIRE, inside, noStatus, refreshIceSurfaceContact, refreshSurfaceContact, tick } from '../../domain/magic/interactions';
import { EARTH_RULES, SHIELD_RULES, wetMovementMultiplier } from '../../domain/magic/ElementalRules';
import { SpellTargetEffects } from './SpellTargetEffects';
import { SpellVisualPool, type SpellOrb } from './SpellVisualPool';
import type { SpellQueue } from '../../domain/magic/SpellQueue';
import { Surfaces } from './Surfaces';
import { PlayerElementalControl } from '../../domain/player/PlayerElementalControl';

type Cast = Spell & { color: number };
type Orb = SpellOrb;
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
  private elementalControl = new PlayerElementalControl();
  private surfaces: Surfaces;
  private shots: { mesh: Orb; dir: THREE.Vector3; spell: Cast; life: number }[] = [];
  private flashes: { mesh: Orb; age: number; radius: number }[] = [];
  private zones: { mesh: Orb; spell: Cast; time: number; tick: number }[] = [];
  private visuals: SpellVisualPool;
  private targetEffects: SpellTargetEffects;
  private beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2), glow(0xffffff, 0.8));
  private cone = new THREE.Mesh(
    new THREE.ConeGeometry(3, 5, 24, 1, true).translate(0, -2.5, 0).rotateX(-Math.PI / 2), glow(0xffffff, 0.3));
  private dome = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), glow(0xf2c94c, 0.25));
  readonly targets: Target[] = [[-5, -5], [-7, -1], [-1, -7]].map(([x, z], index) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.8), new THREE.MeshStandardMaterial({ color: 0xc79a5b }));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xe0475b }));
    body.position.set(x, 0.9, z);
    body.castShadow = true;
    bar.position.y = 1.3;
    body.add(bar);
    return { id: -(index + 1), faction: 'neutral' as const, x, z, hp: 200, body, bar, status: noStatus(), max: 200, dummy: true,
      color: 0xc79a5b, resist: {}, stun: 0, root: 0, push: 0, calm: 0 };
  });
  onSpellCast: (spell: Spell) => void = () => {};
  onTargetDamage: (target: Target, amount: number, defeated: boolean) => void = () => {};
  private disposed = false;

  constructor(private physics: PhysicsSystem, private self: unknown) {
    this.visuals = new SpellVisualPool(this.group);
    this.targetEffects = new SpellTargetEffects(this.targets);
    this.targetEffects.onTargetDamage = (target, amount, defeated) =>
      this.onTargetDamage(target, amount, defeated);
    this.dome.scale.setScalar(1.4);
    this.surfaces = new Surfaces(physics);
    this.group.add(this.beam, this.cone, this.dome, this.surfaces.group);
    for (const dummy of this.targets) {
      this.group.add(dummy.body);
      physics.addCylinder({ x: dummy.x, y: 0.9, z: dummy.z }, 0.9, 0.45);
    }
  }

  get playerControlLocked() { return this.elementalControl.movementLocked; }

  /** Current movement factor from the player's Wet status or water-surface contact. */
  playerMovementMultiplier(position: { x: number; z: number }) {
    const wet = this.status.wet > 0 || this.surfaces.wetAt(position.x, position.z);
    return wetMovementMultiplier({ wet: wet ? 1 : 0 });
  }

  update(dt: number, input: InputManager, queue: SpellQueue, player: THREE.Vector3, aim: THREE.Vector3) {
    if (this.disposed || !Number.isFinite(dt) || dt <= 0) return false;
    this.elementalControl.update(dt);
    const kind: Kind | null = input.consume('Mouse0') ? 'aim' : input.consume('Mouse2') ? 'ground'
      : input.consume('KeyT') ? 'self' : input.consume('KeyV') ? 'burst' : null;
    if (this.elementalControl.castingLocked) {
      this.channel = null;
      this.channelTime = 0;
    }
    const cast = !!kind && !this.channel && !this.elementalControl.castingLocked &&
      this.begin(kind, queue, player, aim);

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
    this.dome.visible = this.vitals.shield > 0 && this.vitals.barrier > 0;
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
      if (spell.ids.includes('shield')) {
        const points = SHIELD_RULES.barrierPoints * this.spellPowerMultiplier;
        this.vitals.grantShield(points, SHIELD_RULES.durationSeconds);
        this.targetEffects.grantAllyBarrier(
          { x: player.x, z: player.z },
          SHIELD_RULES.allyRadius,
          points,
          SHIELD_RULES.durationSeconds,
        );
      }
      this.vitals.heal(spell.heal * this.spellPowerMultiplier);
      affect(this.status, spell.ids);
      if (FRIENDLY_FIRE) this.vitals.hurt(spell.damage * 0.5 * this.spellPowerMultiplier);
    } else if (kind === 'burst') this.burst(player, 4, spell, 1, player);
    else if (kind === 'ground' && spell.ids.includes('earth') && !spell.ids.includes('fire')) {
      const impact = this.inRange(player, aim);
      this.surfaces.wall(impact, player);
      this.targetEffects.applyBurst(
        impact,
        EARTH_RULES.groundImpactRadius,
        spell,
        EARTH_RULES.groundImpactDamageScale,
        this.spellPowerMultiplier,
      );
      if (FRIENDLY_FIRE && Math.hypot(player.x - impact.x, player.z - impact.z) <= EARTH_RULES.groundImpactRadius) {
        this.elementalControl.applyEarthRoot();
      }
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
    this.targetEffects.applyChannel(
      shape.position, direction, length, this.beam.visible ? 'beam' : 'cone',
      spell, this.spellPowerMultiplier, dt,
    );
    this.conduct(this.beam.visible ? end : shape.position.clone().addScaledVector(direction, 3), 0.8, spell, dt, player);
  }

  private burst(at: THREE.Vector3, radius: number, spell: Cast, scale: number, player: THREE.Vector3) {
    this.targetEffects.applyBurst(at, radius, spell, scale, this.spellPowerMultiplier);
    if (Math.hypot(player.x - at.x, player.z - at.z) <= radius) {
      this.vitals.heal(spell.heal * this.spellPowerMultiplier * scale);
    }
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
      this.targetEffects.applyConduct(pool, spell, scale, this.spellPowerMultiplier);
      if (FRIENDLY_FIRE && inside(pool, player.x, player.z)) {
        this.vitals.hurt(spell.damage * this.spellPowerMultiplier * 0.5 * scale);
        if (spell.ids.includes('lightning')) this.elementalControl.applyLightningShock();
      }
    }
  }

  private react(dt: number, player: THREE.Vector3) {
    this.surfaces.update(dt);
    this.targetEffects.update(dt, this.surfaces);
    refreshSurfaceContact(this.status, {
      water: this.surfaces.wetAt(player.x, player.z),
      fire: this.surfaces.burningAt(player.x, player.z),
    });
    refreshIceSurfaceContact(this.status, this.surfaces.iceAt(player.x, player.z));
    const freezeRemaining = this.status.frozen;
    this.vitals.hurt(tick(this.status, dt));
    if (freezeRemaining > 0) this.elementalControl.applyIceFreeze(freezeRemaining);
  }

  private direction(from: THREE.Vector3, to: THREE.Vector3) {
    return new THREE.Vector3(to.x - from.x, 0, to.z - from.z).normalize();
  }
  private inRange(player: THREE.Vector3, aim: THREE.Vector3) {
    return aim.clone().sub(player).clampLength(0, 10).add(player).setY(0.5);
  }
  private take(color: number, opacity: number) {
    return this.visuals.take(color, opacity);
  }
  private drop(mesh: Orb) {
    this.visuals.drop(mesh);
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
    this.elementalControl.reset();
    this.targetEffects.reset();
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
    this.visuals.dispose();
    this.surfaces.dispose();
    this.dome.geometry.dispose();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    this.cone.geometry.dispose();
    this.cone.material.dispose();
    this.dome.material.dispose();
    for (const dummy of this.targets) {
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
