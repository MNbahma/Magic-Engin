/**
 * Framework-independent timed status ledger.
 *
 * Bleeding uses independent, non-refreshing layers. Damage is integrated over elapsed
 * simulation time, so the total damage does not depend on frame rate or tick frequency.
 */
export interface BleedingLayer {
  remaining: number;
  damagePerSecond: number;
  sourceId: number | null;
}

export const BLEEDING_RULES = {
  damagePerSecond: 2,
  durationSeconds: 4,
  maximumStacks: 3,
} as const;

export class StatusEffectLedger {
  private readonly bleeding = new Map<number, BleedingLayer[]>();

  applyBleeding(targetId: number, sourceId: number | null = null): boolean {
    if (!Number.isSafeInteger(targetId)) return false;
    const layers = this.bleeding.get(targetId) ?? [];
    if (layers.length >= BLEEDING_RULES.maximumStacks) return false;
    layers.push({
      remaining: BLEEDING_RULES.durationSeconds,
      damagePerSecond: BLEEDING_RULES.damagePerSecond,
      sourceId: Number.isSafeInteger(sourceId) ? sourceId : null,
    });
    this.bleeding.set(targetId, layers);
    return true;
  }

  getBleedingStacks(targetId: number): number {
    return this.bleeding.get(targetId)?.length ?? 0;
  }

  getBleedingLayers(targetId: number): readonly BleedingLayer[] {
    return (this.bleeding.get(targetId) ?? []).map((layer) => ({ ...layer }));
  }

  /**
   * Converts the oldest layer's remaining scheduled damage into immediate damage.
   * Returns zero when no layer exists. The consumed layer is removed exactly once.
   */
  consumeOldestBleeding(targetId: number): number {
    const layers = this.bleeding.get(targetId);
    if (!layers?.length) return 0;
    const [layer] = layers.splice(0, 1);
    if (!layers.length) this.bleeding.delete(targetId);
    return Math.max(0, layer.damagePerSecond * layer.remaining);
  }

  /**
   * Advances every active layer and reports its damage. Returning false from onDamage
   * means the target is no longer valid and all its remaining layers are discarded.
   */
  advance(dt: number, onDamage: (targetId: number, amount: number, layer: BleedingLayer) => boolean | void) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    for (const [targetId, layers] of [...this.bleeding.entries()]) {
      for (let index = layers.length - 1; index >= 0; index--) {
        const layer = layers[index];
        const elapsed = Math.min(dt, layer.remaining);
        const amount = layer.damagePerSecond * elapsed;
        if (amount > 0 && onDamage(targetId, amount, { ...layer }) === false) {
          this.bleeding.delete(targetId);
          break;
        }
        // A callback may remove the target while damage is being applied.
        if (this.bleeding.get(targetId) !== layers) break;
        layer.remaining = Math.max(0, layer.remaining - dt);
        if (layer.remaining <= 1e-9) layers.splice(index, 1);
      }
      if (this.bleeding.get(targetId) === layers && !layers.length) this.bleeding.delete(targetId);
    }
  }

  removeTarget(targetId: number) {
    this.bleeding.delete(targetId);
  }

  clear() {
    this.bleeding.clear();
  }

  get targetCount() {
    return this.bleeding.size;
  }
}
