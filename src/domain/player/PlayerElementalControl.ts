import { EARTH_RULES, LIGHTNING_RULES } from '../magic/ElementalRules';

/** Player-side hard-control states caused by hostile elemental feedback. */
export class PlayerElementalControl {
  private stunnedFor = 0;
  private rootedFor = 0;
  private shockCooldown = 0;

  get movementLocked() {
    return this.stunnedFor > 0 || this.rootedFor > 0;
  }

  get castingLocked() {
    return this.stunnedFor > 0;
  }

  get stunRemaining() {
    return this.stunnedFor;
  }

  get rootRemaining() {
    return this.rootedFor;
  }

  /** Conductive lightning shocks once, then respects a recovery window. */
  applyLightningShock() {
    if (this.shockCooldown > 0) return false;
    this.stunnedFor = Math.max(this.stunnedFor, LIGHTNING_RULES.stunSeconds);
    this.shockCooldown = LIGHTNING_RULES.stunCooldownSeconds;
    return true;
  }

  /** Earth impact briefly roots the player; it does not prevent spell casting. */
  applyEarthRoot() {
    this.rootedFor = Math.max(this.rootedFor, EARTH_RULES.staggerSeconds);
  }

  update(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.stunnedFor = Math.max(0, this.stunnedFor - dt);
    this.rootedFor = Math.max(0, this.rootedFor - dt);
    this.shockCooldown = Math.max(0, this.shockCooldown - dt);
  }

  reset() {
    this.stunnedFor = 0;
    this.rootedFor = 0;
    this.shockCooldown = 0;
  }
}
