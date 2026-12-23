import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../src/core/EventBus';
import { GameState } from '../src/application/GameState';
import { FixedStepClock } from '../src/core/FixedStepClock';
import { SettingsStore, type StorageLike } from '../src/infrastructure/persistence/SettingsStore';
import { SaveSystem } from '../src/infrastructure/persistence/SaveSystem';
import { PerformanceMonitor } from '../src/infrastructure/diagnostics/PerformanceMonitor';

class MemoryStorage implements StorageLike {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

test('event bus supports unsubscribe, once and listener snapshots', () => {
  interface Events { pulse: { value: number } }
  const bus = new EventBus<Events>();
  const received: number[] = [];
  const remove = bus.on('pulse', ({ value }) => received.push(value));
  bus.once('pulse', ({ value }) => received.push(value * 10));
  bus.emit('pulse', { value: 2 });
  bus.emit('pulse', { value: 3 });
  remove();
  assert.deepEqual(received, [2, 20, 3]);
  assert.equal(bus.listenerCount('pulse'), 0);
});

test('game state accepts only legal transitions', () => {
  const state = new GameState();
  assert.equal(state.simulates, false);
  state.transition('playing');
  assert.equal(state.simulates, true);
  state.transition('paused');
  assert.equal(state.simulates, false);
  assert.throws(() => state.transition('reward'), /Invalid game-state transition/);
  state.transition('playing');
  state.transition('game-over');
  state.reset();
  assert.equal(state.phase, 'loading');
});

test('fixed-step clock clamps long frames and caps catch-up work', () => {
  const clock = new FixedStepClock(1 / 60, 0.1, 5);
  const regular = clock.advance(1 / 60);
  assert.equal(regular.steps, 1);
  assert.ok(regular.alpha < 0.001);
  const overloaded = clock.advance(0.5);
  assert.equal(overloaded.steps, 5);
  assert.ok(overloaded.droppedDelta > 0.3);
  assert.ok(overloaded.alpha >= 0 && overloaded.alpha < 1);
  assert.equal(clock.advance(Number.NaN).steps, 0);
});

test('settings are validated, clamped and persisted with a version', () => {
  const storage = new MemoryStorage();
  const settings = new SettingsStore(storage);
  settings.update({ friendlyFire: false, masterVolume: 4, sfxVolume: -2, maxPixelRatio: 9 });
  assert.equal(settings.value.friendlyFire, false);
  assert.equal(settings.value.masterVolume, 1);
  assert.equal(settings.value.sfxVolume, 0);
  assert.equal(settings.value.maxPixelRatio, 2);
  const restored = new SettingsStore(storage);
  assert.equal(restored.value.friendlyFire, false);
  assert.equal(restored.value.masterVolume, 1);
  settings.reset();
  assert.equal(new SettingsStore(storage).value.friendlyFire, true);
});

test('profile save survives reload and ignores corrupt content', () => {
  const storage = new MemoryStorage();
  const profile = new SaveSystem(storage);
  profile.recordRun(4, 12);
  profile.recordRun(2, 5);
  profile.unlock('focused-casting');
  const restored = new SaveSystem(storage);
  assert.equal(restored.profile.bestWave, 4);
  assert.equal(restored.profile.totalRuns, 2);
  assert.equal(restored.profile.totalEnemiesDefeated, 17);
  assert.deepEqual(restored.profile.unlockedUpgrades, ['focused-casting']);
  storage.setItem('runebound.profile.v1', '{broken');
  assert.equal(new SaveSystem(storage).profile.bestWave, 0);
});

test('performance monitor reports rolling frame timing without storing invalid samples', () => {
  const monitor = new PerformanceMonitor(3);
  monitor.recordFrame(1 / 60);
  monitor.recordFrame(Number.NaN);
  monitor.recordFrame(1 / 30);
  const stats = monitor.snapshot();
  assert.equal(stats.samples, 2);
  assert.ok(stats.fps > 0);
  assert.ok(stats.worstFrameMs >= 33);
  monitor.reset();
  assert.equal(monitor.snapshot().samples, 0);
});
