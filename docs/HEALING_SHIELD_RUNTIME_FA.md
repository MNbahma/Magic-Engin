# Runtime implementation: Healing and Shield

Branch: feature/healing-shield-runtime

This pass completes independent first-release runtime behaviour for Healing and Shield. It does not add spell-combination recipes or change the 18-element interaction matrix.

## Healing

- Healing beams restore living undead allies that intersect the beam. The channel rate follows the existing spell heal value, cast power and simulation delta.
- Burst, field and conductive-surface healing restore living undead allies in the affected footprint.
- Healing never damages hostile enemies and never revives defeated summons.
- Healing is capped at each ally's maximum health.
- Self-casts continue to restore player health. Burst healing also scales with the current spell-power progression multiplier.

## Shield

- Shield grants the player a temporary barrier with 24 base damage points and a 5-second lifetime.
- The barrier absorbs incoming damage before health is reduced. Any damage left after the barrier breaks is applied to health in the same hit.
- Recasting refreshes the duration and may restore the barrier, but does not stack beyond the 40-point cap.
- Living undead allies within 3.5 metres also receive a temporary barrier. Hostile enemies and distant allies are not protected.
- Ally barriers absorb damage through the existing summon damage path and expire after their timer reaches zero.
- The player's dome remains visible only while both barrier time and barrier points remain.

## Delivery and controls

The existing common CastingSystem pipeline is reused:
- Healing: element key 9; beam delivery heals allied summons in the beam. The self-cast key T restores the player's health.
- Shield: element key X; self/aim casts grant the player and nearby undead allies a barrier.
- No new spell-combination recipes are added.

## Acceptance checks

Automated tests cover:
- healing bursts and beams, friendly-only target filtering and maximum-health caps;
- barrier absorption, partial overflow into health, time expiry and bounded ally application;
- regression coverage for previous damage and casting resource rules.

Browser/Rapier combat playtesting is still required for final movement feel, collision response and numerical balance.
