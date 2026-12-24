import { EARTH_RULES, LIGHTNING_RULES } from '../magic/ElementalRules';
import { ICE_RULES } from '../magic/interactions';

/** Player-side hard-control states caused by hostile elemental feedback. */
export class PlayerElementalControl {
  private stunnedFor = 0;
  private rootedFor = 0;
  private shockCooldown = 0;
  private frozenFor = 0;

  get movementLocked() {
    return this.stunnedFor > 0 || this.rootedFor > 0 || this.frozenFor > 0;
  }

  get castingLocked() {
    return this.stunnedFor > 0 || this.frozenFor > 0;
  }

  get stunRemaining() {
    return this.stunnedFor;
  }

  get rootRemaining() {
    return this.rootedFor;
  }

  get freezeRemaining() {
    return this.frozenFor;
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

  /** Ice briefly freezes the player, preventing both movement and casting. */
  applyIceFreeze(seconds: number = ICE_RULES.freezeDurationSeconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    this.frozenFor = Math.max(this.frozenFor, seconds);
  }

  update(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.stunnedFor = Math.max(0, this.stunnedFor - dt);
    this.rootedFor = Math.max(0, this.rootedFor - dt);
    this.shockCooldown = Math.max(0, this.shockCooldown - dt);
    this.frozenFor = Math.max(0, this.frozenFor - dt);
  }

  reset() {
    this.stunnedFor = 0;
    this.rootedFor = 0;
    this.shockCooldown = 0;
    this.frozenFor = 0;
  }
}
