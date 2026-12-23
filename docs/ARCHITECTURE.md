# Runebound Code Architecture

## Purpose

This document defines ownership boundaries for the Stage 7.5 codebase. The goal is to keep gameplay rules testable, runtime systems replaceable, and rendering/resource lifetimes local to the system that owns them. Folder names alone do not count as architecture; the dependency boundaries below are enforced by tests.

## Module responsibilities

- Core (src/core): framework-neutral runtime primitives such as the typed event bus, fixed-step clock, shared tuning configuration, and game state contracts.
- Application (src/core/Game.ts): the composition root. It creates systems, wires callbacks/events, advances the simulation, and coordinates shutdown. Feature rules should not be added here.
- Domain rules: src/combat/DamageSystem.ts, src/enemies/enemyAI.ts, src/enemies/WaveDirector.ts, src/magic rule modules, src/player/Dodge.ts, src/player/movement.ts, and src/progression/ProgressionSystem.ts. These modules own deterministic rules and must not depend on Three.js, Rapier, browser APIs, or runtime systems.
- Runtime systems: src/magic/CastingSystem.ts, src/magic/Surfaces.ts, src/enemies/EnemySystem.ts, and src/player/PlayerController.ts. They coordinate a feature at runtime and may depend on domain rules and injected infrastructure.
- Shared contracts: src/combat/CombatTarget.ts defines the common shape used by combat-capable systems. Enemy and magic systems must not import each other's implementation types.
- Presentation: camera, scene, HUD, wizard model, and element-orb rendering own visible representation and GPU resources.
- Infrastructure: PhysicsSystem, browser input, persistence, and diagnostics own external resources and platform integration.

## Dependency direction

1. Domain rules may depend on other domain rules and small shared math utilities only.
2. Runtime systems may depend on domain rules, core primitives, shared contracts, and infrastructure interfaces. They must not depend on the application composition root.
3. Presentation modules may use Three.js and receive infrastructure services, but must not import gameplay system implementations.
4. Infrastructure modules must not import application, presentation, or gameplay-system implementations.
5. The application composition root is the only module allowed to assemble all layers.

## Ownership and lifecycle

- Every system that allocates Three.js geometry/materials, event listeners, physics colliders, or browser storage adapters must expose an idempotent cleanup method.
- A system may dispose only resources it created or explicitly owns.
- Shared targets are passed by reference through the combat contract. Runtime systems do not reach into another system's private fields.
- Events carry facts that have already happened; direct method calls are reserved for required synchronous operations.

## Spell runtime boundaries

- CastingSystem owns cast input, mana/channel state, spell delivery, and the high-level cast lifecycle.
- SpellTargetEffects owns target damage, status application/ticking, and target reset behavior.
- SpellVisualPool owns temporary orb mesh pooling and disposal.
- Surfaces owns temporary environmental geometry and the matching physics colliders.

## Enemy runtime boundaries

- EnemySystem owns wave scheduling and enemy-agent orchestration.
- EnemyProjectileSystem owns enemy projectile creation, collision sweeps, and projectile GPU resources.
- enemyAI.ts and WaveDirector.ts remain deterministic rule modules and are tested without Three.js or Rapier.

## Change policy

When adding a mechanic, first decide whether it is a rule, a runtime orchestration step, an infrastructure operation, or a visual representation. Put it in the smallest owning module. Do not introduce a dependency from a rule module to a runtime class to avoid passing a parameter. Add or update a boundary test whenever a new cross-module dependency is introduced.
