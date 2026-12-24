# Core Gameplay Loop — Runebound

**Status:** Design target for implementation and playtesting  
**Scope:** Core run structure, encounter pacing, enemy pressure, rewards, and run outcomes  
**Explicitly out of scope:** Designing or balancing the 18 elemental powers, visual/audio production, and the full Stage 9 UI

## 1. Product direction

Runebound should first ship as a **wave-based arena roguelite** built around active movement and spell crafting.

A run should have:
- A clear beginning and onboarding encounter.
- A readable rise in pressure and enemy variety.
- A small number of meaningful build decisions during the run.
- A decisive win condition and a defeat condition.
- A run summary that makes the result understandable.

### Recommended first-release structure

Use a **10-wave run with a final boss on Wave 10**. Keep an endless-survival mode as a later variant rather than making it the only mode.

Why this direction:
- The current project already has waves, periodic rewards, run statistics, and a Victory phase in its state model.
- A finite run gives the player a concrete objective and gives difficulty tuning a bounded target.
- An endless mode can reuse the same combat and wave systems after the finite loop is stable.

This is a product recommendation, not a claim that the current build already supports ten balanced waves or a boss.

## 2. The four nested loops

### Moment-to-moment loop

1. Read enemy positions, attack tells, and immediate danger.
2. Move, sprint, dodge, or reposition to create a useful angle or distance.
3. Compose a spell using the existing element queue.
4. Choose an existing delivery mode and target.
5. Cast, manage mana/channel commitment, and observe the result.
6. Reposition while enemies recover or new threats enter.

The player's main skill expression should come from **positioning, timing, spell construction, and delivery choice**. Do not solve weak encounter design by simply increasing enemy health.

### Encounter loop

An encounter should create a tactical problem, not merely put more health bars in the arena.

Enemy roles should remain legible:
- **Melee pressure:** forces movement and punishes staying still.
- **Ranged pressure:** makes open space unsafe and encourages line-of-sight management.
- **Heavy pressure:** controls space through slower, more threatening attacks and forces deliberate dodging.

A mixed encounter should make the player prioritize threats. The roles must complement one another rather than behave as three differently sized versions of the same chaser.

### Wave loop

1. Wave announcement and a short spawn/readability beat.
2. Enemies enter from valid locations around the arena.
3. Combat continues until the wave's active enemies are defeated.
4. The player gets a brief regroup period.
5. On reward waves, the player selects one upgrade before continuing.

A wave is complete only when enemies are actually defeated or explicitly removed by a defined encounter rule. Death-fade visuals must not create ambiguous states in which the HUD says the wave is clear while combat targets remain active.

### Run loop

- Waves 1–2: teach the basic combat rhythm using the existing enemy roles.
- Waves 3–4: combine roles so target priority and movement matter.
- Waves 5–6: introduce a stronger encounter pattern or elite variant; do not rely only on larger numbers.
- Waves 7–8: test whether the player's chosen build can handle overlapping pressures.
- Wave 9: pre-boss endurance encounter that tests resource management.
- Wave 10: final boss encounter; defeating it triggers Victory.
- At any point, player defeat triggers Game Over and a run summary.

The exact enemy counts, health values, spawn timing, and boss design must be tuned through playtesting. The outline above defines pacing intent, not final balance numbers.

## 3. Between-wave decisions

Keep the existing reward cadence as the starting point: offer an upgrade after Waves 2, 4, 6, and 8.

The reward screen should:
- Pause active combat completely.
- Present three distinct, eligible choices.
- Explain the practical effect of each choice in plain language.
- Allow exactly one selection, then continue the run.
- Avoid offering capped or otherwise invalid upgrades.

The current five stat-focused upgrades are enough to test the selection flow, but not enough for a satisfying long-term build system. Before adding many upgrades, make choices meaningfully different: immediate survival, resource economy, mobility, and spell-output specialization should have different benefits and costs. Do not implement arbitrary permanent power inflation as a substitute for run choices.

Offer generation should not follow a visibly repeating fixed cycle. It should be deterministic under a test seed, but varied and constrained by eligibility, caps, and recent picks.

## 4. Difficulty curve

The current composition cap and static enemy stats create a plateau after the early waves. The next implementation must remove that plateau without creating an unreadable crowd.

Use a wave-threat budget rather than unbounded enemy-count growth:
- Keep a hard cap on concurrent enemies for performance and readability.
- Increase threat through composition, encounter patterns, elite modifiers, and carefully bounded stat changes.
- Introduce pressure changes gradually; each new threat must be telegraphed and counterplay must exist.
- Avoid scaling health, damage, and speed together at the same rate.
- Preserve distinct enemy roles at later waves.

The director should choose a valid composition from a threat budget. It should not simply multiply every enemy stat by the wave number.

## 5. Run outcomes and persistence

A run must finish in one of two clear ways:

**Victory**
- Triggered by defeating the Wave 10 boss.
- Shows the run result and offers a clean return/restart path.
- Records completed runs and relevant best-run statistics.

**Defeat**
- Triggered when player health reaches zero.
- Shows the wave reached, enemies defeated, and best result.
- Offers a clean restart path.

For the first release, persistent progression should primarily unlock options or variety, not grant large permanent damage/health bonuses. A new player should not be structurally weaker because they have not already grinded previous runs. Existing save fields should either affect a deliberate progression feature or be removed; writing unlock IDs that are never read is not meaningful progression.

## 6. Combat correctness is a prerequisite

Before tuning the difficulty curve, separate damage and healing semantics.

A confirmed bug in target effects was fixed on this branch:
- Channel and burst damage now use the spell's damage component only; player healing is not subtracted from enemy damage.
- The target-damage boundary rejects zero and negative values, so it cannot accidentally heal an enemy.
- Regression tests cover mixed damage/healing spells, healing-only bursts, and channel damage.

Keep the semantic boundary explicit as the system grows:
- Damage is a non-negative damage operation.
- Healing is a separate operation with explicit target eligibility.
- A damage effect must never become healing because arithmetic produced a negative number.
- Friendly-fire and team rules must be applied consistently to direct hits, channels, bursts, and surface effects.

The current tests cover the confirmed regression. Add player, enemy, and practice-target integration cases before balancing combat.

## 7. Technical implementation order

Implement the loop in this order so each layer has a testable purpose:

1. **Combat semantics (initial fix complete):** separate target damage from player healing and add regression tests; expand to integration cases.
2. **Wave lifecycle:** make spawn, active combat, clear, regroup, reward, and next-wave transitions explicit.
3. **Run completion:** implement the Wave 10 boss completion path and make the existing Victory phase reachable; keep defeat/restart reliable.
4. **Difficulty director (first pass complete):** replace the post-Wave-6 composition plateau with rotating late-wave profiles and bounded, separate stat scaling. A full threat-budget model and balance playtests remain.
5. **Enemy roles:** improve role-specific behavior and encounter composition before adding many new enemy types.
6. **Reward draft:** remove the predictable cycle, validate choices, and add tests for caps and selection.
7. **Persistence:** make saved progression purposeful and verify it survives reloads.
8. **Browser integration:** test actual Rapier/browser behavior for movement, attacks, wave completion, rewards, victory, defeat, and restart.

Do not start Stage 8 production polish until these flows are stable. Do not begin the 18-power design as part of this work.

## 8. Acceptance criteria

The core loop is ready for content expansion only when all of the following are true:

- A new player can start a run, understand the immediate objective, and reach the first wave without unexplained state changes.
- The player can complete a wave, receive the correct intermission/reward flow, and start the next wave reliably.
- Reward options are valid, non-repeating where practical, and selectable exactly once.
- Difficulty continues to evolve after Wave 6 without relying on uncontrolled enemy counts or blanket stat inflation.
- Enemy roles create different movement and targeting decisions.
- Healing effects cannot accidentally heal enemies; damage/healing behavior is covered by regression tests.
- Defeat and victory both lead to complete, restartable result flows.
- Browser/Rapier integration tests cover the full run path; unit tests and a successful build alone are not treated as proof of in-browser gameplay quality.

## 9. Playtest measurements

Do not lock final numbers from code inspection alone. During playtests, record at minimum:
- Time to clear each wave.
- Player damage taken per wave.
- Player deaths and wave reached.
- Time spent stationary versus moving/dodging.
- Spell casts and mana starvation frequency.
- Reward choices and whether the selected upgrade changed play behavior.

Use these measurements to tune enemy count, health, damage, wave duration, and reward strength. The goal is rising pressure with viable counterplay, not simply longer fights.

## 10. Implementation progress

The following first-pass core fixes are recorded on the `design/core-gameplay-loop` branch:

- **Damage/healing regression:** channel and burst target damage no longer subtract the player's healing amount; non-positive values are rejected at the target-damage boundary. Regression tests cover mixed damage/healing, healing-only bursts, and channel damage.
- **Explicit wave lifecycle:** `WaveCycle` now owns the opening intermission, active-wave state, completion, full post-wave intermission, retry delay after failed spawning, and reset. `EnemySystem` delegates wave transitions to it rather than maintaining separate wave/wait/active flags.
- **Lifecycle tests:** cover initial delay, single-start behavior, completion only after enemies are gone, full intermission after clear, retry delays, invalid frame deltas, and reset.
- **Late-wave difficulty:** Waves 7–10 rotate four distinct melee/ranged/heavy compositions under the same concurrency cap. Enemy HP, damage, and speed now scale at separate bounded rates beginning after Wave 3; all values remain provisional pending playtests.
- **Allocation safety:** fractional compositions are rounded to the hard cap, including smaller caps, so wave generation cannot accidentally exceed the configured concurrency limit.
- **Reward drafts:** offers now use a seeded PRNG, present up to three unique eligible upgrades, gently favour less-developed upgrades, and guarantee at least one choice not present in the immediately previous draft whenever an alternative exists. Repeated calls for the same wave return the same active draft; an already-consumed wave cannot produce another draft.
- **Reward selection integrity:** only an upgrade in the active draft can be chosen, and the draft is consumed after one successful selection. Capped upgrades are excluded. Both keyboard shortcuts and clickable buttons select a reward; the game phase guard prevents stale or double inputs from applying it twice.
- **Run-only reward semantics:** chosen run upgrades are no longer written as permanent unlocks when no meta-progression system consumes those records. The current five upgrades remain run-scoped; permanent unlocks are a separate future feature.
- **Reward test coverage:** tests cover seeded repeatability, variation between seeds and drafts, eligible choices, caps, one-time selection, reset behavior, and the effects applied by each current upgrade.

This does **not** yet implement the final boss, ten-wave victory condition, threat-budget scaling, elite encounters, or browser/Rapier end-to-end coverage. Those remain explicit work items; a passing unit-test/build pipeline is not a substitute for in-browser playtesting.
