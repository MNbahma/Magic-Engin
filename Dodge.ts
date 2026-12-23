const DURATION = 0.22;
const COOLDOWN = 0.8;

export class Dodge {
  private left = 0;
  private wait = 0;
  direction = { x: 0, z: 0 };

  get active() { return this.left > 0; }
  get progress() { return 1 - this.left / DURATION; }

  start(x: number, z: number) {
    if (this.wait > 0) return false;
    this.direction = { x, z };
    this.left = DURATION;
    this.wait = COOLDOWN;
    return true;
  }

  update(dt: number) {
    this.left = Math.max(0, this.left - dt);
    this.wait = Math.max(0, this.wait - dt);
  }
}
