# Runtime implementation: Fire and Water

Branch: feature/fire-water-player-core

This pass completes the independent first-release runtime behaviour for Fire and Water. It does not add new spell-combination recipes or change the 18-element interaction matrix.

## Fire

- Direct hits apply a non-stacking burn state: 6 damage/second for 3 seconds (18 scheduled damage).
- Repeated fire contact refreshes the burn timer; it does not add independent burn stacks.
- Fire placed on the ground creates a 4-second ignition patch with a 1.55-metre base radius.
- Nearby patches merge. The runtime retains at most 12 patches.
- Enemies and the player standing in a fire patch are ignited. Burning deals 6 damage/second and surface contact refreshes the non-stacking timer.
- A burning enemy can ignite one nearby dry enemy every 1.2 seconds within 1.35 metres.
- A wet enemy cannot be ignited by that spread. Water or ice impact removes overlapping fire patches.
- Fire melts an ice surface and evaporates temporary water pools; the permanent arena pond remains.
- The current arena has no flammable-material map, so fire does not yet propagate through props or destructible scenery.

## Water

- Direct contact applies 4 seconds of Wet.
- Wet extinguishes Burning and reduces enemy and player walking/sprinting speed to 78% while active. Dodge movement is unchanged.
- Entering a water pool refreshes a short Wet contact state; leaving the pool lets that contact state decay.
- Water pressure pushes enemy targets radially away from the impact point at up to 9.5 metres/second for 0.2 seconds.
- Allies are not displaced by player water spells.
- Ground impact creates a pool that expands to its full radius over 0.45 seconds and lasts 12 seconds.
- The runtime caps water pools at 8, evicting the oldest temporary pool when required. The permanent arena pond is not evicted.
- Wet surfaces remain valid conductors for the existing lightning surface code.

## Delivery and controls

The existing spell delivery pipeline is reused:
- Aim with left mouse: the default Fire and Water profiles are sustained spray/cone channels.
- Right mouse: place a ground field.
- V: burst at the player.
- T: self-cast.
- Fire and Water use their existing element keys (2 and 3).

Projectiles, channels, ground fields, self-casts, target effects and cleanup continue to use the common CastingSystem. This implementation deliberately avoids creating separate input or rendering pipelines for each element.

## Acceptance checks

Automated tests cover:
- exact burn damage and duration;
- water extinguishing and fire/wet priority;
- controlled fire spread and wet-target immunity;
- radial water impulse and ally filtering;
- wet movement scaling;
- fire patch merging, expiry and extinguishing;
- water pool growth, expiry and capacity;
- shared fire/water surface-contact priority and Wet immunity to fire patches;
- player movement scaling while Wet;
- invalid impulse inputs.

Browser/Rapier combat playtesting is still required for final movement feel, collision behaviour and numerical balance.
