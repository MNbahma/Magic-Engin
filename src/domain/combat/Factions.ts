/** Team identity shared by combat rules. Presentation and physics never infer allegiance. */
export type Faction = 'player' | 'enemy' | 'undead' | 'neutral';

/** True when the source faction is allowed to treat the target as hostile. */
export function areHostile(source: Faction, target: Faction): boolean {
  if (source === target || source === 'neutral' || target === 'neutral') return false;
  if (source === 'enemy') return target === 'player' || target === 'undead';
  return (source === 'player' || source === 'undead') && target === 'enemy';
}

/** Player-controlled summons are allies of the player, but remain distinct for spell filtering. */
export function areAllied(a: Faction, b: Faction): boolean {
  return !areHostile(a, b) && a !== 'neutral' && b !== 'neutral';
}
