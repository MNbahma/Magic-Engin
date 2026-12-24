# Runtime implementation: Ice and Wind

Branch: feature/ice-wind-runtime

This pass completes independent first-release runtime behaviour for Ice and Wind. It does not add spell-combination recipes or change the 18-element interaction matrix.

## Ice

- A direct Ice hit freezes a dry hostile target for 1.8 seconds; it also clears Wet and Burning.
- A frozen enemy cannot move or begin/complete an attack wind-up.
- Ice ground contact creates a pale-blue frozen surface with a 1.5-metre base radius and an 8-second lifetime.
- Ice surfaces merge when placed close together and are capped at 8 ice patches. The arena still shares the overall bounded surface-pool capacity.
- A target standing on an ice surface has its freeze contact refreshed briefly; leaving the surface lets the freeze expire.
- The player is also frozen by ice-surface contact. Player movement, dodge and spell casting are disabled while frozen; the state clears after leaving the patch and its short contact timer expires.
- Fire melts an ice surface into ordinary water. Ice does not count as a Wet surface.
- Existing Earth-vs-Frozen damage bonus remains: Earth/Metal hits deal 1.5x damage to frozen targets and consume the Frozen state.

## Wind

- Wind keeps its existing cone/spray delivery and direct profile damage.
- Direct hits, burst casts and sustained cone contact apply an outward horizontal impulse to hostile enemies.
- Base gust speed is 8 metres/second for 0.28 seconds. Spell power scales the impulse up to a 1.25x cap.
- The impulse is calculated from the actual spell origin to the target, rather than always pushing relative to the enemy's current target direction.
- Simultaneous water/wind impulses are vector-combined and speed-clamped; allies are not displaced by player Wind spells.
- The enemy runtime consumes the impulse through its existing Rapier character controller. A short fallback push handles the rare case where the target is exactly at the gust origin.

## Delivery and controls

The existing common CastingSystem pipeline is reused:
- Ice: element key F; projectile and ground-field delivery follow the element profile.
- Wind: element key 4; sustained cone/spray delivery follows the element profile.
- Right mouse places a ground field; the common target, damage, surface and cleanup paths remain in use.

## Acceptance checks

Automated tests cover:
- direct freeze duration on dry targets;
- ice surface creation, contact freeze, melting into water, expiry and capacity;
- Wet/Burning removal on ice contact;
- player movement/casting lock while frozen;
- wind impulse direction, speed, duration and faction filtering;
- invalid/zero-distance wind impulse inputs;
- regression coverage for previous Lightning and Earth behaviours.

Browser/Rapier combat playtesting is still required for final movement feel, collision response and numerical balance.
