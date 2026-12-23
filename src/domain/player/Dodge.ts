const DURATION = 0.22;
const COOLDOWN = 0.8;

export class Dodge {
  private left = 0;
  private wait = 0;
  private cooldownMultiplier = 1;
  direction = { x: 0, z: 0 };

  get active() { return this.left > 0; }
  get progress() { return 1 - this.left / DURATION; }

  setCooldownMultiplier(value: number) {
    this.cooldownMultiplier = Number.isFinite(value) ? Math.min(1, Math.max(0.65, value)) : 1;
  }

  start(x: number, z: number) {
    const length = Math.hypot(x, z);
    if (this.wait > 0 || !Number.isFinite(length) || length < 1e-8) return false;
    this.direction = { x: x / length, z: z / length };
    this.left = DURATION;
    this.wait = COOLDOWN * this.cooldownMultiplier;
    return true;
  }

  update(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.left = Math.max(0, this.left - dt);
    this.wait = Math.max(0, this.wait - dt);
  }

  reset() {
    this.left = 0;
    this.wait = 0;
    this.direction = { x: 0, z: 0 };
    this.cooldownMultiplier = 1;
  }
}
