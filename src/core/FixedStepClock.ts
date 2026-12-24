import { ENGINE_CONFIG } from './GameConfig';

export interface FixedStepResult {
  steps: number;
  alpha: number;
  acceptedDelta: number;
  droppedDelta: number;
}

/** Converts variable render-frame time into bounded fixed simulation steps. */
export class FixedStepClock {
  private accumulator = 0;

  constructor(
    readonly stepSeconds = ENGINE_CONFIG.fixedStepSeconds,
    readonly maxFrameDelta = ENGINE_CONFIG.maxFrameDeltaSeconds,
    readonly maxSteps = ENGINE_CONFIG.maxCatchUpSteps,
  ) {
    if (!(stepSeconds > 0) || !(maxFrameDelta > 0) || !Number.isInteger(maxSteps) || maxSteps < 1) {
      throw new RangeError('Invalid fixed-step clock configuration');
    }
  }

  advance(deltaSeconds: number): FixedStepResult {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
      return { steps: 0, alpha: this.accumulator / this.stepSeconds, acceptedDelta: 0, droppedDelta: 0 };
    }
    const acceptedDelta = Math.min(deltaSeconds, this.maxFrameDelta);
    let droppedDelta = Math.max(0, deltaSeconds - acceptedDelta);
    this.accumulator += acceptedDelta;
    let steps = Math.floor(this.accumulator / this.stepSeconds);
    if (steps > this.maxSteps) {
      const droppedSteps = steps - this.maxSteps;
      droppedDelta += droppedSteps * this.stepSeconds;
      this.accumulator -= droppedSteps * this.stepSeconds;
      steps = this.maxSteps;
    }
    this.accumulator -= steps * this.stepSeconds;
    this.accumulator = Math.max(0, this.accumulator);
    return {
      steps,
      alpha: Math.min(1, this.accumulator / this.stepSeconds),
      acceptedDelta,
      droppedDelta,
    };
  }

  reset() {
    this.accumulator = 0;
  }
}
