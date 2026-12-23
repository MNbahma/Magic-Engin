/** Centralised runtime limits. Balance values remain provisional. */
export const ENGINE_CONFIG = {
  fixedStepSeconds: 1 / 60,
  maxFrameDeltaSeconds: 0.1,
  maxCatchUpSteps: 5,
  maxPixelRatio: 1.75,
  performanceSampleCount: 120,
} as const;

export const PLAYER_CONFIG = {
  walkSpeed: 5.5,
  sprintSpeed: 9,
  acceleration: 50,
  hitInvulnerabilitySeconds: 0.65,
  dodgeSpeed: 18,
} as const;

export const WAVE_CONFIG = {
  intermissionSeconds: 2.5,
  maxEnemiesPerWave: 12,
  rewardEveryWaves: 2,
} as const;
