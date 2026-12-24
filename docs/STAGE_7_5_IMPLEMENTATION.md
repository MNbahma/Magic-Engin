# Stage 7.5 — Engine and Gameplay Hardening

This stage is the engineering gate between the core prototype and the visual/audio production stage. It prioritises deterministic behaviour, explicit game flow, testability and predictable resource lifetime.

## Substage implementation map

| Substage | Focus | Current result |
|---|---|---|
| 7.5.1 | Full engine audit and dependency map | **Partial.** Source boundaries and concrete risks were reviewed; a file-by-file dependency diagram and full defect inventory remain. |
| 7.5.2 | Game-state architecture | **Implemented baseline.** Loading, playing, paused, reward, game-over and victory phases have guarded transitions. A victory condition is intentionally not defined yet because the current mode is endless survival. |
| 7.5.3 | Time and game loop | **Implemented baseline.** 60 Hz fixed-step clock, frame-delta clamp and catch-up-step cap. |
| 7.5.4 | Object lifetime and cleanup | **Partial.** Input listeners, temporary surface materials, walls, enemy materials, pooled spell orbs, physics world and renderer have cleanup paths. A full multi-wave memory soak test remains. |
| 7.5.5 | Input and camera | **Partial.** Focus-loss clearing, listener disposal, phase-aware input, quality caps and existing aim fallback are covered. Controller/touch remapping remains deferred. |
| 7.5.6 | Player movement | **Partial.** Config centralisation, invulnerability window, dodge cooldown modifiers and run resets are implemented. Collision edge cases still need browser playtesting. |
| 7.5.7 | Physics and collision | **Partial.** Validated raycasts, removable wall colliders and conservative spawn-clearance checks are implemented. Collision-layer policy and broad overlap tests remain. |
| 7.5.8 | Interactive environment | **Partial.** Water/ice reset, temporary wall cleanup and physics removal are implemented. Wider surface-combination coverage remains. |
| 7.5.9 | Damage pipeline | **Implemented baseline.** Shared damage resolution and hit-point delta helpers are used for player vitals and spell targets; enemy damage/defeat and player damage events are emitted. |
| 7.5.10 | Player defence and survival | **Implemented baseline.** Health, mana, shield duration, healing, damage, dodge immunity and post-hit invulnerability are represented. Tuning and combat QA remain. |
| 7.5.11 | Spell pipeline | **Partial.** Spell events, spell-power modifiers, target events and effect cleanup are connected. Delivery modes and obstruction need full automated/in-browser coverage. |
| 7.5.12 | Element interaction rules | **Implemented baseline.** Status priority is explicit; a generated 18×18 pair matrix reports compatibility, status outcomes and water/ice surface reactions. Tests verify coverage and pair symmetry. Sequential three-to-five-element status/surface edge cases still need broader coverage. |
| 7.5.13 | Enemy AI | **Partial.** Three existing archetypes retain their state machine; ranged attacks check line of sight and projectiles are capped. Pathfinding, crowd separation and advanced reactions remain. |
| 7.5.14 | Wave director | **Partial.** Explicit start/complete signals, intermission, spawn-clearance checks and deterministic proportional enemy composition under the cap are implemented. Difficulty curves, elite/boss encounters and encounter testing remain. |
| 7.5.15 | Player progression | **Implemented baseline.** Deterministic three-choice rewards, bounded upgrade levels and applied run modifiers are implemented every configured number of waves. Balance testing remains. |
| 7.5.16 | Events, configuration and saves | **Implemented baseline.** Typed event bus, central runtime configuration, quality/friendly-fire settings and versioned player-profile storage are connected. Audio settings will become active with the audio stage. |
| 7.5.17 | Automated and integrated tests | **Partial.** Added focused tests for state, timing, events, settings, saves, damage, progression and performance. Browser/Rapier integration and long-run soak tests remain. |
| 7.5.18 | Performance and stability | **Partial.** Rolling frame timing, FPS, draw calls, triangles, geometry/texture counts and quality presets are exposed. Real-device profiling and memory-stability thresholds remain. |

## Implemented in this pass

- Added `EventBus`, typed `GameEvents`, `GameState`, `FixedStepClock`, `GameConfig`, `SettingsStore`, `SaveSystem`, `PerformanceMonitor`, `DamageSystem` and `ProgressionSystem`.
- Reworked `Game` to pause/resume, enter reward selection, handle defeat and restart explicitly.
- Added wave start/completion events and selectable rewards after configured wave intervals.
- Added persistent friendly-fire settings, quality presets, F3 performance overlay and versioned best-wave/run statistics.
- Added an invulnerability interval after a valid player hit and bounded fixed-step catch-up.
- Added deterministic enemy spawn attempts that query nearby physical obstructions.
- Added explicit elemental status priority and tests for compound status inputs.
- Added resource cleanup for input listeners, temporary surfaces, walls, enemy materials, spell pools, Rapier world and renderer.
- Added target and spell events for later visual/audio subscribers.
- Added focused tests for the new pure systems and expanded the existing spell/interaction tests.

## Remaining work before Stage 8

- Finish the full dependency diagram and a file-by-file audit; classify findings by severity.
- Add a browser integration harness that boots Rapier and executes a complete wave.
- Add tests for spawn positions, wall/character interactions, projectile obstruction and every spell delivery mode.
- Expand pairwise matrix coverage into sequential three-to-five-element status and surface sequences, including repeated effects and timing interactions.
- Improve obstacle-aware pathfinding and define elite/boss patterns. Basic local crowd separation and melee/ranged line-of-sight checks are implemented.
- Tune wave curves, upgrade caps, damage, mana economy and defensive windows with repeatable play sessions.
- Define the desired end condition before implementing a victory state.
- Run a many-wave/restart soak test and verify memory/GPU resource counts stabilise.
- Profile representative low-, medium- and high-load encounters on actual target hardware.
- Decide whether the release target remains desktop-only or includes touch/controller support.

## Acceptance gate

Stage 7.5 is not complete merely because TypeScript builds. It is complete when unit tests, browser integration tests, repeated restart/soak tests and a manual gameplay pass all succeed, and remaining work above is either completed or explicitly deferred with evidence.
