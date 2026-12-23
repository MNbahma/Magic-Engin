/** Pure casting rules, kept apart from rendering. All numbers are provisional. */
export class Vitals {
  health = 100;
  mana = 100;
  shield = 0;

  update(dt: number, channeling: boolean) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (!channeling) this.mana = Math.min(100, this.mana + 18 * dt);
    this.shield = Math.max(0, this.shield - dt);
  }
  spend(amount: number) {
    if (!Number.isFinite(amount) || amount < 0 || this.mana < amount) return false;
    this.mana -= amount;
    return true;
  }
  heal(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.health = Math.min(100, this.health + amount);
  }
  hurt(amount: number) {
    if (!Number.isFinite(amount) || amount <= 0 || this.shield > 0) return;
    this.health = Math.max(0, this.health - amount);
  }
}

export const backlashChance = (stability: number) =>
  Number.isFinite(stability) ? Math.max(0, 0.6 - Math.min(1, Math.max(0, stability))) : 0.6;

/** Seeded, so a run can be replayed. */
export function makeRandom(seed: number) {
  let state = Math.trunc(Math.abs(Number.isFinite(seed) ? seed : 1)) % 2147483647;
  if (state === 0) state = 1;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

export function blend(colors: string[]) {
  if (!colors.length) return 0xffffff;
  const mix = [1, 3, 5].map((at) =>
    Math.round(colors.reduce((sum, c) => sum + parseInt(c.slice(at, at + 2), 16), 0) / colors.length));
  return (mix[0] << 16) | (mix[1] << 8) | mix[2];
}
