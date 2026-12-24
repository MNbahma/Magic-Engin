export type WavePhase = 'intermission' | 'active';

/**
 * Pure wave-lifecycle state machine.
 * Time only advances when the caller advances it, so pause/reward phases freeze naturally.
 */
export class WaveCycle {
  private currentWave = 0;
  private currentPhase: WavePhase = 'intermission';
  private remaining: number;
  private readonly intermissionDuration: number;

  constructor(intermissionSeconds: number) {
    this.intermissionDuration = Number.isFinite(intermissionSeconds)
      ? Math.max(0, intermissionSeconds)
      : 0;
    this.remaining = this.intermissionDuration;
  }

  get wave() { return this.currentWave; }
  get phase() { return this.currentPhase; }
  get intermissionRemaining() { return this.currentPhase === 'intermission' ? this.remaining : 0; }

  /** Returns true when the intermission has elapsed and a wave may be spawned. */
  advanceIntermission(dt: number) {
    if (this.currentPhase !== 'intermission') return false;
    if (Number.isFinite(dt) && dt > 0) this.remaining = Math.max(0, this.remaining - dt);
    return this.remaining <= 0;
  }

  /** Starts exactly one wave, and only after its intermission has elapsed. */
  startNextWave() {
    if (this.currentPhase !== 'intermission' || this.remaining > 0) return 0;
    this.currentWave += 1;
    this.currentPhase = 'active';
    this.remaining = 0;
    return this.currentWave;
  }

  /** Completes the active wave only after every tracked enemy has been removed. */
  completeWave(activeEnemies: number) {
    if (this.currentPhase !== 'active' || !Number.isFinite(activeEnemies) || activeEnemies !== 0) return 0;
    this.currentPhase = 'intermission';
    this.remaining = this.intermissionDuration;
    return this.currentWave;
  }

  /** Used when the spawn area cannot provide any valid spawn locations. */
  retryAfter(seconds: number) {
    if (this.currentPhase !== 'intermission') return false;
    this.remaining = Number.isFinite(seconds) ? Math.max(0, seconds) : this.intermissionDuration;
    return true;
  }

  reset() {
    this.currentWave = 0;
    this.currentPhase = 'intermission';
    this.remaining = this.intermissionDuration;
  }
}
