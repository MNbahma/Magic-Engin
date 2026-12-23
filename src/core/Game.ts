import * as THREE from 'three';
import { CameraController } from '../camera/CameraController';
import { EnemySystem } from '../enemies/EnemySystem';
import { CastingSystem } from '../magic/CastingSystem';
import { ElementOrbs } from '../magic/ElementOrbs';
import { resolveSpell } from '../magic/combine';
import { SpellQueue } from '../magic/SpellQueue';
import { Hud } from '../ui/Hud';
import { PhysicsSystem } from '../physics/PhysicsSystem';
import { PlayerController } from '../player/PlayerController';
import { SceneManager } from '../scene/SceneManager';
import { InputManager } from './InputManager';

const STEP = 1 / 60;

export class Game {
  private last = 0;
  private pending = 0;
  private aim = new THREE.Vector3();
  private input = new InputManager();
  private camera = new CameraController();
  private view: SceneManager;
  private queue = new SpellQueue();
  private orbs = new ElementOrbs();
  private player: PlayerController;
  private casting: CastingSystem;
  private hud: Hud;
  private enemies: EnemySystem;

  static async create(root: HTMLElement) {
    return new Game(root, await PhysicsSystem.create());
  }

  private constructor(root: HTMLElement, private physics: PhysicsSystem) {
    this.view = new SceneManager(root, physics);
    this.player = new PlayerController(physics, this.input);
    this.view.scene.add(this.player.model, this.orbs.group);
    this.casting = new CastingSystem(physics, this.player.collider);
    this.view.scene.add(this.casting.group);
    this.enemies = new EnemySystem(physics, this.casting.dummies);
    this.view.scene.add(this.enemies.group);
    const hud = (this.hud = new Hud(root));
    this.queue.onChange = () => {
      hud.show(this.queue.elements);
      this.orbs.show(this.queue.elements);
      hud.preview(resolveSpell(this.queue.elements));
    };
    this.input.onKey = (code) => this.queue.press(code);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  start() {
    this.view.renderer.setAnimationLoop((time: number) => this.frame(time));
  }

  private resize() {
    this.view.renderer.setSize(innerWidth, innerHeight);
    this.camera.resize(innerWidth / innerHeight);
  }

  private frame(time: number) {
    const dt = Math.min((time - (this.last || time)) / 1000, 0.1);
    this.last = time;
    this.pending += dt;
    this.camera.zoomBy(this.input.takeWheel());
    if (!this.camera.aim(this.input.pointer, this.aim)) this.aim.copy(this.player.model.position);
    while (this.pending >= STEP) {
      this.player.update(STEP, this.camera.yaw, this.aim);
      const wave = this.enemies.update(STEP, this.player.model.position, (amount) => {
        if (this.player.hit()) this.casting.vitals.hurt(amount);
      });
      if (wave) this.casting.say(`موج ${wave}`);
      if (this.casting.vitals.health <= 0) {
        this.player.respawn();
        this.enemies.reset();
        this.casting.respawn();
      }
      this.physics.step();
      this.pending -= STEP;
    }
    this.player.sync(time / 1000, this.pending / STEP);
    this.camera.follow(this.player.model.position, this.aim, dt);
    if (this.casting.update(dt, this.input, this.queue, this.player.model.position, this.aim)) this.player.castTime = 0.15;
    this.hud.stats(this.casting.vitals.health, this.casting.vitals.mana, this.casting.message);
    this.orbs.update(time / 1000, this.player.model.position);
    this.view.update(this.camera.camera, this.player.model.position, this.aim);
    this.view.renderer.render(this.view.scene, this.camera.camera);
  }
}
