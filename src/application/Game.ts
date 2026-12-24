import * as THREE from 'three';
import { CameraController } from '../presentation/camera/CameraController';
import { EnemySystem } from '../systems/enemies/EnemySystem';
import { CastingSystem } from '../systems/magic/CastingSystem';
import { ElementOrbs } from '../presentation/effects/ElementOrbs';
import { resolveSpell } from '../domain/magic/combine';
import { SpellQueue } from '../domain/magic/SpellQueue';
import { Hud } from '../presentation/ui/Hud';
import { PhysicsSystem } from '../infrastructure/physics/PhysicsSystem';
import { PlayerController } from '../systems/player/PlayerController';
import { SceneManager } from '../presentation/scene/SceneManager';
import { InputManager } from '../infrastructure/browser/InputManager';
import { EventBus } from '../core/EventBus';
import type { GameEvents } from './GameEvents';
import { GameState, type GamePhase } from '../core/GameState';
import { FixedStepClock } from '../core/FixedStepClock';
import { ENGINE_CONFIG, WAVE_CONFIG } from '../core/GameConfig';
import { SettingsStore } from '../infrastructure/persistence/SettingsStore';
import { SaveSystem } from '../infrastructure/persistence/SaveSystem';
import { PerformanceMonitor } from '../infrastructure/diagnostics/PerformanceMonitor';
import { ProgressionSystem, type Upgrade } from '../domain/progression/ProgressionSystem';
import { setFriendlyFire } from '../domain/magic/interactions';
import { NecromancySystem } from '../systems/enemies/NecromancySystem';

export class Game {
  private last = 0;
  private clock = new FixedStepClock();
  private input = new InputManager();
  private camera = new CameraController();
  private view: SceneManager;
  private queue = new SpellQueue();
  private orbs = new ElementOrbs();
  private player: PlayerController;
  private casting: CastingSystem;
  private hud: Hud;
  private enemies: EnemySystem;
  private necromancy: NecromancySystem;
  private state = new GameState();
  private events = new EventBus<GameEvents>();
  private settings = new SettingsStore();
  private saves = new SaveSystem();
  private performance = new PerformanceMonitor();
  private progression: ProgressionSystem;
  private pendingRewards: readonly Upgrade[] = [];
  private started = false;
  private disposed = false;

  static async create(root: HTMLElement) {
    return new Game(root, await PhysicsSystem.create());
  }

  private constructor(root: HTMLElement, private physics: PhysicsSystem) {
    this.progression = new ProgressionSystem(this.createRunSeed());
    setFriendlyFire(this.settings.value.friendlyFire);
    this.view = new SceneManager(root, physics, this.settings.value.maxPixelRatio, this.settings.value.quality);
    this.player = new PlayerController(physics, this.input);
    this.view.scene.add(this.player.model, this.orbs.group);
    this.casting = new CastingSystem(physics, this.player.collider);
    this.casting.onSpellCast = (spell) => this.events.emit('spellCast', {
      name: spell.name, elements: spell.ids,
    });
    this.casting.onTargetDamage = (target, amount, defeated) => {
      if (target.dummy) return;
      this.events.emit('enemyDamaged', { targetId: target.id, amount, health: target.hp });
    };
    this.view.scene.add(this.casting.group);
    this.enemies = new EnemySystem(physics, this.casting.targets);
    this.view.scene.add(this.enemies.group);
    this.necromancy = new NecromancySystem(physics, this.casting.targets);
    this.view.scene.add(this.necromancy.group);
    this.enemies.onEnemyDefeated = (enemy) => {
      this.necromancy.registerCorpse(enemy);
      this.events.emit('enemyDefeated', { targetId: enemy.id });
    };
    this.necromancy.onEnemyDamage = (target, amount) => {
      this.events.emit('enemyDamaged', { targetId: target.id, amount, health: target.hp });
    };
    this.hud = new Hud(root);

    this.queue.onChange = () => {
      this.hud.show(this.queue.elements);
      this.orbs.show(this.queue.elements);
      this.hud.preview(resolveSpell(this.queue.elements));
    };
    this.input.onKey = (code) => this.handleInput(code);
    this.events.on('stateChanged', ({ current }) => {
      this.hud.showPhase(current);
      this.clock.reset();
      this.input.clear();
    });
    this.events.on('waveStarted', ({ wave }) => this.casting.say(`موج ${wave}`));
    this.events.on('waveCompleted', ({ wave }) => this.casting.say(`موج ${wave} پاک‌سازی شد`));
    this.resize();
    addEventListener('resize', this.resizeHandler);
  }

  private createRunSeed() {
    try {
      const values = new Uint32Array(1);
      globalThis.crypto.getRandomValues(values);
      if (values[0] !== 0) return values[0];
    } catch {
      // Fall back for restricted browser contexts.
    }
    return ((Date.now() ^ Math.floor(Math.random() * 0xffff_ffff)) >>> 0) || 1;
  }

  private resizeHandler = () => this.resize();

  start() {
    if (this.started || this.disposed) return;
    this.started = true;
    this.changePhase('playing');
    this.view.renderer.setAnimationLoop((time: number) => this.frame(time));
  }

  private resize() {
    if (this.disposed) return;
    this.view.renderer.setSize(innerWidth, innerHeight);
    this.camera.resize(innerWidth / Math.max(1, innerHeight));
  }

  private handleInput(code: string) {
    if (this.disposed) return;
    if (code === 'Escape') {
      if (this.state.phase === 'playing') this.changePhase('paused');
      else if (this.state.phase === 'paused') this.changePhase('playing');
      return;
    }
    if (this.state.phase === 'game-over') {
      if (code === 'KeyR') this.restartRun();
      return;
    }
    if (this.state.phase === 'reward') {
      const index = code === 'Digit1' ? 0 : code === 'Digit2' ? 1 : code === 'Digit3' ? 2 : -1;
      if (index >= 0) this.chooseReward(index);
      return;
    }
    if (!this.state.acceptsCombatInput) return;
    if (code === 'F2') {
      const enabled = !this.settings.value.friendlyFire;
      this.settings.update({ friendlyFire: enabled });
      setFriendlyFire(enabled);
      this.casting.say(enabled ? 'آسیب به خود فعال شد' : 'آسیب به خود غیرفعال شد');
      return;
    }
    if (code === 'F3') {
      this.settings.update({ showPerformanceStats: !this.settings.value.showPerformanceStats });
      return;
    }
    if (code === 'KeyN') {
      const raised = this.necromancy.raiseNearest(this.player.model.position, this.aim, this.casting.vitals);
      this.casting.say(raised ? 'مرده به خدمت درآمد' : 'جسد مناسب یا مانای کافی وجود ندارد');
      return;
    }
    if (code === 'KeyG') {
      this.necromancy.commandGuard();
      this.casting.say('فرمان دفاع صادر شد');
      return;
    }
    if (code === 'KeyH') {
      this.necromancy.commandHold({ x: this.aim.x, z: this.aim.z });
      this.casting.say('فرمان حفظ موضع صادر شد');
      return;
    }
    if (code === 'KeyK') {
      const target = this.necromancy.findEnemyNear({ x: this.aim.x, z: this.aim.z }, 5);
      const accepted = target ? this.necromancy.commandHunt(target.id) : false;
      this.casting.say(accepted ? 'فرمان شکار صادر شد' : 'دشمنی در محدودهٔ نشانه‌گیری نیست');
      return;
    }
    if (code === 'KeyJ') {
      const accepted = this.necromancy.commandDeathMarch({ x: this.aim.x, z: this.aim.z });
      this.casting.say(accepted ? 'یورش مردگان آغاز شد' : 'فرمان یورش هنوز آماده نیست');
      return;
    }
    this.queue.press(code);
  }

  private changePhase(next: GamePhase) {
    const previous = this.state.phase;
    if (!this.state.transition(next)) return;
    this.events.emit('stateChanged', { previous, current: next });
    if (next === 'paused') this.hud.showOverlay('بازی متوقف شد', ['برای ادامه Escape را بزن.']);
    else if (next === 'playing') this.hud.hideOverlay();
  }

  private chooseReward(index: number) {
    if (this.state.phase !== 'reward') return;
    const upgrade = this.pendingRewards[index];
    if (!upgrade || !this.progression.choose(upgrade.id)) return;

    // Consume the draft before changing phase so a second input cannot apply it twice.
    this.pendingRewards = [];
    this.applyProgression();
    this.events.emit('rewardChosen', { id: upgrade.id });
    this.changePhase('playing');
    this.casting.say(`ارتقا دریافت شد: ${upgrade.title}`);
  }

  private applyProgression() {
    const modifiers = this.progression.modifiers;
    const vitals = this.casting.vitals;
    const maxHealth = 100 + modifiers.maxHealthBonus;
    const maxMana = 100 + modifiers.maxManaBonus;
    if (maxHealth > vitals.maxHealth) vitals.increaseMaxHealth(maxHealth - vitals.maxHealth);
    if (maxMana > vitals.maxMana) vitals.increaseMaxMana(maxMana - vitals.maxMana);
    vitals.manaRegen = 18 + modifiers.manaRegenBonus;
    this.casting.spellPowerMultiplier = 1 + modifiers.spellPowerBonus;
    this.player.setMoveSpeedMultiplier(modifiers.moveSpeedMultiplier);
    this.player.setDodgeCooldownMultiplier(modifiers.dodgeCooldownMultiplier);
  }

  private onWaveUpdate(result: { started: number; completed: number }) {
    if (result.started) {
      this.events.emit('waveStarted', { wave: result.started, enemies: this.enemies.activeCount });
    }
    if (result.completed) {
      this.events.emit('waveCompleted', { wave: result.completed });
      if (result.completed % WAVE_CONFIG.rewardEveryWaves === 0) {
        this.pendingRewards = this.progression.offerForWave(result.completed);
        if (this.pendingRewards.length) {
          this.changePhase('reward');
          this.events.emit('rewardOffered', {
            wave: result.completed, choices: this.pendingRewards.map((upgrade) => upgrade.id),
          });
          this.hud.showRewardChoices(this.pendingRewards, (index) => this.chooseReward(index));
        }
      }
    }
  }

  private finishRun() {
    if (this.state.phase !== 'playing') return;
    const wave = this.enemies.waveNumber;
    const defeated = this.enemies.totalDefeated;
    this.saves.recordRun(wave, defeated);
    this.events.emit('playerDefeated', { wave });
    this.changePhase('game-over');
    this.hud.showOverlay('شکست خوردی', [
      `موج نهایی: ${wave}`,
      `دشمنان شکست‌خورده: ${defeated}`,
      `بهترین رکورد: ${this.saves.profile.bestWave}`,
      'برای شروع دوباره R را بزن.',
    ]);
  }

  private restartRun() {
    if (this.state.phase !== 'game-over') return;
    this.state.reset();
    this.pendingRewards = [];
    this.progression.reset(this.createRunSeed());
    this.enemies.reset();
    this.necromancy.reset();
    this.casting.resetRun();
    this.player.respawn();
    this.queue.clear();
    this.performance.reset();
    this.clock.reset();
    this.applyProgression();
    this.events.emit('stateChanged', { previous: 'game-over', current: 'loading' });
    this.changePhase('playing');
  }

  private frame(time: number) {
    if (this.disposed) return;
    const rawDelta = this.last ? Math.max(0, (time - this.last) / 1000) : 0;
    this.last = time;
    const visualDelta = Math.min(rawDelta, ENGINE_CONFIG.maxFrameDeltaSeconds);
    this.camera.zoomBy(this.input.takeWheel());

    if (this.state.simulates) {
      this.performance.recordFrame(rawDelta);
      const pointerValid = this.camera.aim(this.input.pointer, this.aim);
      if (!pointerValid) this.aim.copy(this.player.model.position);
      const tick = this.clock.advance(rawDelta);
      for (let i = 0; i < tick.steps; i++) {
        this.player.update(
          ENGINE_CONFIG.fixedStepSeconds,
          this.camera.yaw,
          this.aim,
          this.casting.playerMovementMultiplier(this.player.position),
          this.casting.playerControlLocked,
        );
        const wave = this.enemies.update(ENGINE_CONFIG.fixedStepSeconds, this.player.model.position, (amount) => {
          if (this.player.hit()) {
            this.casting.vitals.hurt(amount);
            this.events.emit('playerDamaged', { amount, health: this.casting.vitals.health });
          }
        }, this.necromancy.allies, (targetId, amount) => this.necromancy.damageSummon(targetId, amount));
        this.necromancy.update(ENGINE_CONFIG.fixedStepSeconds, this.player.model.position);
        this.onWaveUpdate(wave);
        if (!this.state.simulates) break;
        if (this.casting.update(ENGINE_CONFIG.fixedStepSeconds, this.input, this.queue,
          this.player.model.position, this.aim)) this.player.castTime = 0.15;
        this.physics.step();
        if (this.casting.vitals.health <= 0) {
          this.finishRun();
          break;
        }
      }
      this.player.sync(time / 1000, tick.alpha);
      this.camera.follow(this.player.model.position, this.aim, visualDelta);
      this.orbs.update(time / 1000, this.player.model.position);
    }
    this.hud.stats(this.casting.vitals.health, this.casting.vitals.maxHealth,
      this.casting.vitals.mana, this.casting.vitals.maxMana, this.casting.message);
    this.view.update(this.camera.camera, this.player.model.position, this.aim);
    this.view.renderer.render(this.view.scene, this.camera.camera);
    this.performance.recordRendererInfo(this.view.renderer.info);
    this.hud.performance(this.settings.value.showPerformanceStats ? this.performance.snapshot() : null);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.view.renderer.setAnimationLoop(null);
    removeEventListener('resize', this.resizeHandler);
    this.input.dispose();
    this.events.clear();
    this.queue.clear();
    this.hud.dispose();
    this.necromancy.dispose();
    this.enemies.dispose();
    this.casting.dispose();
    this.physics.dispose();
    this.view.dispose();
  }

  private aim = new THREE.Vector3();
}
