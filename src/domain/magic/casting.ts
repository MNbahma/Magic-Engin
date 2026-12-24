import { absorbBarrierDamage, applyHitPointDelta, resolveDamage } from '../combat/DamageSystem';

/** Pure casting rules. Balance values are intentionally centralised and provisional. */
export class Vitals {
  health = 100;
  mana = 100;
  /** Remaining lifetime of the active barrier. */
  shield = 0;
  /** Damage points remaining on the barrier. */
  barrier = 0;
  maxBarrier = 40;
  maxHealth = 100;
  maxMana = 100;
  manaRegen = 18;

  update(dt: number, channeling: boolean) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (!channeling) this.mana = Math.min(this.maxMana, this.mana + this.manaRegen * dt);
    this.shield = Math.max(0, this.shield - dt);
    if (this.shield <= 0) this.barrier = 0;
  }
  spend(amount: number) {
    if (!Number.isFinite(amount) || amount < 0 || this.mana < amount) return false;
    this.mana -= amount;
    return true;
  }
  heal(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.health = applyHitPointDelta(this.health, this.maxHealth, -amount).value;
  }
  /** Grants or refreshes a bounded barrier; recasting never stacks beyond the stronger value. */
  grantShield(points: number, duration: number) {
    if (!Number.isFinite(points) || points <= 0 || !Number.isFinite(duration) || duration <= 0) return;
    this.barrier = Math.min(this.maxBarrier, Math.max(this.barrier, points));
    this.shield = Math.max(this.shield, duration);
  }
  hurt(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const incoming = resolveDamage({ amount });
    const absorbed = this.shield > 0
      ? absorbBarrierDamage(this.barrier, incoming)
      : absorbBarrierDamage(0, incoming);
    this.barrier = absorbed.barrier;
    if (absorbed.remainingDamage > 0) {
      this.health = applyHitPointDelta(this.health, this.maxHealth, absorbed.remainingDamage).value;
    }
  }
  increaseMaxHealth(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.maxHealth += amount;
    this.heal(amount);
  }
  increaseMaxMana(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.maxMana += amount;
    this.mana = Math.min(this.maxMana, this.mana + amount);
  }
  reset() {
    this.health = this.maxHealth;
    this.mana = this.maxMana;
    this.shield = 0;
    this.barrier = 0;
  }
}

export const backlashChance = (stability: number) =>
  Number.isFinite(stability) ? Math.max(0, 0.6 - Math.min(1, Math.max(0, stability))) : 0.6;

export function makeRandom(seed: number) {
  let state = Math.trunc(Math.abs(Number.isFinite(seed) ? seed : 1)) % 2147483647;
  if (state === 0) state = 1;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

export function blend(colors: string[]) {
  if (!colors.length) return 0xffffff;
  const mix = [1, 3, 5].map((at) =>
    Math.round(colors.reduce((sum, color) => sum + parseInt(color.slice(at, at + 2), 16), 0) / colors.length));
  return (mix[0] << 16) | (mix[1] << 8) | mix[2];
}
