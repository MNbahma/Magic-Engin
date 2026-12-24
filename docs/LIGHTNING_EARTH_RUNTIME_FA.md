# Runtime implementation: Lightning and Earth

Branch: feature/lightning-earth-player-core

This pass implements the two elements' independent first-release behaviours. It does not add new pair recipes or modify the interaction matrix.

## Lightning

- Retains beam delivery and deals double damage to Wet targets.
- A lightning hit stuns an enemy for 0.5 seconds; the 1.5-second shock recovery prevents permanent re-stunning from a sustained beam.
- Stun cancels an enemy's active attack wind-up and prevents it from starting another attack while the stun remains.
- A direct lightning hit can arc to up to two additional hostile enemies.
- Each jump must be within 4.25 metres of the previous target.
- Each successive jump deals 55% of the previous direct-hit base amount before target resistance/status modifiers.
- A target can be hit at most once by one chain pulse.
- Chain selection is deterministic: nearest valid enemy first, then stable ID as a tie-break.
- Neutral training dummies and player-aligned undead are never selected as chain destinations.
- Wet targets retain the 2x lightning damage multiplier.
- Water and ice surfaces conduct lightning to targets standing inside them.
- With Friendly Fire enabled, a player standing in the struck conductive surface takes the existing self-damage and receives a 0.5-second movement/casting stun. The 1.5-second recovery window prevents the stun from refreshing continuously.
- Shock interrupts a sustained player channel.

## Earth

- Direct hits root living enemy targets for 0.65 seconds, stopping movement.
- Frozen targets receive the existing 1.5x earth/metal impact modifier and lose their frozen state.
- A ground cast creates a physical stone barricade with a Rapier collider and applies a 60%-scaled impact burst in a 2.25-metre radius.
- With Friendly Fire enabled, the player caught in that ground impact is rooted for 0.65 seconds. Root blocks walking and dodge but does not prevent spell casting.
- Barricades last 6 seconds and are capped at 8; the oldest wall is removed when the cap is exceeded.
- Reset and disposal remove the colliders and their visual meshes.
- Player shock/root control states are cleared on respawn and run reset.

## Validation

Automated tests cover chain range/count/falloff, hostile-only targeting, Wet amplification, enemy stun timing and attack interruption, player shock cooldown/casting lock, player Earth root, water/ice conductivity, Earth-vs-frozen behaviour, neutral-target filtering, collider cleanup, wall caps and expiry.

Interactive movement/collision playtesting and final balance tuning remain necessary. No new lightning-water, earth-fire, or other pair-combination recipe is introduced in this pass.
