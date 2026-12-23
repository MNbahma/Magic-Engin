# Runebound Architecture

This is the canonical source layout. The boundaries are enforced by `tests/architecture.test.ts`; the directories are not decorative labels.

## Source layout

```text
src/
  application/
    Game.ts                 # composition root and frame orchestration
    GameEvents.ts
  core/
    EventBus.ts
    FixedStepClock.ts
    GameConfig.ts
    GameState.ts
  domain/
    combat/                 # deterministic damage rules
    enemies/                # AI decisions and wave composition
    magic/                  # elements, combinations, status and reaction rules
    player/                 # movement and dodge rules
    progression/            # upgrade selection and modifiers
  infrastructure/
    browser/                # DOM input
    diagnostics/            # performance measurements
    persistence/            # browser save/settings adapters
    physics/                # Rapier world and collider operations
  presentation/
    actors/
    camera/
    effects/
    scene/
    ui/
  systems/
    combat/                 # shared combat-target contract
    enemies/                # enemy orchestration and projectile lifecycle
    magic/                  # spell delivery, surfaces, target effects and VFX pool
    player/                 # player runtime controller
  shared/
    math/
  main.ts                   # Vite/browser entry point
```

## Dependency rules

1. **Domain is framework-independent.** Domain modules may use other domain modules and shared pure utilities. They must not import Three.js, Rapier, browser globals, presentation modules, or runtime systems.
2. **Systems implement domain rules at runtime.** Systems may depend on domain, core, infrastructure and shared contracts. Runtime actor controllers may consume presentation primitives, but presentation never imports runtime-system implementations. Systems must not import the application composition root or another system's implementation merely to reach its internal data.
3. **Presentation renders state.** Presentation may use Three.js, domain types and core contracts. It must not import the application composition root or runtime system implementations.
4. **Infrastructure owns external resources.** Browser events, Rapier world state, storage and diagnostics stay behind infrastructure modules. Infrastructure must not import application, systems or presentation.
5. **Application composes the product.** Only `application/Game.ts` wires the full runtime together. Feature rules and low-level rendering details do not belong there.

## Ownership and lifecycle

- The module that creates a geometry, material, listener, collider, renderer, or storage adapter is responsible for disposing or detaching it.
- Cleanup methods are idempotent and only dispose resources owned by that module.
- Cross-system data is passed through explicit contracts such as `systems/combat/CombatTarget.ts`, not by importing another system's class.
- Events describe facts that have already happened. Synchronous direct calls are reserved for operations whose result is needed immediately.
- Domain logic is tested without a browser, renderer or physics world. Runtime integration requires separate browser/Rapier tests.

## Runtime responsibilities

- `EnemySystem`: wave timing and enemy-agent orchestration.
- `EnemyProjectileSystem`: enemy projectile spawn, swept collision and cleanup.
- `CastingSystem`: cast input, mana/channel lifecycle and delivery orchestration.
- `SpellTargetEffects`: target damage, status application/ticking and reset.
- `SpellVisualPool`: pooled transient spell-orb geometry/materials.
- `Surfaces`: temporary environmental surfaces/walls and matching physics colliders.
- `PlayerController`: runtime movement, animation state and dodge integration.
- `Game`: composition, game loop, state coordination, UI wiring and shutdown.

## Change policy

For every new feature, classify its code as a domain rule, runtime system, infrastructure adapter, presentation component or application wiring. Put it in the smallest owning module. Add an architecture test whenever a dependency boundary changes. Do not expand an existing coordinator just because it is convenient to edit.
