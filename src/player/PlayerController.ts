import * as THREE from 'three';
import type { InputManager } from '../core/InputManager';
import type { PhysicsSystem } from '../physics/PhysicsSystem';
import { Dodge } from './Dodge';
import { approach, moveDirection } from './movement';
import { createWizard } from './WizardModel';

export class PlayerController {
  readonly model = createWizard();
  private character;
  private dodge = new Dodge();
  private velocity = { x: 0, z: 0 };
  private previous = new THREE.Vector3(0, 1, 0);
  private fall = 0;
  private facing = Math.PI / 4;
  castTime = 0;
  private hitTime = 0;

  /** False while dodging, which makes the wizard untouchable. */
  hit() {
    if (this.dodge.active) return false;
    this.hitTime = 0.2;
    return true;
  }

  respawn() {
    this.character.teleport({ x: 0, y: 1, z: 0 });
    this.previous.set(0, 1, 0);
    this.velocity = { x: 0, z: 0 };
    this.fall = 0;
    this.dodge.reset();
    this.hitTime = 0;
    this.castTime = 0;
    this.facing = Math.PI / 4;
  }

  get collider() { return this.character.collider; }

  constructor(physics: PhysicsSystem, private input: InputManager) {
    this.character = physics.createCharacter({ x: 0, y: 1, z: 0 });
  }

  update(dt: number, yaw: number, aim: THREE.Vector3) {
    const p = this.character.position();
    this.previous.set(p.x, p.y, p.z);
    const dir = moveDirection(this.input.keys, yaw);
    const speed = this.input.sprinting ? 9 : 5.5;

    this.dodge.update(dt);
    this.hitTime = Math.max(0, this.hitTime - dt);
    this.castTime = Math.max(0, this.castTime - dt);
    if (this.input.consume('Space')) {
      const moving = dir.x !== 0 || dir.z !== 0;
      const way = moving ? dir : { x: Math.sin(this.facing), z: Math.cos(this.facing) };
      this.dodge.start(way.x, way.z);
    }
    this.velocity = approach(this.velocity, { x: dir.x * speed, z: dir.z * speed }, 50 * dt);
    const d = this.dodge.direction;
    const move = this.dodge.active ? { x: d.x * 18, z: d.z * 18 } : this.velocity;

    this.fall -= 25 * dt;
    if (this.character.move({ x: move.x * dt, y: this.fall * dt, z: move.z * dt })) this.fall = 0;

    const dx = aim.x - p.x, dz = aim.z - p.z;
    let wanted = this.facing;
    if (this.dodge.active) wanted = Math.atan2(d.x, d.z);
    else if (dx * dx + dz * dz > 0.1) wanted = Math.atan2(dx, dz);
    const turn = Math.atan2(Math.sin(wanted - this.facing), Math.cos(wanted - this.facing));
    this.facing += turn * Math.min(1, 20 * dt);
  }

  /** alpha blends the last two physics steps, for smooth high refresh rates. */
  sync(time: number, alpha: number) {
    const c = this.character.position();
    const { lerp } = THREE.MathUtils;
    this.model.position.set(
      lerp(this.previous.x, c.x, alpha), lerp(this.previous.y, c.y, alpha) - 0.9, lerp(this.previous.z, c.z, alpha));
    this.model.rotation.y = this.facing;
    const body = this.model.children[0];
    const walking = Math.hypot(this.velocity.x, this.velocity.z) > 0.5 && !this.dodge.active;
    body.position.y = walking ? Math.abs(Math.sin(time * 10)) * 0.08 : 0;
    body.rotation.x = this.dodge.active ? Math.sin(this.dodge.progress * Math.PI) * 0.9 : this.hitTime > 0 ? 0.35 : this.castTime > 0 ? -0.3 : 0;
  }
}
