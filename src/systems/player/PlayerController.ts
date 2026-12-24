import * as THREE from 'three';
import type { InputManager } from '../../infrastructure/browser/InputManager';
import { PLAYER_CONFIG } from '../../core/GameConfig';
import type { PhysicsSystem } from '../../infrastructure/physics/PhysicsSystem';
import { Dodge } from '../../domain/player/Dodge';
import { approach, moveDirection } from '../../domain/player/movement';
import { createWizard } from '../../presentation/actors/WizardModel';

export class PlayerController {
  readonly model = createWizard();
  private character;
  private dodge = new Dodge();
  private velocity = { x: 0, z: 0 };
  private previous = new THREE.Vector3(0, 1, 0);
  private fall = 0;
  private facing = Math.PI / 4;
  private hitTime = 0;
  private invulnerabilityTime = 0;
  private moveSpeedMultiplier = 1;
  castTime = 0;

  /** Damage is accepted once per invulnerability window, except while dodging. */
  hit() {
    if (this.dodge.active || this.invulnerabilityTime > 0) return false;
    this.hitTime = 0.2;
    this.invulnerabilityTime = PLAYER_CONFIG.hitInvulnerabilitySeconds;
    return true;
  }

  setMoveSpeedMultiplier(value: number) {
    this.moveSpeedMultiplier = Number.isFinite(value) ? Math.min(1.5, Math.max(0.75, value)) : 1;
  }

  setDodgeCooldownMultiplier(value: number) { this.dodge.setCooldownMultiplier(value); }

  respawn() {
    this.character.teleport({ x: 0, y: 1, z: 0 });
    this.previous.set(0, 1, 0);
    this.velocity = { x: 0, z: 0 };
    this.fall = 0;
    this.dodge.reset();
    this.hitTime = 0;
    this.invulnerabilityTime = 0;
    this.castTime = 0;
    this.facing = Math.PI / 4;
    this.model.visible = true;
  }

  get collider() { return this.character.collider; }
  get position() { return this.character.position(); }

  constructor(physics: PhysicsSystem, private input: InputManager) {
    this.character = physics.createCharacter({ x: 0, y: 1, z: 0 });
  }

  update(dt: number, yaw: number, aim: THREE.Vector3, environmentMultiplier = 1, controlLocked = false) {
    const p = this.character.position();
    this.previous.set(p.x, p.y, p.z);
    const dir = moveDirection(this.input.keys, yaw);
    const environmentFactor = Number.isFinite(environmentMultiplier)
      ? Math.min(1, Math.max(0.5, environmentMultiplier))
      : 1;
    const speed = (this.input.sprinting ? PLAYER_CONFIG.sprintSpeed : PLAYER_CONFIG.walkSpeed) *
      this.moveSpeedMultiplier * environmentFactor;

    this.dodge.update(dt);
    this.hitTime = Math.max(0, this.hitTime - dt);
    this.invulnerabilityTime = Math.max(0, this.invulnerabilityTime - dt);
    this.castTime = Math.max(0, this.castTime - dt);
    const dodgePressed = this.input.consume('Space');
    if (dodgePressed && !controlLocked) {
      const moving = dir.x !== 0 || dir.z !== 0;
      const way = moving ? dir : { x: Math.sin(this.facing), z: Math.cos(this.facing) };
      this.dodge.start(way.x, way.z);
    }
    if (controlLocked) this.velocity = { x: 0, z: 0 };
    else this.velocity = approach(this.velocity, { x: dir.x * speed, z: dir.z * speed }, PLAYER_CONFIG.acceleration * dt);
    const d = this.dodge.direction;
    const move = controlLocked ? { x: 0, z: 0 }
      : this.dodge.active ? { x: d.x * PLAYER_CONFIG.dodgeSpeed, z: d.z * PLAYER_CONFIG.dodgeSpeed } : this.velocity;

    this.fall -= 25 * dt;
    if (this.character.move({ x: move.x * dt, y: this.fall * dt, z: move.z * dt })) this.fall = 0;

    const dx = aim.x - p.x, dz = aim.z - p.z;
    let wanted = this.facing;
    if (this.dodge.active) wanted = Math.atan2(d.x, d.z);
    else if (dx * dx + dz * dz > 0.1) wanted = Math.atan2(dx, dz);
    const turn = Math.atan2(Math.sin(wanted - this.facing), Math.cos(wanted - this.facing));
    this.facing += turn * Math.min(1, 20 * dt);
  }

  sync(time: number, alpha: number) {
    const c = this.character.position();
    const { lerp } = THREE.MathUtils;
    this.model.position.set(
      lerp(this.previous.x, c.x, alpha), lerp(this.previous.y, c.y, alpha) - 0.9, lerp(this.previous.z, c.z, alpha));
    this.model.rotation.y = this.facing;
    const body = this.model.children[0];
    const walking = Math.hypot(this.velocity.x, this.velocity.z) > 0.5 && !this.dodge.active;
    body.position.y = walking ? Math.abs(Math.sin(time * 10)) * 0.08 : 0;
    body.rotation.x = this.dodge.active ? Math.sin(this.dodge.progress * Math.PI) * 0.9
      : this.hitTime > 0 ? 0.35 : this.castTime > 0 ? -0.3 : 0;
  }
}
