# Runtime implementation: Lightning and Earth

Branch: feature/lightning-earth-runtime

This pass implements the two elements' independent first-release behaviours. It does not add new pair recipes or modify the interaction matrix.

## Lightning

- Retains the existing beam delivery, wet-target damage multiplier and short stun/cooldown behaviour.
- A direct lightning hit can arc to up to two additional hostile enemies.
- Each jump must be within 4.25 metres of the previous target.
- Each successive jump deals 55% of the previous direct-hit base amount before target resistance/status modifiers.
- A target can be hit at most once by one chain pulse.
- Chain selection is deterministic: nearest valid enemy first, then stable ID as a tie-break.
- Neutral training dummies and player-aligned undead are never selected as chain destinations.
- Wet targets retain the existing 2x lightning damage multiplier.
- Lightning touching a water/ice surface retains the existing conductive-surface pathway.

## Earth

- Direct hits apply a 0.65-second movement stagger to living enemy targets.
- Frozen targets receive the existing 1.5x earth/metal impact modifier and lose their frozen state.
- A ground cast creates a physical stone barricade with a Rapier collider and applies a 60%-scaled impact burst in a 2.25-metre radius.
- Barricades last 6 seconds and are capped at 8; the oldest wall is removed when the cap is exceeded.
- Reset and disposal remove the colliders and their visual meshes.

## Validation

Automated tests cover chain range/count/falloff, hostile-only targeting, wet-target amplification, Earth stagger, Earth-vs-frozen behaviour, neutral-target filtering, collider cleanup, wall caps and expiry.

Interactive movement/collision playtesting and final balance tuning remain necessary. No new lightning-water, earth-fire, or other pair-combination recipe is introduced in this pass.
